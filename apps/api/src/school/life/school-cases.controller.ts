import {
  Body,
  Controller,
  Get,
  Inject,
  Ip,
  NotFoundException,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { caseCloseSchema, caseEvaluationSchema } from '@sge/shared';
import { z } from 'zod';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { getSetting, setSetting } from '../../db/settings.js';
import { AuditService } from '../../audit/audit.service.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { CasesService } from '../cases.service.js';
import { Allow } from '../access/school-access.js';
import { ReferentsService } from '../referents.service.js';
import { SchoolPolicy } from '../school.policy.js';

const referentSchema = z.object({
  userId: z.string().min(1),
  confirmed: z.boolean(),
});

const actionSchema = z.object({
  label: z.string().trim().min(1),
  owner: z.enum(['Référente', 'Directrice', 'Prof. principal']),
});

/** Vie scolaire (§7.10) : référent, signalements confidentiels et leur traitement, chaque accès étant tracé. */
@Roles('etablissement')
@Allow('cases.manage')
@Controller('school')
export class SchoolCasesController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
    private readonly cases: CasesService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly referents: ReferentsService,
  ) {}

  /** Trace l'accès (ou la tentative refusée) à un signalement confidentiel. */
  private trace<T>(
    user: AuthUser,
    ip: string,
    action: string,
    id: string | null,
    fn: () => Promise<T>,
    details?: Record<string, unknown>,
  ) {
    return this.audit.traced(
      { action, resourceType: 'case', resourceId: id, user, ip, details },
      fn,
    );
  }

  /** §7.10 — sans référent confirmé, seuls les signalements « conduite / engagement » sont possibles. */
  @Get('referent')
  async referent(@CurrentUser() user: AuthUser, @Ip() ip: string) {
    const sid = schoolOf(user);
    const referent = await getSetting(this.db, sid, 'referent');
    const cases = await this.trace(user, ip, 'case.list', null, () =>
      this.cases.list(sid),
    );
    return {
      referent,
      /** Comptes qui peuvent être désignés : la direction et les accès « dossiers confidentiels ». */
      candidates: await this.referents.candidates(sid),
      confidentialEnabled: !!referent?.confirmed,
      delays: { acknowledgeHours: 4, evaluationHours: 24 },
      cases,
      conduct: await this.cases.conduct(sid),
    };
  }

  /** Désignation réservée à la direction : aucun droit délégué ne l'ouvre. */
  @Allow()
  @Put('referent')
  async setReferent(
    @CurrentUser() user: AuthUser,
    @Body({ schema: referentSchema }) body: z.infer<typeof referentSchema>,
    @Ip() ip: string,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const person = (await this.referents.candidates(sid)).find(
      (candidate) => candidate.id === body.userId,
    );
    if (!person)
      throw new NotFoundException(
        'Ce compte n’a pas accès aux dossiers confidentiels de l’école.',
      );
    const referent = { ...body, name: person.name };
    await setSetting(this.db, sid, 'referent', referent);
    await this.audit.record({
      action: 'case.referent.update',
      resourceType: 'setting',
      resourceId: 'referent',
      user,
      ip,
    });
    return referent;
  }

  @Get('cases/:id')
  caseDetail(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Ip() ip: string,
  ) {
    return this.trace(user, ip, 'case.read', id, () =>
      this.cases.detail(id, schoolOf(user)),
    );
  }

  @Post('cases/:id/acknowledge')
  async ack(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Ip() ip: string,
  ) {
    const result = await this.trace(user, ip, 'case.acknowledge', id, () =>
      this.cases.acknowledge(id, schoolOf(user), user.name),
    );
    // Aucun détail du dossier dans la notification : elle s'affiche sur un écran verrouillé.
    await this.notifications.notify(
      [await this.cases.reporterOf(id, schoolOf(user))],
      {
        kind: 'case_received',
        params: {},
        dedupe: `dossier:${id}`,
      },
    );
    return result;
  }

  @Post('cases/:id/evaluate')
  evaluate(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: caseEvaluationSchema })
    body: z.infer<typeof caseEvaluationSchema>,
    @Ip() ip: string,
  ) {
    return this.trace(
      user,
      ip,
      'case.evaluate',
      id,
      () => this.cases.evaluate(id, schoolOf(user), body, user.name),
      { gravity: body.gravity },
    );
  }

  @Post('cases/:id/actions')
  addAction(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: actionSchema }) body: z.infer<typeof actionSchema>,
    @Ip() ip: string,
  ) {
    return this.trace(user, ip, 'case.action.add', id, () =>
      this.cases.addAction(id, schoolOf(user), body, user.name),
    );
  }

  @Post('cases/:id/actions/:index/toggle')
  toggle(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('index') index: string,
    @Ip() ip: string,
  ) {
    return this.trace(
      user,
      ip,
      'case.action.toggle',
      id,
      () =>
        this.cases.toggleAction(id, schoolOf(user), Number(index), user.name),
      { index: Number(index) },
    );
  }

  @Post('cases/:id/prepare-close')
  prepareClose(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Ip() ip: string,
  ) {
    return this.trace(user, ip, 'case.prepare_close', id, () =>
      this.cases.toClose(id, schoolOf(user)),
    );
  }

  @Post('cases/:id/close')
  close(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: caseCloseSchema }) body: z.infer<typeof caseCloseSchema>,
    @Ip() ip: string,
  ) {
    return this.trace(user, ip, 'case.close', id, () =>
      this.cases.close(id, schoolOf(user), body, user.name),
    );
  }
}
