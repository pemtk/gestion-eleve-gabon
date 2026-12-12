import { Body, Controller, Get, Inject, Post } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import {
  ALL_REGIONS,
  COUNTRIES,
  countryByCode,
  inviteSchema,
  normalizePhone,
  type CountryCode,
} from '@sge/shared';
import { z } from 'zod';
import { Roles } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { institutionalUsers, organizations, userScopes } from '../db/schema.js';
import { AccountsService } from '../accounts/accounts.service.js';

const adminInvite = inviteSchema
  .extend({
    role: z.enum(['agent', 'partenaire']),
    scopes: z.array(z.string()).min(1, 'Choisissez au moins un périmètre.'),
    /** Pays du périmètre : borne les écoles (agent) ou les régions (partenaire) à ce pays. */
    country: z
      .enum(COUNTRIES.map((c) => c.code) as [CountryCode, ...CountryCode[]])
      .default('GA'),
  })
  .superRefine((v, ctx) => {
    if (v.role !== 'partenaire') return;
    const regions = countryByCode(v.country).regions as readonly string[];
    for (const s of v.scopes)
      if (s !== ALL_REGIONS && !regions.includes(s))
        ctx.addIssue({
          code: 'custom',
          path: ['scopes'],
          message: 'Région inconnue pour ce pays.',
        });
  });

/** Agents et partenaires : invitation, comptes et périmètres (§10.3). */
@Roles('admin')
@Controller('admin')
export class AdminUsersController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly accounts: AccountsService,
  ) {}

  @Get('users')
  users() {
    return this.db
      .select()
      .from(institutionalUsers)
      .orderBy(institutionalUsers.id);
  }

  /** §10.3 — agents (écoles assignées) et partenaires (régions autorisées, données agrégées). */
  @Post('users/invite')
  async invite(
    @Body({ schema: adminInvite }) body: z.infer<typeof adminInvite>,
  ) {
    const role = body.role;
    const result = await this.db.transaction(async (tx) => {
      const account = await this.accounts.create(
        {
          role,
          name: body.name,
          // Sans école de rattachement, le national est attribué au pays du périmètre déclaré.
          phone: normalizePhone(body.phone, body.country),
          title: role === 'agent' ? 'Agent' : 'Partenaire',
        },
        tx,
      );
      // Un agent n'accède qu'aux écoles de son périmètre, dans SON pays (les noms choisis dans l'interface sont rapprochés des établissements).
      if (role === 'agent') {
        const orgs = await tx
          .select({ id: organizations.id })
          .from(organizations)
          .where(
            and(
              eq(organizations.type, 'École'),
              eq(organizations.country, body.country),
              inArray(organizations.name, body.scopes),
            ),
          );
        if (orgs.length)
          await tx
            .insert(userScopes)
            .values(orgs.map((o) => ({ userId: account.id, orgId: o.id })));
      }
      const [row] = await tx
        .insert(institutionalUsers)
        .values({
          userId: account.id,
          name: body.name,
          role: role === 'agent' ? 'Agent' : 'Partenaire',
          scope: body.scopes.join(', '),
          country: body.country,
          provinces:
            role === 'partenaire' && !body.scopes.includes(ALL_REGIONS)
              ? body.scopes
              : null,
          status: 'Invitation envoyée',
        })
        .returning();
      return { row: row!, account };
    });
    this.accounts.invite(result.account);
    return result.row;
  }
}
