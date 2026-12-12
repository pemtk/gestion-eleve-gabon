import { Controller, Get, Header, Query } from '@nestjs/common';
import { PRIVACY_THRESHOLD } from '@sge/shared';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.js';
import { PartnerService } from './partner.service.js';

@Roles('partenaire')
@Controller('partner')
export class PartnerController {
  constructor(private readonly partner: PartnerService) {}

  @Get('indicators')
  async indicators(@CurrentUser() user: AuthUser) {
    return {
      threshold: PRIVACY_THRESHOLD,
      ...(await this.partner.nationalIndicators(user)),
    };
  }

  /** `country` est le pays du périmètre du compte : la vue adapte ses filtres région. */
  @Get('provinces')
  async provinces(
    @CurrentUser() user: AuthUser,
    @Query('region') region = 'Toutes',
    @Query('level') level = 'Tous',
  ) {
    return {
      threshold: PRIVACY_THRESHOLD,
      country: await this.partner.countryOf(user),
      rows: await this.partner.provinces(user, region, level),
    };
  }

  @Get('reports')
  async reports(@CurrentUser() user: AuthUser) {
    return {
      threshold: PRIVACY_THRESHOLD,
      rows: await this.partner.reports(user),
    };
  }

  /** `?dataset=provinces` pour le tableau par région ; par défaut, les signalements par type et statut. */
  @Get('export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  export(@CurrentUser() user: AuthUser, @Query('dataset') dataset?: string) {
    return this.partner.exportCsv(
      user,
      dataset === 'provinces' ? 'provinces' : 'signalements',
    );
  }
}
