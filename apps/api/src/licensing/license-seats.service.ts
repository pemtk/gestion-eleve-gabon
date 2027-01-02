import { ConflictException, Inject, Injectable } from '@nestjs/common';
import {
  and,
  count,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  ne,
  notExists,
  or,
} from 'drizzle-orm';
import type { Role } from '@sge/shared';
import type { Executor } from '../accounts/accounts.service.js';
import { DB, type Db } from '../db/db.module.js';
import { schoolAccess, staff, teachers, users } from '../db/schema.js';
import { LicenseService } from './license.service.js';

/** Profils comptés : ni les élèves, ni les parents, ni l'administrateur de l'installation. */
const SEAT_ROLES: Role[] = [
  'etablissement',
  'enseignant',
  'personnel',
  'agent',
  'partenaire',
];

/** Nombre d'utilisateurs prévu par la licence. Un accès retiré, un dossier fermé ou un départ libèrent une place. */
@Injectable()
export class LicenseSeatsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly license: LicenseService,
  ) {}

  async used(ex: Executor = this.db): Promise<number> {
    const revoked = ex
      .select({ id: schoolAccess.userId })
      .from(schoolAccess)
      .where(
        and(
          eq(schoolAccess.userId, users.id),
          isNotNull(schoolAccess.revokedAt),
        ),
      );
    const portal = ex
      .select({ id: staff.id })
      .from(staff)
      .where(eq(staff.userId, users.id));
    const goneTeacher = ex
      .select({ id: staff.id })
      .from(staff)
      .innerJoin(teachers, eq(teachers.id, staff.teacherId))
      .where(and(eq(teachers.userId, users.id), isNotNull(staff.archivedAt)));
    const [row] = await ex
      .select({ n: count() })
      .from(users)
      .where(
        and(
          inArray(users.role, SEAT_ROLES),
          isNull(users.disabledAt),
          notExists(revoked),
          notExists(goneTeacher),
          or(ne(users.role, 'personnel'), exists(portal)),
        ),
      );
    return row?.n ?? 0;
  }

  /** Refuse un compte de plus quand toutes les places sont prises. */
  async assertFree(role: Role, ex: Executor = this.db): Promise<void> {
    if (!this.license.local || !SEAT_ROLES.includes(role)) return;
    const max = (await this.license.read()).license?.maxUsers ?? null;
    if (max !== null && (await this.used(ex)) >= max)
      throw new ConflictException(
        `La licence prévoit ${max} utilisateur${max > 1 ? 's' : ''} et toutes les places sont prises.`,
      );
  }
}
