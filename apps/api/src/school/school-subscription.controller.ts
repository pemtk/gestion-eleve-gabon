import { Body, Controller, Delete, Get, Inject } from '@nestjs/common';
import { Post } from '@nestjs/common';
import {
  PLAN_ORDER,
  PLANS,
  planFeatureList,
  planLevel,
  planPrice,
  type Plan,
} from '@sge/shared';
import { eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { organizations } from '../db/schema.js';
import {
  getSubscription,
  schoolName,
  setRequestedPlan,
} from '../db/subscription.js';

import { schoolBadges } from './badges.js';
import { AllowAnyAccess } from './access/school-access.js';

/** §10.2 côté établissement : voir sa formule et demander un changement (validé par l'administrateur). */
@Roles('etablissement')
@Controller('school')
export class SchoolSubscriptionController {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Identité de l'établissement connecté (nom, rattachement) : affichée dans l'en-tête de l'espace. */
  @AllowAnyAccess()
  @Get('profile')
  async profile(@CurrentUser() user: AuthUser) {
    const sid = schoolOf(user);
    return {
      id: sid,
      name: await schoolName(this.db, sid),
      badges: await schoolBadges(this.db, sid),
    };
  }

  @AllowAnyAccess()
  @Get('subscription')
  async get(@CurrentUser() user: AuthUser) {
    const { plan, features, suspended, requestedPlan, status, endsOn } =
      await getSubscription(this.db, schoolOf(user));
    return {
      plan,
      suspended,
      status,
      dueDate: endsOn && endsOn.split('-').reverse().join('/'),
      requestedPlan,
      features,
      onTrial: status.startsWith('Essai ·'),
      ...planFeatureList(plan),
      price: planPrice(plan),
      ...(await this.organization(schoolOf(user))),
      plans: PLAN_ORDER.map((p) => ({
        plan: p,
        price: planPrice(p),
        current: p === plan,
        requested: p === requestedPlan,
        upgrade: planLevel(p) > planLevel(plan),
      })),
    };
  }

  /** Organisation de rattachement (diocèse, réseau), si elle est renseignée. */
  private async organization(id: string) {
    const parent = alias(organizations, 'parent');
    const [row] = await this.db
      .select({ network: parent.name })
      .from(organizations)
      .leftJoin(parent, eq(parent.id, organizations.parentId))
      .where(eq(organizations.id, id));
    return { network: row?.network ?? null };
  }

  @Post('subscription/request')
  async request(
    @CurrentUser() user: AuthUser,
    @Body({ schema: z.object({ plan: z.enum(PLANS) }) }) body: { plan: Plan },
  ) {
    const sid = schoolOf(user);
    const s = await getSubscription(this.db, sid);
    await setRequestedPlan(
      this.db,
      sid,
      body.plan === s.plan ? null : body.plan,
    );
    return this.get(user);
  }

  @Delete('subscription/request')
  async cancel(@CurrentUser() user: AuthUser) {
    await setRequestedPlan(this.db, schoolOf(user), null);
    return this.get(user);
  }
}
