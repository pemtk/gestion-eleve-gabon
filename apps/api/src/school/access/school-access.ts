import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { and, eq } from 'drizzle-orm';
import {
  FULL_ACCESS_PROFILE,
  FULL_SCHOOL_ACCESS,
  type SchoolAccess,
  type SchoolPermission,
} from '@sge/shared';
import type { AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { schoolAccess } from '../../db/schema.js';

const REQUIRED = 'schoolPermissions';
const ANY = 'any';

/** Ouvre une route aux accès limités qui ont au moins un de ces droits. Sans cette annotation, elle est réservée à la direction. */
export const Allow = (...permissions: SchoolPermission[]) =>
  SetMetadata(REQUIRED, permissions);
/** Ouvre une route à tout compte de l'établissement (menu, session, nom de l'école…). */
export const AllowAnyAccess = () => SetMetadata(REQUIRED, ANY);

/** Droits qui ouvrent une route ; vide si elle est ouverte à tous ou réservée à la direction. */
export function requiredPermissions(
  reflector: Reflector,
  targets: Parameters<Reflector['getAllAndOverride']>[1],
): SchoolPermission[] {
  const required = reflector.getAllAndOverride<
    SchoolPermission[] | typeof ANY | undefined
  >(REQUIRED, targets);
  return Array.isArray(required) ? required : [];
}

/** Accès enregistré d'un compte de l'établissement ; null si l'accès a été retiré. */
export async function loadSchoolAccess(
  db: Db,
  userId: string,
  schoolId: string | null,
): Promise<SchoolAccess | null> {
  if (!schoolId) return FULL_SCHOOL_ACCESS;
  const [row] = await db
    .select()
    .from(schoolAccess)
    .where(
      and(eq(schoolAccess.userId, userId), eq(schoolAccess.schoolId, schoolId)),
    );
  if (!row) return FULL_SCHOOL_ACCESS;
  if (row.revokedAt) return null;
  if (row.profile === FULL_ACCESS_PROFILE) return FULL_SCHOOL_ACCESS;
  return {
    full: false,
    permissions: row.permissions as SchoolPermission[],
    campusId: row.campusId,
  };
}

/** Droit de l'utilisateur connecté. Un autre profil que « établissement » n'en a aucun. */
export const hasPermission = (user: AuthUser, permission: SchoolPermission) =>
  user.role === 'etablissement' &&
  !!user.access &&
  (user.access.full || user.access.permissions.includes(permission));

/**
 * Droits des comptes de l'établissement, relus en base à chaque requête : un accès modifié ou retiré l'est immédiatement.
 * Refus par défaut : une route sans annotation est réservée à la direction.
 */
@Injectable()
export class SchoolAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(DB) private readonly db: Db,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const user: AuthUser | undefined = ctx.switchToHttp().getRequest().user;
    if (user?.role !== 'etablissement') return true;
    const access = await loadSchoolAccess(this.db, user.sub, user.schoolId);
    if (!access)
      throw new UnauthorizedException(
        'Votre accès à cette école a été retiré.',
      );
    user.access = access;
    if (access.full) return true;
    const required = this.reflector.getAllAndOverride<
      SchoolPermission[] | typeof ANY | undefined
    >(REQUIRED, [ctx.getHandler(), ctx.getClass()]);
    if (required === ANY) return true;
    if (required?.some((permission) => access.permissions.includes(permission)))
      return true;
    throw new ForbiddenException('Votre accès ne permet pas cette action.');
  }
}
