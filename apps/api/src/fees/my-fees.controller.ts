import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
  StreamableFile,
} from '@nestjs/common';
import type { FeeStatement } from '@sge/shared';
import { CurrentUser, Public, Roles, type AuthUser } from '../common/auth.js';
import { signatureOf, verifySignature } from '../files/signing.js';
import { ParentChildrenService } from '../learning/parent/parent-children.service.js';
import { FeeAccountsService } from './fee-accounts.service.js';
import { FeeReceiptsService } from './fee-receipts.service.js';

const LINK_SECONDS = 300;
const signedName = (id: string) => `fee-receipt:${id}`;

/** Scolarité vue par le parent : ce qu'il doit, ce qu'il a payé, et ses reçus. */
@Controller()
export class MyFeesController {
  constructor(
    private readonly family: ParentChildrenService,
    private readonly accounts: FeeAccountsService,
    private readonly receipts: FeeReceiptsService,
  ) {}

  @Roles('parent')
  @Get('me/parent/children/:id/fees')
  async statement(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ): Promise<FeeStatement> {
    const { s } = await this.family.kid(user.sub, id);
    const statement = await this.accounts.statement(s.schoolId, s.id);
    // Le nom de la personne qui a encaissé et la caisse restent internes à l'école.
    return {
      ...statement,
      payments: statement.payments.map((payment) => ({
        ...payment,
        author: null,
        account: '',
      })),
    };
  }

  @Roles('parent')
  @Get('me/fee-receipts/:id/url')
  async url(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const payment = await this.receipts.find(id);
    await this.family.kid(user.sub, payment.studentId);
    const expires = Math.floor(Date.now() / 1000) + LINK_SECONDS;
    const base = process.env.API_PUBLIC_URL ?? '/api';
    return {
      url: `${base}/fee-receipts/${id}/content?exp=${expires}&sig=${signatureOf(signedName(id), expires)}`,
    };
  }

  @Public()
  @Get('fee-receipts/:id/content')
  async content(
    @Param('id') id: string,
    @Query('exp') exp: string,
    @Query('sig') sig: string,
  ) {
    if (!verifySignature(signedName(id), Number(exp), sig ?? ''))
      throw new NotFoundException('Lien expiré ou invalide.');
    const { schoolId } = await this.receipts.find(id);
    return new StreamableFile(await this.receipts.pdf(id, schoolId), {
      type: 'application/pdf',
      disposition: 'attachment; filename="recu.pdf"',
    });
  }
}
