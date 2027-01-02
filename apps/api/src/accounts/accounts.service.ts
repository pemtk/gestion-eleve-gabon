import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import {
  initials,
  normalizePhone,
  type CountryCode,
  type Role,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import { manualCodes } from '../activation/manual-codes.js';
import { invitationText } from './invitation-text.js';
import { SmsGateway } from '../sms/sms.gateway.js';
import { DB, type Db } from '../db/db.module.js';
import { isUniqueViolation } from '../db/errors.js';
import * as schema from '../db/schema.js';
import { LicenseSeatsService } from '../licensing/license-seats.service.js';
import { organizations, students, users } from '../db/schema.js';

/** Base de données ou transaction : permet de créer un compte dans la même transaction que la fiche qu'il accompagne. */
export type Executor = PgDatabase<NodePgQueryResultHKT, typeof schema>;

export interface NewAccount {
  role: Role;
  name: string;
  phone: string;
  schoolId?: string | null;
  title?: string;
  organization?: string | null;
  /** Compte déjà activé (jeu de démonstration, premier administrateur). Par défaut : à activer par code SMS. */
  activated?: boolean;
  passwordHash?: string | null;
  id?: string;
}

export interface InvitedAccount {
  id: string;
  phone: string;
  name: string;
  role: string;
}

/**
 * Création des comptes. Un numéro de téléphone = un compte sur toute la plateforme (identifiant de connexion).
 * Un compte créé par l'école ou l'administrateur n'a pas de mot de passe : son titulaire l'active avec le code SMS (§2.1).
 */
@Injectable()
export class AccountsService {
  private readonly logger = new Logger(AccountsService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly sms: SmsGateway,
    private readonly seats: LicenseSeatsService,
  ) {}

  async phoneTaken(phone: string, ex: Executor = this.db): Promise<boolean> {
    const [row] = await ex
      .select({ id: users.id })
      .from(users)
      .where(eq(users.phone, normalizePhone(phone)));
    return !!row;
  }

  /** Compte existant pour ce numéro, écrit au format national ou international de l'école. */
  async byPhone(phone: string, schoolId: string, ex: Executor = this.db) {
    const [row] = await ex
      .select()
      .from(users)
      .where(
        eq(
          users.phone,
          normalizePhone(phone, await this.countryOf(schoolId, ex)),
        ),
      );
    return row ?? null;
  }

  /** Pays de l'organisation de rattachement : un numéro national prend son indicatif. */
  private async countryOf(schoolId: string | null | undefined, ex: Executor) {
    if (!schoolId) return 'GA' as CountryCode;
    const [org] = await ex
      .select({ country: organizations.country })
      .from(organizations)
      .where(eq(organizations.id, schoolId));
    return (org?.country ?? 'GA') as CountryCode;
  }

  /** Numéro au format international : un numéro national prend l'indicatif du pays de l'école. */
  async internationalPhone(
    input: string,
    schoolId: string | null | undefined,
    ex: Executor = this.db,
  ): Promise<string> {
    const phone = normalizePhone(input, await this.countryOf(schoolId, ex));
    if (!/^\+[1-9]\d{6,14}$/.test(phone))
      throw new BadRequestException('Numéro de téléphone invalide.');
    return phone;
  }

  async create(a: NewAccount, ex: Executor = this.db) {
    const phone = await this.internationalPhone(a.phone, a.schoolId, ex);
    if (await this.phoneTaken(phone, ex))
      throw new ConflictException('Un compte existe déjà avec ce numéro.');
    await this.seats.assertFree(a.role, ex);
    try {
      const [row] = await ex
        .insert(users)
        .values({
          id: a.id ?? `u-${randomUUID()}`,
          phone,
          name: a.name.trim(),
          initials: initials(a.name),
          role: a.role,
          title: a.title ?? '',
          organization: a.organization ?? null,
          passwordHash: a.passwordHash ?? null,
          activated: a.activated ?? false,
          schoolId: a.schoolId ?? null,
        })
        .returning();
      return row!;
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException('Un compte existe déjà avec ce numéro.');
      throw e;
    }
  }

  /** Compte d'un élève qui a son propre téléphone. */
  createStudent(
    student: {
      firstName: string;
      lastName: string;
      phone: string;
      schoolId: string;
    },
    ex: Executor = this.db,
  ) {
    return this.create(
      {
        role: 'eleve',
        name: `${student.firstName} ${student.lastName}`,
        phone: student.phone,
        schoolId: student.schoolId,
        title: 'Élève',
      },
      ex,
    );
  }

  /**
   * SMS d'invitation : rien à retenir, la personne ouvre l'application et choisit « Code SMS » avec son numéro.
   * (Le code lui-même est envoyé à ce moment-là, à sa demande : il reste valable quelques minutes seulement.)
   * Renvoie `false` si le SMS n'est pas parti (panne, ou serveur sans SMS où la direction remet un code en main propre) :
   * le compte existe quand même, l'invitation peut être renvoyée.
   */
  async invite(
    user: { phone: string; name: string; role: string },
    where?: string,
  ): Promise<boolean> {
    if (manualCodes()) return false;
    try {
      await this.sms.send(user.phone, invitationText(user, where));
      return true;
    } catch {
      return false; // cause écrite dans le journal par la passerelle
    }
  }

  /** Renvoie une invitation ; échoue (503) si le SMS n'est pas parti. */
  async reinvite(user: InvitedAccount): Promise<void> {
    if (!manualCodes()) await this.sms.send(user.phone, invitationText(user));
  }

  /** Invite un élève et note sur sa fiche si le SMS est parti. */
  async inviteStudent(account: InvitedAccount): Promise<boolean> {
    const smsSent = await this.invite(account);
    await this.db
      .update(students)
      .set({ smsSent })
      .where(eq(students.userId, account.id));
    return smsSent;
  }

  /**
   * Invite les élèves d'un import, l'un après l'autre et sans faire attendre la réponse. Si l'opérateur tombe en panne,
   * les suivants échouent aussitôt : leur fiche indique « SMS non envoyé » et l'école peut renvoyer l'invitation.
   */
  inviteStudentsInBackground(accounts: InvitedAccount[]): void {
    const run = async () => {
      for (const account of accounts) await this.inviteStudent(account);
    };
    run().catch((e: unknown) =>
      this.logger.error(
        `Invitations interrompues : ${e instanceof Error ? e.message : String(e)}`,
      ),
    );
  }
}
