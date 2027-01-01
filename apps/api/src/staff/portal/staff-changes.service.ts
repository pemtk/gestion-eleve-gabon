import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, type SQL } from 'drizzle-orm';
import {
  STAFF_CHANGE_FIELDS,
  STAFF_CHANGE_LABELS,
  type StaffChange,
  type StaffChangeRequest,
  type StaffChangeStatus,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { isUniqueViolation } from '../../db/errors.js';
import { staff, staffChangeRequests } from '../../db/schema.js';
import {
  inScope,
  StaffAccessService,
  type StaffRecord,
  type StaffScope,
} from '../staff-access.service.js';

/** Modifications de coordonnées demandées par le personnel : rien ne change dans le dossier avant l'accord de l'école. */
@Injectable()
export class StaffChangesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly access: StaffAccessService,
  ) {}

  async request(
    member: StaffRecord,
    wanted: StaffChange,
  ): Promise<{ id: string }> {
    if (member.archivedAt)
      throw new ConflictException('Votre dossier est archivé.');
    const changes = STAFF_CHANGE_FIELDS.filter(
      (field) => wanted[field] !== member[field],
    ).map((field) => ({ field, from: member[field], to: wanted[field] }));
    if (!changes.length)
      throw new BadRequestException('Aucune coordonnée n’a changé.');
    const id = randomUUID();
    try {
      await this.db.insert(staffChangeRequests).values({
        id,
        schoolId: member.schoolId,
        staffId: member.id,
        changes,
      });
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException(
          'Une demande est déjà en attente : l’école doit d’abord y répondre.',
        );
      throw e;
    }
    return { id };
  }

  async last(member: StaffRecord): Promise<StaffChangeRequest | null> {
    const [row] = await this.select(
      eq(staffChangeRequests.staffId, member.id),
      1,
    );
    return row ?? null;
  }

  pending(scope: StaffScope): Promise<StaffChangeRequest[]> {
    return this.select(
      and(inScope(scope), eq(staffChangeRequests.status, 'Demandé')),
    );
  }

  /** Accepte (et reporte alors les coordonnées au dossier) ou refuse une demande, une seule fois. */
  async decide(
    user: AuthUser,
    scope: StaffScope,
    id: string,
    { accepted, note }: { accepted: boolean; note: string },
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [request] = await tx
        .select()
        .from(staffChangeRequests)
        .where(
          and(
            eq(staffChangeRequests.id, id),
            eq(staffChangeRequests.schoolId, scope.schoolId),
          ),
        )
        .for('update');
      if (!request) throw new NotFoundException('Demande introuvable.');
      const member = await this.access.lockActive(tx, scope, request.staffId);
      if (request.status !== 'Demandé')
        throw new ConflictException('Cette demande est déjà traitée.');
      await tx
        .update(staffChangeRequests)
        .set({
          status: accepted ? 'Accepté' : 'Refusé',
          note,
          decidedBy: user.sub,
          decidedAt: new Date(),
        })
        .where(eq(staffChangeRequests.id, id));
      if (!accepted) return;
      await tx
        .update(staff)
        .set(
          Object.fromEntries(
            request.changes.map(({ field, to }) => [field, to]),
          ),
        )
        .where(eq(staff.id, member.id));
      await this.access.log(
        tx,
        user,
        member,
        request.changes.map(({ field, to }) => ({
          label: `${STAFF_CHANGE_LABELS[field]} (demande de la personne)`,
          from: member[field],
          to,
        })),
      );
    });
  }

  private async select(
    where: SQL | undefined,
    limit = 200,
  ): Promise<StaffChangeRequest[]> {
    const rows = await this.db
      .select({
        request: staffChangeRequests,
        firstName: staff.firstName,
        lastName: staff.lastName,
      })
      .from(staffChangeRequests)
      .innerJoin(staff, eq(staff.id, staffChangeRequests.staffId))
      .where(where)
      .orderBy(desc(staffChangeRequests.createdAt))
      .limit(limit);
    return rows.map(({ request, firstName, lastName }) => ({
      id: request.id,
      staffId: request.staffId,
      staffName: `${lastName} ${firstName}`,
      status: request.status as StaffChangeStatus,
      changes: request.changes,
      note: request.note,
      createdAt: request.createdAt.toISOString(),
    }));
  }
}
