import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, isNotNull, isNull, ne } from 'drizzle-orm';
import {
  canOpenPage,
  pageInLicense,
  WEB_NAV,
  WEB_SPACE_OF,
  type NavItem,
} from '@sge/shared';
import { manualCodes } from '../activation/manual-codes.js';
import { LicenseService } from '../licensing/license.service.js';
import type { AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { alertsOf } from '../dashboard/alerts.js';
import {
  incidents,
  notificationReads,
  notifications,
  orgSubscriptions,
  userScopes,
} from '../db/schema.js';
import { IndicatorsService } from '../indicators/indicators.service.js';
import { ConversationUnreadService } from '../messaging/conversation-unread.service.js';
import { staffScope } from '../staff/staff-access.service.js';
import { StaffLeaveQueryService } from '../staff/time/staff-leave-query.service.js';
import { StaffContractsService } from '../staff/staff-contracts.service.js';
import { MyFileService } from '../staff/portal/my-file.service.js';
import { schoolBadges } from '../school/badges.js';
import { hasPermission } from '../school/access/school-access.js';

/** Pages propres à la plateforme de l'éditeur, puis à une installation chez un client. */
const HOSTED_PAGES = [
  '/admin/licences',
  '/admin/abonnements',
  '/ecole/abonnement',
];
const LOCAL_PAGES = ['/admin/installation'];

/** Compteurs affichés dans la barre latérale, par adresse de menu. */
type Badges = Record<string, number>;

/**
 * Menu de chaque espace web avec ses pastilles réelles (jamais de valeur figée) :
 * école — rattachements, contrats à traiter, congés demandés, absences, signalements, messages ; agent — écoles et alertes ; administrateur — demandes de formule et incidents.
 */
@Injectable()
export class NavService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly indicators: IndicatorsService,
    private readonly unread: ConversationUnreadService,
    private readonly contracts: StaffContractsService,
    private readonly leaves: StaffLeaveQueryService,
    private readonly mine: MyFileService,
    private readonly license: LicenseService,
  ) {}

  async forUser(user: AuthUser): Promise<NavItem[]> {
    const space = WEB_SPACE_OF[user.role];
    if (!space) return [];
    const [counts, unread, ownFile, inEdition] = await Promise.all([
      this.badges(user),
      this.unreadNotices(user),
      this.mine.linked(user),
      this.editionFilter(),
    ]);
    const badges: Badges = { ...counts, [`/${space}/notifications`]: unread };
    const { access } = user;
    // « Mon dossier » n'apparaît que si l'école l'a ouvert (l'accueil du personnel l'explique sinon).
    const items = WEB_NAV[space].filter(
      (item) =>
        inEdition(item.to) &&
        (!access || canOpenPage(access, item.to)) &&
        (ownFile || !item.to.endsWith('dossier')),
    );
    return items.map(({ badge: _fixed, ...item }) =>
      badges[item.to] ? { ...item, badge: String(badges[item.to]) } : item,
    );
  }

  /** Pages de l'édition installée ; chez un client, sans les modules que sa licence ne comprend pas. */
  private async editionFilter(): Promise<(page: string) => boolean> {
    const { local } = this.license;
    const modules = local
      ? ((await this.license.read()).license?.modules ?? [])
      : null;
    const hidden = local ? HOSTED_PAGES : LOCAL_PAGES;
    return (page) =>
      !hidden.includes(page) &&
      (manualCodes() || !page.endsWith('/codes')) &&
      (!modules || pageInLicense(page, modules));
  }

  private async unreadNotices(user: AuthUser): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(notifications)
      .leftJoin(
        notificationReads,
        and(
          eq(notificationReads.notificationId, notifications.id),
          eq(notificationReads.userId, user.sub),
        ),
      )
      .where(
        and(
          eq(notifications.userId, user.sub),
          isNull(notificationReads.notificationId),
        ),
      );
    return row?.n ?? 0;
  }

  private async badges(user: AuthUser): Promise<Badges> {
    if (user.role === 'etablissement' && user.schoolId) {
      const [b, messages, contracts, leaves] = await Promise.all([
        schoolBadges(this.db, user.schoolId),
        this.unread.unreadTotal(user),
        hasPermission(user, 'staff.read')
          ? this.contracts.alertCount(staffScope(user))
          : 0,
        hasPermission(user, 'leave.request')
          ? this.leaves.pendingCount(staffScope(user))
          : 0,
      ]);
      return {
        '/ecole/utilisateurs': b.users,
        '/ecole/personnel': contracts,
        '/ecole/conges': leaves,
        '/ecole/absences': b.absences,
        '/ecole/vie-scolaire': b.cases,
        '/ecole/messages': messages,
      };
    }
    if (user.role === 'agent') {
      const ids = (
        await this.db
          .select({ id: userScopes.orgId })
          .from(userScopes)
          .where(eq(userScopes.userId, user.sub))
      ).map((r) => r.id);
      const stats = await this.indicators.schools(ids, 7);
      return {
        '/agent': stats.length,
        '/agent/alertes': stats.reduce(
          (n, s) => n + alertsOf(s, 'agent').length,
          0,
        ),
      };
    }
    if (user.role === 'admin') {
      const [requests, open] = await Promise.all([
        this.db
          .select({ id: orgSubscriptions.orgId })
          .from(orgSubscriptions)
          .where(isNotNull(orgSubscriptions.requestedPlan)),
        this.db
          .select({ id: incidents.id })
          .from(incidents)
          .where(ne(incidents.status, 'Résolu')),
      ]);
      return {
        '/admin/abonnements': requests.length,
        '/admin/incidents': open.length,
      };
    }
    return {};
  }
}
