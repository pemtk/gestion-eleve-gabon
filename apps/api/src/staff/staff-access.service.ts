import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Executor } from '../accounts/accounts.service.js';
import { schoolOf, type AuthUser } from '../common/auth.js';
import { hasPermission } from '../school/access/school-access.js';
import { DB, type Db } from '../db/db.module.js';
import { staff, staffEvents } from '../db/schema.js';

export type StaffRecord = typeof staff.$inferSelect;

/** Ce qu'un accès peut atteindre : son école, éventuellement un seul campus, et les salaires ou non. */
export interface StaffScope {
  schoolId: string;
  campusId: string | null;
  salary: boolean;
}

export const staffScope = (user: AuthUser): StaffScope => ({
  schoolId: schoolOf(user),
  campusId: user.access?.campusId ?? null,
  salary: hasPermission(user, 'salary.read'),
});

/** Dossiers visibles de cet accès : à utiliser dans toute requête sur `staff`. */
export const inScope = (scope: StaffScope) =>
  and(
    eq(staff.schoolId, scope.schoolId),
    scope.campusId ? eq(staff.campusId, scope.campusId) : undefined,
  );

export interface StaffEventInput {
  label: string;
  from?: string | null;
  to?: string | null;
  reason?: string | null;
}

/** Accès à un dossier du personnel (toujours dans l'école de l'utilisateur) et écriture de son historique. */
@Injectable()
export class StaffAccessService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Dossier de l'école ; celui d'une autre école ou d'un autre campus que le sien est introuvable. */
  async find(
    scope: StaffScope,
    id: string,
    ex: Executor = this.db,
  ): Promise<StaffRecord> {
    const [row] = await ex
      .select()
      .from(staff)
      .where(and(eq(staff.id, id), inScope(scope)));
    if (!row) throw new NotFoundException('Dossier introuvable.');
    return row;
  }

  /** Dossier modifiable, verrouillé jusqu'à la fin de la transaction : un dossier archivé se réactive d'abord. */
  async lockActive(
    ex: Executor,
    scope: StaffScope,
    id: string,
  ): Promise<StaffRecord> {
    const [row] = await ex
      .select()
      .from(staff)
      .where(and(eq(staff.id, id), inScope(scope)))
      .for('update');
    if (!row) throw new NotFoundException('Dossier introuvable.');
    if (row.archivedAt)
      throw new ConflictException(
        'Ce dossier est archivé : réactivez-le avant de le modifier.',
      );
    return row;
  }

  async log(
    ex: Executor,
    user: AuthUser,
    member: Pick<StaffRecord, 'id' | 'schoolId'>,
    events: StaffEventInput[],
  ): Promise<void> {
    if (!events.length) return;
    await ex.insert(staffEvents).values(
      events.map((event) => ({
        schoolId: member.schoolId,
        staffId: member.id,
        label: event.label,
        from: event.from || null,
        to: event.to || null,
        reason: event.reason || null,
        authorId: user.sub,
      })),
    );
  }
}
