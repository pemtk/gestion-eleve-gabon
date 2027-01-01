import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { linkRequests, studentParents } from '../../db/schema.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { SchoolPolicy } from '../school.policy.js';
import { Allow } from '../access/school-access.js';

/** Demandes de rattachement des parents : acceptation ou refus par l'école. */
@Roles('etablissement')
@Allow('users.manage')
@Controller('school')
export class SchoolLinkRequestsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
    private readonly notifications: NotificationsService,
  ) {}

  @Get('link-requests')
  linkRequests(@CurrentUser() user: AuthUser) {
    return this.db
      .select()
      .from(linkRequests)
      .where(eq(linkRequests.schoolId, schoolOf(user)))
      .orderBy(linkRequests.id);
  }

  @Post('link-requests/:id/:decision')
  async decide(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('decision') decision: string,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    if (!['accept', 'refuse'].includes(decision)) throw new NotFoundException();
    const request = await this.db.transaction(async (tx) => {
      const [r] = await tx
        .update(linkRequests)
        .set({ decision: decision === 'accept' ? 'ok' : 'no' })
        .where(
          and(
            eq(linkRequests.id, id),
            eq(linkRequests.schoolId, sid),
            isNull(linkRequests.decision),
          ),
        )
        .returning();
      if (!r) throw new NotFoundException();
      // Validation : le parent voit désormais l'enfant dans son application (la limite de 2 parents est levée par l'école).
      if (decision === 'accept' && r.studentId && r.parentUserId) {
        await tx
          .insert(studentParents)
          .values({
            studentId: r.studentId,
            name: r.parent,
            relation: r.relation,
            parentUserId: r.parentUserId,
          })
          .onConflictDoNothing();
      }
      return r;
    });
    await this.notifications.notify([request.parentUserId], {
      kind: decision === 'accept' ? 'link_accepted' : 'link_refused',
      params: { child: request.child },
      target: decision === 'accept' ? '/activite' : '',
      dedupe: `rattachement:${request.id}`,
    });
    return request;
  }
}
