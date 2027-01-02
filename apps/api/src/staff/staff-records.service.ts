import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import {
  countryByCode,
  normalizePhone,
  type StaffInput,
  type staffArchiveSchema,
  type staffUpdateSchema,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { Executor } from '../accounts/accounts.service.js';
import type { AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { isForeignKeyViolation, isUniqueViolation } from '../db/errors.js';
import {
  campuses,
  departments,
  organizations,
  staff,
  teachers,
} from '../db/schema.js';
import {
  StaffAccessService,
  type StaffRecord,
  type StaffScope,
  type StaffEventInput,
} from './staff-access.service.js';

/** Champs suivis dans l'historique avec leur valeur ; les autres sont notés sans valeur (coordonnées personnelles). */
const TRACKED = {
  category: 'Catégorie',
  jobTitle: 'Fonction',
  status: 'Statut',
  number: 'Matricule',
  hiredOn: 'Date de recrutement',
} as const;
const PERSONAL = [
  'firstName',
  'lastName',
  'birthDate',
  'nationality',
  'phone',
  'email',
  'address',
  'emergencyName',
  'emergencyPhone',
] as const;

/** Création et vie d'un dossier du personnel : ajout, modification historisée, départ et retour. */
@Injectable()
export class StaffRecordsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly access: StaffAccessService,
  ) {}

  /** `ex` : une transaction en cours, pour créer le dossier avec ce qui l'accompagne (embauche, import) ; `label` : l'origine, notée dans l'historique. */
  async create(
    user: AuthUser,
    scope: StaffScope,
    input: StaffInput,
    ex: Executor = this.db,
    label = 'Dossier créé',
  ) {
    await this.assertInCampus(scope, input);
    const { schoolId } = scope;
    const values = await this.normalized(schoolId, input);
    return this.guarded(() =>
      ex.transaction(async (tx) => {
        const number = values.number || (await this.nextNumber(tx, schoolId));
        const [row] = await tx
          .insert(staff)
          .values({ ...values, number, id: randomUUID(), schoolId })
          .returning();
        await this.access.log(tx, user, row!, [{ label, to: row!.jobTitle }]);
        return { id: row!.id, number };
      }),
    );
  }

  /** Ouvre un dossier pour chaque enseignant de l'école qui n'en a pas encore. */
  async createFromTeachers(user: AuthUser, scope: StaffScope) {
    if (scope.campusId)
      throw new ForbiddenException(
        'Cette action concerne toute l’école, pas un seul campus.',
      );
    const { schoolId } = scope;
    return this.db.transaction(async (tx) => {
      await this.lockNumbers(tx, schoolId);
      const missing = await tx
        .select({ teacher: teachers })
        .from(teachers)
        .leftJoin(staff, eq(staff.teacherId, teachers.id))
        .where(and(eq(teachers.schoolId, schoolId), isNull(staff.id)))
        .orderBy(teachers.name);
      for (const { teacher } of missing) {
        const words = teacher.name.trim().split(/\s+/);
        const [row] = await tx
          .insert(staff)
          .values({
            id: randomUUID(),
            schoolId,
            number: await this.nextNumber(tx, schoolId),
            firstName: words.slice(0, -1).join(' '),
            lastName: words.at(-1) ?? teacher.name,
            phone: teacher.phone,
            category: 'Enseignant',
            jobTitle: 'Enseignant',
            teacherId: teacher.id,
          })
          .returning();
        await this.access.log(tx, user, row!, [
          { label: 'Dossier créé depuis le compte enseignant' },
        ]);
      }
      return { created: missing.length };
    });
  }

  async update(
    user: AuthUser,
    scope: StaffScope,
    id: string,
    { reason, ...input }: z.infer<typeof staffUpdateSchema>,
  ) {
    if (input.managerId === id)
      throw new BadRequestException(
        'Une personne ne peut pas être sa propre responsable.',
      );
    const values = await this.normalized(scope.schoolId, input);
    await this.guarded(() =>
      this.db.transaction(async (tx) => {
        const before = await this.access.lockActive(tx, scope, id);
        await this.assertInCampus(scope, input, before);
        const next = { ...values, number: values.number || before.number };
        await tx.update(staff).set(next).where(eq(staff.id, id));
        const events: StaffEventInput[] = Object.entries(TRACKED)
          .map(([key, label]) => {
            const field = key as keyof typeof TRACKED;
            return { label, from: before[field], to: next[field], reason };
          })
          .filter((event) => event.from !== event.to);
        for (const [label, table, from, to] of [
          ['Campus', campuses, before.campusId, next.campusId],
          ['Département', departments, before.departmentId, next.departmentId],
        ] as const)
          if (from !== to)
            events.push({
              label,
              from: await this.nameOf(tx, table, from),
              to: await this.nameOf(tx, table, to),
              reason,
            });
        if (before.managerId !== next.managerId)
          events.push({
            label: 'Responsable hiérarchique',
            from: await this.memberName(tx, before.managerId),
            to: await this.memberName(tx, next.managerId),
            reason,
          });
        if (PERSONAL.some((field) => before[field] !== next[field]))
          events.push({ label: 'Informations personnelles modifiées', reason });
        await this.access.log(tx, user, before, events);
      }),
    );
  }

  async archive(
    user: AuthUser,
    scope: StaffScope,
    id: string,
    { leftOn, reason }: z.infer<typeof staffArchiveSchema>,
  ) {
    await this.db.transaction(async (tx) => {
      const before = await this.access.lockActive(tx, scope, id);
      if (before.hiredOn && leftOn < before.hiredOn)
        throw new BadRequestException(
          'La date de départ précède le recrutement.',
        );
      await tx
        .update(staff)
        .set({ status: 'Parti', leftOn, archivedAt: new Date() })
        .where(eq(staff.id, id));
      await tx
        .update(campuses)
        .set({ managerId: null })
        .where(
          and(
            eq(campuses.managerId, id),
            eq(campuses.schoolId, scope.schoolId),
          ),
        );
      await this.access.log(tx, user, before, [
        { label: 'Départ', to: leftOn, reason },
      ]);
    });
  }

  async reactivate(user: AuthUser, scope: StaffScope, id: string) {
    await this.db.transaction(async (tx) => {
      const row = await this.access.find(scope, id, tx);
      const [updated] = await tx
        .update(staff)
        .set({ status: 'Actif', leftOn: null, archivedAt: null })
        .where(and(eq(staff.id, id), sql`${staff.archivedAt} is not null`))
        .returning({ id: staff.id });
      if (!updated)
        throw new ConflictException('Ce dossier est déjà en activité.');
      await this.access.log(tx, user, row, [{ label: 'Dossier réactivé' }]);
    });
  }

  /** Un accès de campus ne crée, ne déplace ni ne relie personne hors de son campus. */
  private async assertInCampus(
    scope: StaffScope,
    input: StaffInput,
    before?: StaffRecord,
  ) {
    if (!scope.campusId) return;
    if (input.campusId !== scope.campusId)
      throw new ForbiddenException(
        'Votre accès est limité à votre campus : choisissez-le dans le dossier.',
      );
    if (input.teacherId !== (before?.teacherId ?? null))
      throw new ForbiddenException(
        'Le lien avec un compte enseignant se fait par la direction ou les RH.',
      );
    if (input.managerId && input.managerId !== before?.managerId)
      await this.access.find(scope, input.managerId);
  }

  /** Numéros enregistrés au format international, avec l'indicatif du pays de l'école. */
  private async normalized(schoolId: string, input: StaffInput) {
    const [school] = await this.db
      .select({ country: organizations.country })
      .from(organizations)
      .where(eq(organizations.id, schoolId));
    const country = countryByCode(school?.country).code;
    const phone = (raw: string) => (raw ? normalizePhone(raw, country) : '');
    return {
      ...input,
      phone: phone(input.phone),
      emergencyPhone: phone(input.emergencyPhone),
    };
  }

  /** Réserve l'attribution des matricules de l'école jusqu'à la fin de la transaction. */
  lockNumbers(ex: Executor, schoolId: string) {
    return ex.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`staff:${schoolId}`}))`,
    );
  }

  /** Matricule suivant de l'école (« P-0001 »), réservé jusqu'à la fin de la transaction. */
  private async nextNumber(ex: Executor, schoolId: string): Promise<string> {
    await this.lockNumbers(ex, schoolId);
    const [row] = await ex
      .select({
        last: sql<number>`coalesce(max(substring(${staff.number} from '^P-([0-9]{1,9})$')::int), 0)`,
      })
      .from(staff)
      .where(eq(staff.schoolId, schoolId));
    return `P-${String((row?.last ?? 0) + 1).padStart(4, '0')}`;
  }

  private async nameOf(
    ex: Executor,
    table: typeof campuses | typeof departments,
    id: string | null,
  ) {
    if (!id) return null;
    const [row] = await ex
      .select({ name: table.name })
      .from(table)
      .where(eq(table.id, id));
    return row?.name ?? null;
  }

  private async memberName(ex: Executor, id: string | null) {
    if (!id) return null;
    const [row] = await ex.select().from(staff).where(eq(staff.id, id));
    return row ? `${row.firstName} ${row.lastName}` : null;
  }

  /** Traduit les contraintes de la base en messages lisibles. */
  private async guarded<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException(
          'Ce matricule ou ce compte enseignant est déjà utilisé par un autre dossier.',
        );
      if (isForeignKeyViolation(e))
        throw new BadRequestException(
          'Campus, département, responsable ou enseignant introuvable.',
        );
      throw e;
    }
  }
}
