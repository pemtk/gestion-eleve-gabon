import { Body, Controller, Delete, Param, Post, Put } from '@nestjs/common';
import {
  applicationDocumentSchema,
  interviewInputSchema,
  interviewResultSchema,
} from '@sge/shared';
import type { z } from 'zod';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { Allow } from '../school/access/school-access.js';
import { SchoolPolicy } from '../school/school.policy.js';
import { ApplicationFileService } from './application-file.service.js';

/** Entretiens et pièces jointes d'une candidature. */
@Roles('etablissement')
@Allow('recruitment.manage')
@Controller('school')
export class ApplicationFileController {
  constructor(
    private readonly policy: SchoolPolicy,
    private readonly file: ApplicationFileService,
  ) {}

  @Post('job-applications/:id/interviews')
  async plan(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: interviewInputSchema })
    body: z.infer<typeof interviewInputSchema>,
  ) {
    return this.file.planInterview(await this.writable(user), id, body);
  }

  @Put('job-interviews/:id/result')
  async rate(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: interviewResultSchema })
    body: z.infer<typeof interviewResultSchema>,
  ) {
    await this.file.rateInterview(await this.writable(user), id, body);
  }

  @Delete('job-interviews/:id')
  async cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.file.cancelInterview(await this.writable(user), id);
  }

  @Post('job-applications/:id/documents')
  async addDocument(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: applicationDocumentSchema })
    body: z.infer<typeof applicationDocumentSchema>,
  ) {
    return this.file.addDocument(user, await this.writable(user), id, body);
  }

  @Delete('job-application-documents/:id')
  async removeDocument(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.file.removeDocument(await this.writable(user), id);
  }

  private async writable(user: AuthUser): Promise<string> {
    const schoolId = schoolOf(user);
    await this.policy.assertWritable(schoolId);
    return schoolId;
  }
}
