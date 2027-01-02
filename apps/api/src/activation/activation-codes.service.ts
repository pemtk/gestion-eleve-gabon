import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, ilike, ne, or, type SQL, isNull } from 'drizzle-orm';
import type { ActivationAccount, ActivationCode } from '@sge/shared';
import { OtpService } from '../auth/otp.service.js';
import { schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { users } from '../db/schema.js';

const LIMIT = 30;

/** Codes remis en main propre : premier accès ou mot de passe oublié, quand le serveur n'envoie pas de SMS. */
@Injectable()
export class ActivationCodesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly otp: OtpService,
  ) {}

  /** Comptes trouvés ; sans recherche, ceux qui attendent leur premier accès. */
  accounts(user: AuthUser, search: string): Promise<ActivationAccount[]> {
    const text = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    const digits = search.replace(/\D/g, '').replace(/^0+/, '');
    return this.db
      .select({
        id: users.id,
        name: users.name,
        phone: users.phone,
        title: users.title,
        activated: users.activated,
      })
      .from(users)
      .where(
        and(
          this.reachable(user),
          search
            ? or(
                ilike(users.name, text),
                digits.length > 2
                  ? ilike(users.phone, `%${digits}%`)
                  : undefined,
              )
            : eq(users.activated, false),
          isNull(users.disabledAt),
        ),
      )
      .orderBy(asc(users.name), asc(users.id))
      .limit(LIMIT);
  }

  async create(user: AuthUser, id: string): Promise<ActivationCode> {
    const [account] = await this.db
      .select({ phone: users.phone })
      .from(users)
      .where(and(eq(users.id, id), this.reachable(user)));
    if (!account) throw new NotFoundException('Compte introuvable.');
    return this.otp.createManual(account.phone);
  }

  /** La direction n'atteint que les comptes de son école ; personne ne crée ici un code pour soi ni pour un administrateur. */
  private reachable(user: AuthUser): SQL | undefined {
    return and(
      ne(users.role, 'admin'),
      ne(users.id, user.sub),
      user.role === 'admin' ? undefined : eq(users.schoolId, schoolOf(user)),
    );
  }
}
