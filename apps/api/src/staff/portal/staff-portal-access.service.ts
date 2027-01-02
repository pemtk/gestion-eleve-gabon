import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import {
  AccountsService,
  type Executor,
} from '../../accounts/accounts.service.js';
import { RefreshTokens } from '../../auth/refresh-tokens.service.js';
import type { AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { LicenseSeatsService } from '../../licensing/license-seats.service.js';
import { staff, teachers, users } from '../../db/schema.js';
import {
  inScope,
  StaffAccessService,
  type StaffRecord,
  type StaffScope,
} from '../staff-access.service.js';

/** Comptes qui peuvent ouvrir « Mon dossier ». */
const PORTAL_ROLES = ['personnel', 'enseignant', 'etablissement'];

/**
 * Ouverture et fermeture de « Mon dossier ». Ce dossier montre une rémunération : l'ouvrir demande le droit de la consulter,
 * et le lien entre un compte et un dossier ne se déduit jamais d'un numéro ou d'un enseignant modifié après coup.
 */
@Injectable()
export class StaffPortalAccessService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly access: StaffAccessService,
    private readonly accounts: AccountsService,
    private readonly refresh: RefreshTokens,
    private readonly seats: LicenseSeatsService,
  ) {}

  /** Relie le dossier à son compte (créé et invité par SMS s'il n'existe pas) ; `invited` dit si un SMS est parti. */
  async open(
    user: AuthUser,
    scope: StaffScope,
    staffId: string,
  ): Promise<{ invited: boolean; smsSent: boolean }> {
    this.assertSalary(scope);
    const { account, created } = await this.db.transaction(async (tx) => {
      const member = await this.access.lockActive(tx, scope, staffId);
      if (member.userId)
        throw new ConflictException('« Mon dossier » est déjà ouvert.');
      const found = member.teacherId
        ? await this.teacherAccount(tx, member.teacherId)
        : await this.accountByPhone(tx, member);
      const linked = found ?? (await this.create(tx, member));
      const [taken] = await tx
        .select({ id: staff.id })
        .from(staff)
        .where(eq(staff.userId, linked.id));
      if (taken)
        throw new ConflictException(
          'Ce compte ouvre déjà le dossier d’une autre personne.',
        );
      // Un compte dont le dossier était fermé reprend une place de la licence.
      if (found?.role === 'personnel')
        await this.seats.assertFree('personnel', tx);
      await tx
        .update(staff)
        .set({ userId: linked.id })
        .where(eq(staff.id, member.id));
      await this.access.log(tx, user, member, [
        { label: 'Accès à « Mon dossier » ouvert' },
      ]);
      return { account: linked, created: !found };
    });
    const smsSent = created && (await this.accounts.invite(account));
    return { invited: created, smsSent };
  }

  /** Ouvre d'un coup le dossier de chaque enseignant en poste qui a déjà un compte. */
  async openTeachers(
    user: AuthUser,
    scope: StaffScope,
  ): Promise<{ count: number }> {
    this.assertSalary(scope);
    return this.db.transaction(async (tx) => {
      const rows = await tx
        .select({ member: staff, userId: teachers.userId })
        .from(staff)
        .innerJoin(teachers, eq(teachers.id, staff.teacherId))
        .where(
          and(
            inScope(scope),
            isNull(staff.archivedAt),
            isNull(staff.userId),
            isNotNull(teachers.userId),
          ),
        )
        .for('update', { of: staff });
      for (const { member, userId } of rows) {
        await tx.update(staff).set({ userId }).where(eq(staff.id, member.id));
        await this.access.log(tx, user, member, [
          { label: 'Accès à « Mon dossier » ouvert' },
        ]);
      }
      return { count: rows.length };
    });
  }

  /** Ferme l'accès tout de suite ; le compte d'une personne sans autre profil est aussi déconnecté. */
  async close(user: AuthUser, scope: StaffScope, staffId: string) {
    this.assertSalary(scope);
    const userId = await this.db.transaction(async (tx) => {
      const member = await this.access.find(scope, staffId, tx);
      if (!member.userId)
        throw new ConflictException('« Mon dossier » n’est pas ouvert.');
      await tx
        .update(staff)
        .set({ userId: null })
        .where(eq(staff.id, member.id));
      await this.access.log(tx, user, member, [
        { label: 'Accès à « Mon dossier » fermé' },
      ]);
      return member.userId;
    });
    const [account] = await this.db
      .select({ role: users.role })
      .from(users)
      .where(eq(users.id, userId));
    if (account?.role === 'personnel') await this.refresh.revokeAll(userId);
  }

  async resend(scope: StaffScope, staffId: string): Promise<void> {
    this.assertSalary(scope);
    const member = await this.access.find(scope, staffId);
    const [account] = member.userId
      ? await this.db.select().from(users).where(eq(users.id, member.userId))
      : [];
    if (!account || account.activated)
      throw new ConflictException(
        'Cette personne n’a pas d’invitation en attente.',
      );
    await this.accounts.reinvite(account);
  }

  private assertSalary(scope: StaffScope) {
    if (!scope.salary)
      throw new ForbiddenException(
        '« Mon dossier » montre la rémunération : il s’ouvre avec le droit de consulter les salaires.',
      );
  }

  private async teacherAccount(tx: Executor, teacherId: string) {
    const [row] = await tx
      .select({ account: users })
      .from(teachers)
      .innerJoin(users, eq(users.id, teachers.userId))
      .where(eq(teachers.id, teacherId));
    if (!row)
      throw new ConflictException(
        'Cet enseignant n’a pas encore de compte : créez-le dans « Utilisateurs ».',
      );
    return row.account;
  }

  private async accountByPhone(tx: Executor, member: StaffRecord) {
    if (!member.phone)
      throw new BadRequestException(
        'Ajoutez d’abord le numéro de téléphone de cette personne : il sert d’identifiant.',
      );
    const account = await this.accounts.byPhone(
      member.phone,
      member.schoolId,
      tx,
    );
    if (
      account &&
      (account.schoolId !== member.schoolId ||
        !PORTAL_ROLES.includes(account.role))
    )
      throw new ConflictException(
        'Ce numéro sert déjà à un autre compte (parent, par exemple) : indiquez un autre numéro dans le dossier.',
      );
    return account;
  }

  private create(tx: Executor, member: StaffRecord) {
    return this.accounts.create(
      {
        role: 'personnel',
        name: `${member.firstName} ${member.lastName}`,
        phone: member.phone,
        schoolId: member.schoolId,
        title: member.jobTitle,
      },
      tx,
    );
  }
}
