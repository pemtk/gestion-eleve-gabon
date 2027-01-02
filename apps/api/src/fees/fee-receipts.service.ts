import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { BrandingService } from '../branding/branding.service.js';
import { DB, type Db } from '../db/db.module.js';
import { feePayments } from '../db/schema.js';
import { FeeAccountsService } from './fee-accounts.service.js';
import { feeReceiptPdf } from './fee-receipt-pdf.js';

/** Reçu d'un encaissement, à l'en-tête de l'école. */
@Injectable()
export class FeeReceiptsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly accounts: FeeAccountsService,
    private readonly branding: BrandingService,
  ) {}

  async find(id: string) {
    const [row] = await this.db
      .select()
      .from(feePayments)
      .where(eq(feePayments.id, id));
    if (!row) throw new NotFoundException('Reçu introuvable.');
    return row;
  }

  async pdf(id: string, schoolId: string): Promise<Buffer> {
    const row = await this.find(id);
    const [payment] = await this.accounts.payments(
      schoolId,
      eq(feePayments.id, id),
    );
    if (!payment) throw new NotFoundException('Reçu introuvable.');
    const { student } = await this.accounts.statement(schoolId, row.studentId);
    return feeReceiptPdf(await this.branding.forDocuments(schoolId), {
      payment,
      student,
      leftAfter: row.leftAfter,
    });
  }
}
