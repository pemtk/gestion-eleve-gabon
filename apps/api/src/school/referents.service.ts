import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { FULL_ACCESS_PROFILE } from '@sge/shared';
import { DB, type Db } from '../db/db.module.js';
import { schoolAccess, users } from '../db/schema.js';

/** Comptes de l'école qui peuvent lire les dossiers confidentiels : la direction et les accès qui en ont le droit. */
@Injectable()
export class ReferentsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async candidates(schoolId: string) {
    const rows = await this.db
      .select({ id: users.id, name: users.name, access: schoolAccess })
      .from(users)
      .leftJoin(
        schoolAccess,
        and(
          eq(schoolAccess.userId, users.id),
          eq(schoolAccess.schoolId, schoolId),
        ),
      )
      .where(
        and(
          eq(users.schoolId, schoolId),
          eq(users.role, 'etablissement'),
          isNull(users.disabledAt),
        ),
      )
      .orderBy(asc(users.name));
    return rows
      .filter(
        ({ access }) =>
          !access ||
          (!access.revokedAt &&
            (access.profile === FULL_ACCESS_PROFILE ||
              access.permissions.includes('cases.manage'))),
      )
      .map(({ id, name }) => ({ id, name }));
  }
}
