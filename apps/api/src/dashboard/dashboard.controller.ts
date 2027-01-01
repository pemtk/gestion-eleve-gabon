import {
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Param,
} from '@nestjs/common';
import { eq, and } from 'drizzle-orm';
import { DASHBOARDS, ROLE_OF_SPACE, planHas, type WebSpace } from '@sge/shared';
import { CurrentUser, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { schoolYears } from '../db/schema.js';
import { getSubscription, schoolName } from '../db/subscription.js';
import { PartnerService } from '../partner/partner.service.js';
import { AdminDashboardService } from './admin-dashboard.service.js';
import { AgentDashboardService } from './agent-dashboard.service.js';
import { NetworkDashboardService } from './network-dashboard.service.js';
import { SchoolDashboardService } from './school-dashboard.service.js';

/**
 * Les indicateurs sont calculés à partir des données réelles (comptes activés, tâches terminées, appels, notes, signalements) :
 * ils changent quand les données changent. Les libellés et la navigation viennent du paquet partagé, les chiffres de la base.
 */
@Controller('dashboard')
export class DashboardController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly schoolDashboard: SchoolDashboardService,
    private readonly agentDashboard: AgentDashboardService,
    private readonly networkDashboard: NetworkDashboardService,
    private readonly adminDashboard: AdminDashboardService,
    private readonly partner: PartnerService,
  ) {}

  /** Un profil ne voit que son propre espace ; les tableaux avancés dépendent de la formule (écoles). */
  @Get(':space')
  async dashboard(
    @CurrentUser() user: AuthUser,
    @Param('space') space: WebSpace,
  ) {
    if (
      space === 'enseignant' ||
      space === 'personnel' ||
      !(space in DASHBOARDS) ||
      ROLE_OF_SPACE[space] !== user.role
    )
      throw new ForbiddenException(
        'Cet espace n’est pas accessible avec votre profil.',
      );
    const data = DASHBOARDS[space];
    if (space === 'ecole') {
      const sid = schoolOf(user);
      const { plan, suspended } = await getSubscription(this.db, sid);
      const { body } = await this.schoolDashboard.school(sid);
      // L'en-tête porte le nom de l'établissement connecté (pas celui du jeu de démonstration).
      const head = {
        ...data.head,
        kicker: [await schoolName(this.db, sid), await this.schoolYear(sid)]
          .filter(Boolean)
          .join(' · '),
      };
      return {
        ...data,
        ...body,
        head,
        plan,
        suspended,
        statsLocked: !planHas(plan).stats,
      };
    }
    if (space === 'agent') {
      const { body, kicker } = await this.agentDashboard.agent(user.sub);
      return {
        ...data,
        ...body,
        head: { ...data.head, kicker },
        statsLocked: false,
      };
    }
    if (space === 'partenaire') {
      const national = await this.partner.nationalIndicators(user);
      const rows = await this.partner.reports(user);
      const table = {
        ...data.table,
        rows: rows.map((r) => [
          r.type,
          r.open === null ? 'masqué' : String(r.open),
          r.inProgress === null ? 'masqué' : String(r.inProgress),
          r.closed === null ? 'masqué' : String(r.closed),
        ]),
      };
      return {
        ...data,
        ...national,
        table,
        statsLocked: false,
      };
    }
    const { body } = await this.adminDashboard.admin();
    return {
      ...data,
      ...body,
      statsLocked: false,
    };
  }

  /** Année scolaire saisie par l'école, vide tant qu'elle ne l'a pas fait. */
  private async schoolYear(schoolId: string) {
    const [year] = await this.db
      .select({ label: schoolYears.label })
      .from(schoolYears)
      .where(
        and(eq(schoolYears.schoolId, schoolId), eq(schoolYears.active, true)),
      );
    return year ? `année ${year.label}` : '';
  }

  @Get('ecole/network')
  async network(@CurrentUser() user: AuthUser) {
    if (user.role !== 'etablissement') throw new ForbiddenException();
    const sid = schoolOf(user);
    if (!planHas((await getSubscription(this.db, sid)).plan).network) {
      throw new ForbiddenException({
        code: 'PLAN_REQUIRED',
        feature: 'network',
        message: 'La vue réseau n’est pas incluse dans votre formule.',
      });
    }
    const { kicker, ...body } = await this.networkDashboard.network(sid);
    return {
      ...DASHBOARDS.ecole,
      ...body,
      head: { ...DASHBOARDS.ecole.head, kicker },
    };
  }
}
