import {
  Controller,
  Get,
  HttpCode,
  Inject,
  Ip,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { and, asc, eq, inArray, isNotNull, ne, type SQL } from 'drizzle-orm';
import type { TwoStepAccount } from '@sge/shared';
import { AuditService } from '../../audit/audit.service.js';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { twoStep, users } from '../../db/schema.js';
import { WithoutLicense } from '../../licensing/license.guard.js';
import { RefreshTokens } from '../refresh-tokens.service.js';

/** Téléphone perdu et codes de secours aussi : la direction (son école) ou l'administrateur retire la deuxième étape, geste tracé. */
@Roles('etablissement', 'admin')
@WithoutLicense()
@Controller('two-step-accounts')
export class TwoStepAccountsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly refresh: RefreshTokens,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<TwoStepAccount[]> {
    return this.db
      .select({
        id: users.id,
        name: users.name,
        phone: users.phone,
        title: users.title,
      })
      .from(twoStep)
      .innerJoin(users, eq(users.id, twoStep.userId))
      .where(and(isNotNull(twoStep.enabledAt), this.reachable(user)))
      .orderBy(asc(users.name), asc(users.id));
  }

  @Post(':userId/reset')
  @HttpCode(200)
  reset(
    @CurrentUser() user: AuthUser,
    @Ip() ip: string,
    @Param('userId') id: string,
  ) {
    return this.audit.traced(
      {
        action: 'auth.two_step.reset',
        resourceType: 'user',
        resourceId: id,
        user,
        ip,
      },
      async () => {
        const [done] = await this.db
          .delete(twoStep)
          .where(
            and(
              eq(twoStep.userId, id),
              isNotNull(twoStep.enabledAt),
              inArray(
                twoStep.userId,
                this.db
                  .select({ id: users.id })
                  .from(users)
                  .where(this.reachable(user)),
              ),
            ),
          )
          .returning({ id: twoStep.userId });
        if (!done) throw new NotFoundException('Compte introuvable.');
        // L'appareil perdu est peut-être encore connecté : ses sessions sont fermées.
        await this.refresh.revokeAll(id);
        return { ok: true };
      },
    );
  }

  /** Jamais son propre compte (il se règle avec un code), et pour la direction seulement ceux de son école. */
  private reachable(user: AuthUser): SQL | undefined {
    return and(
      ne(users.id, user.sub),
      user.role === 'admin' ? undefined : eq(users.schoolId, schoolOf(user)),
    );
  }
}
