import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { and, eq, isNotNull } from 'drizzle-orm';
import {
  organizationSchema,
  organizationUpdateSchema,
  PLAN_ORDER,
  TRIAL_DAYS,
  addDays,
  todayIso,
  type Plan,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Roles } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { organizations, orgSubscriptions, users } from '../db/schema.js';
import { organizationsWithStatus } from '../db/subscription.js';
import { LicenseService } from '../licensing/license.service.js';
import { AccountsService } from '../accounts/accounts.service.js';

/** Organisations : écoles, diocèses et réseaux, avec le compte de direction à la création (§10.1). */
@Roles('admin')
@Controller('admin')
export class AdminOrganizationsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly accounts: AccountsService,
    private readonly license: LicenseService,
  ) {}

  @Get('organizations')
  organizations() {
    return organizationsWithStatus(this.db);
  }

  /** §10.1 — école, diocèse ou réseau ; une école peut être rattachée à un diocèse ou un réseau. */
  @Post('organizations')
  async createOrganization(
    @Body({ schema: organizationSchema })
    body: z.infer<typeof organizationSchema>,
  ) {
    if (body.parentId) await this.assertNetwork(body.parentId);
    if (body.director && body.type !== 'École')
      throw new BadRequestException(
        'Seule une école a un compte de direction.',
      );
    // Chez un client, la licence décide de tout : aucune formule d'abonnement ne limite l'école.
    const { local } = this.license;
    const plan = local ? (PLAN_ORDER.at(-1) as Plan) : 'Essentiel';
    const id = randomUUID();
    const result = await this.db.transaction(async (tx) => {
      const [org] = await tx
        .insert(organizations)
        .values({
          id,
          name: body.name,
          type: body.type,
          plan,
          parentId: body.parentId ?? null,
          country: body.country,
          province: body.type === 'École' ? (body.province ?? null) : null,
          level: body.type === 'École' ? (body.level ?? null) : null,
        })
        .returning();
      await tx.insert(orgSubscriptions).values({
        orgId: id,
        plan,
        period: 'annuelle',
        active: true,
        trial: !local,
        endsOn: local ? null : addDays(todayIso(), TRIAL_DAYS),
      });
      // Compte de direction (rôle « établissement ») : rattaché à l'école par `school_id`, à activer par code SMS.
      const director = body.director
        ? await this.accounts.create(
            {
              role: 'etablissement',
              name: body.director.name,
              phone: body.director.phone,
              schoolId: id,
              title: 'Direction',
              organization: body.name,
            },
            tx,
          )
        : null;
      return { org: org!, director };
    });
    const smsSent =
      !!result.director &&
      (await this.accounts.invite(result.director, body.name));
    return {
      ...result.org,
      status: local ? 'Actif' : `Essai · ${TRIAL_DAYS} j`,
      smsSent,
      director: result.director
        ? {
            id: result.director.id,
            name: result.director.name,
            phone: result.director.phone,
          }
        : null,
    };
  }

  /** Fiche d'une organisation : nom et pays ; région, niveau et rattachement pour une école. */
  @Patch('organizations/:id')
  async update(
    @Param('id') id: string,
    @Body({ schema: organizationUpdateSchema })
    body: z.infer<typeof organizationUpdateSchema>,
  ) {
    if (body.parentId) await this.assertNetwork(body.parentId);
    return this.db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(organizations)
        .where(eq(organizations.id, id));
      if (!before) throw new NotFoundException('Organisation introuvable.');
      const school = before.type === 'École';
      const [org] = await tx
        .update(organizations)
        .set({
          name: body.name,
          country: body.country,
          province: school ? (body.province ?? null) : null,
          level: school ? (body.level ?? null) : null,
          parentId: school ? body.parentId : undefined,
        })
        .where(eq(organizations.id, id))
        .returning();
      // Le nom de l'école est rappelé sur les comptes de sa direction.
      if (org!.name !== before.name)
        await tx
          .update(users)
          .set({ organization: org!.name })
          .where(and(eq(users.schoolId, id), isNotNull(users.organization)));
      return org!;
    });
  }

  /** Une école se rattache à un diocèse ou à un réseau, jamais à une autre école. */
  private async assertNetwork(parentId: string) {
    const [parent] = await this.db
      .select({ type: organizations.type })
      .from(organizations)
      .where(eq(organizations.id, parentId));
    if (!parent || parent.type === 'École')
      throw new BadRequestException(
        'Une école ne peut être rattachée qu’à un diocèse ou un réseau.',
      );
  }
}
