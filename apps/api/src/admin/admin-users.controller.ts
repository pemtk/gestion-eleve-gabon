import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
} from '@nestjs/common';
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
import { manualCodes } from '../activation/manual-codes.js';
import { DB, type Db } from '../db/db.module.js';
import {
  institutionalUsers,
  organizations,
  users,
  userScopes,
} from '../db/schema.js';
import { AccountLifecycleService } from '../accounts/account-lifecycle.service.js';
import { AccountsService } from '../accounts/accounts.service.js';

const adminInvite = inviteSchema
  .extend({
    role: z.enum(['agent', 'partenaire']),
    scopes: z.array(z.string()).default([]),
    /** Pays du périmètre : borne les écoles (agent) ou les régions (partenaire) — plusieurs pays pour un réseau transfrontalier. */
    countries: z
      .array(
        z.enum(COUNTRIES.map((c) => c.code) as [CountryCode, ...CountryCode[]]),
      )
      .min(1, 'Choisissez au moins un pays.'),
    /** Réseaux autorisés (partenaire) : identifiants d'organisations — diocèses, réseaux — dans les pays choisis. */
    networks: z.array(z.string()).default([]),
  })
  .superRefine((v, ctx) => {
    if (v.role === 'agent' && !v.scopes.length)
      ctx.addIssue({
        code: 'custom',
        path: ['scopes'],
        message: 'Choisissez au moins une école.',
      });
    if (v.role !== 'partenaire') return;
    if (!v.scopes.length && !v.networks.length)
      ctx.addIssue({
        code: 'custom',
        path: ['scopes'],
        message: 'Choisissez au moins un périmètre.',
      });
    const regions = v.countries.flatMap(
      (c) => countryByCode(c).regions as readonly string[],
    );
    for (const s of v.scopes)
      if (s !== ALL_REGIONS && !regions.includes(s))
        ctx.addIssue({
          code: 'custom',
          path: ['scopes'],
          message: 'Région inconnue pour ces pays.',
        });
  });

/** Libellé de périmètre dérivé de la donnée structurée (plus de texte libre qui pourrait diverger). */
function scopeLabel(
  u: {
    role: string;
    countries: string[];
    provinces: string[] | null;
    networks: string[] | null;
  },
  networkNames: Map<string, string>,
): string {
  const parts = [
    ...(u.networks ?? []).map((id) => networkNames.get(id) ?? id),
    ...(u.provinces ?? []),
  ];
  const geo = parts.length ? parts.join(', ') : ALL_REGIONS;
  return u.countries.length > 1 ? `${geo} · ${u.countries.join(' + ')}` : geo;
}

/** Agents et partenaires : invitation, comptes et périmètres (§10.3). */
@Roles('admin')
@Controller('admin')
export class AdminUsersController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly accounts: AccountsService,
    private readonly lifecycle: AccountLifecycleService,
  ) {}

  @Get('users')
  async users() {
    const accounts = await this.db
      .select({ u: institutionalUsers, disabledAt: users.disabledAt })
      .from(institutionalUsers)
      .leftJoin(users, eq(users.id, institutionalUsers.userId))
      .orderBy(institutionalUsers.id);
    const rows = accounts.map(({ u, disabledAt }) => ({
      ...u,
      disabled: !!disabledAt,
      status: disabledAt ? 'Désactivé' : u.status,
    }));
    const netIds = [...new Set(rows.flatMap((r) => r.networks ?? []))];
    const [assigned, netOrgs] = await Promise.all([
      this.db
        .select({
          userId: userScopes.userId,
          name: organizations.name,
        })
        .from(userScopes)
        .innerJoin(organizations, eq(userScopes.orgId, organizations.id)),
      netIds.length
        ? this.db
            .select({ id: organizations.id, name: organizations.name })
            .from(organizations)
            .where(inArray(organizations.id, netIds))
        : Promise.resolve([]),
    ]);
    const schoolsOf = new Map<string, string[]>();
    for (const a of assigned) {
      const list = schoolsOf.get(a.userId) ?? [];
      list.push(a.name);
      schoolsOf.set(a.userId, list);
    }
    const networkNames = new Map(netOrgs.map((o) => [o.id, o.name]));
    return rows.map(({ userId, ...u }) => ({
      ...u,
      /** Une ligne sans compte ne se connecte pas : rien à désactiver. */
      hasAccount: !!userId,
      scope:
        u.role === 'Agent'
          ? (schoolsOf.get(userId ?? '') ?? []).join(', ') || 'Aucune école'
          : scopeLabel(u, networkNames),
    }));
  }

  /** Désactive un agent ou un partenaire (il ne peut plus se connecter), ou le réactive. */
  @Put('users/:id/disabled')
  async setDisabled(
    @Param('id') id: string,
    @Body({ schema: z.object({ disabled: z.boolean() }) })
    { disabled }: { disabled: boolean },
  ) {
    const [row] = /^\d{1,9}$/.test(id)
      ? await this.db
          .select({ userId: institutionalUsers.userId })
          .from(institutionalUsers)
          .where(eq(institutionalUsers.id, Number(id)))
      : [];
    if (!row?.userId) throw new NotFoundException('Compte introuvable.');
    await this.lifecycle.setDisabled(row.userId, disabled);
    return { disabled };
  }

  /** §10.3 — agents (écoles assignées) et partenaires (régions et réseaux autorisés, données agrégées). */
  @Post('users/invite')
  async invite(
    @Body({ schema: adminInvite }) body: z.infer<typeof adminInvite>,
  ) {
    const role = body.role;
    if (role === 'partenaire' && body.networks.length) {
      const netOrgs = await this.db
        .select({
          id: organizations.id,
          type: organizations.type,
          country: organizations.country,
        })
        .from(organizations)
        .where(inArray(organizations.id, body.networks));
      const bad =
        netOrgs.length !== body.networks.length ||
        netOrgs.some(
          (o) =>
            o.type === 'École' ||
            !body.countries.includes(o.country as CountryCode),
        );
      if (bad)
        throw new BadRequestException(
          'Réseau inconnu ou hors des pays choisis.',
        );
    }
    const result = await this.db.transaction(async (tx) => {
      const account = await this.accounts.create(
        {
          role,
          name: body.name,
          // Sans école de rattachement, le national est attribué au premier pays du périmètre déclaré.
          phone: normalizePhone(body.phone, body.countries[0]),
          title: role === 'agent' ? 'Agent' : 'Partenaire',
        },
        tx,
      );
      // Un agent n'accède qu'aux écoles de son périmètre, dans SES pays.
      if (role === 'agent') {
        const orgs = await tx
          .select({ id: organizations.id })
          .from(organizations)
          .where(
            and(
              eq(organizations.type, 'École'),
              inArray(organizations.country, body.countries),
              inArray(organizations.id, body.scopes),
            ),
          );
        if (orgs.length !== new Set(body.scopes).size)
          throw new BadRequestException(
            'Une école choisie est introuvable dans ces pays.',
          );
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
          countries: body.countries,
          provinces:
            role === 'partenaire' &&
            body.scopes.length &&
            !body.scopes.includes(ALL_REGIONS)
              ? body.scopes
              : null,
          networks:
            role === 'partenaire' && body.networks.length
              ? body.networks
              : null,
          status: 'Invitation envoyée',
        })
        .returning();
      return { row: row!, account };
    });
    const smsSent = await this.accounts.invite(result.account);
    if (!smsSent && !manualCodes())
      await this.db
        .update(institutionalUsers)
        .set({ status: 'Invitation non envoyée' })
        .where(eq(institutionalUsers.id, result.row.id));
    return { ...result.row, smsSent };
  }
}
