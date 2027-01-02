import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { and, desc, eq, max } from 'drizzle-orm';
import { addDays, subscriptionPaymentSchema } from '@sge/shared';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import {
  organizations,
  orgSubscriptions,
  subscriptionPayments,
} from '../db/schema.js';

/** Paiements d'abonnement reçus (espèces, Mobile Money, virement…) : ils fixent la période couverte (§10.2). */
@Roles('admin')
@Controller('admin/subscriptions/:orgId/payments')
export class AdminPaymentsController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get()
  async payments(@Param('orgId') orgId: string) {
    const [org] = await this.db
      .select({ name: organizations.name })
      .from(organizations)
      .where(eq(organizations.id, orgId));
    if (!org) throw new NotFoundException('Organisation introuvable.');
    const payments = await this.db
      .select()
      .from(subscriptionPayments)
      .where(eq(subscriptionPayments.orgId, orgId))
      .orderBy(desc(subscriptionPayments.paidOn));
    return { organization: org.name, payments };
  }

  /** Un paiement met fin à l'essai, réactive l'organisation et prolonge sa période. */
  @Post()
  record(
    @CurrentUser() user: AuthUser,
    @Param('orgId') orgId: string,
    @Body({ schema: subscriptionPaymentSchema })
    body: z.infer<typeof subscriptionPaymentSchema>,
  ) {
    return this.db.transaction(async (tx) => {
      const [sub] = await tx
        .select()
        .from(orgSubscriptions)
        .where(eq(orgSubscriptions.orgId, orgId))
        .for('update');
      if (!sub) throw new NotFoundException('Organisation introuvable.');
      const [payment] = await tx
        .insert(subscriptionPayments)
        .values({ id: randomUUID(), orgId, ...body, recordedBy: user.sub })
        .returning();
      const paidUntil = sub.trial ? '' : (sub.endsOn ?? '');
      await tx
        .update(orgSubscriptions)
        .set({
          active: true,
          trial: false,
          endsOn: paidUntil > body.coversTo ? paidUntil : body.coversTo,
        })
        .where(eq(orgSubscriptions.orgId, orgId));
      return payment!;
    });
  }

  /** Paiement saisi par erreur : la période revient à celle des paiements restants. */
  @Delete(':id')
  remove(@Param('orgId') orgId: string, @Param('id') id: string) {
    return this.db.transaction(async (tx) => {
      const [removed] = await tx
        .delete(subscriptionPayments)
        .where(
          and(
            eq(subscriptionPayments.id, id),
            eq(subscriptionPayments.orgId, orgId),
          ),
        )
        .returning();
      if (!removed) throw new NotFoundException('Paiement introuvable.');
      const [left] = await tx
        .select({ until: max(subscriptionPayments.coversTo) })
        .from(subscriptionPayments)
        .where(eq(subscriptionPayments.orgId, orgId));
      // Sans autre paiement, la période s'arrête la veille de celle qui est retirée.
      await tx
        .update(orgSubscriptions)
        .set({ endsOn: left?.until ?? addDays(removed.coversFrom, -1) })
        .where(eq(orgSubscriptions.orgId, orgId));
      return { id: removed.id };
    });
  }
}
