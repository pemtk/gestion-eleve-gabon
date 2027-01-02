import { Body, Controller, Get, Inject, Post } from '@nestjs/common';
import { ANNOUNCE_TEMPLATES } from '@sge/shared';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { AnnouncementsService } from '../../announcements/announcements.service.js';
import { DB, type Db } from '../../db/db.module.js';
import { announcements } from '../../db/schema.js';
import { SchoolPolicy } from '../../school/school.policy.js';
import { assertTeaches } from '../context.js';

const announceSchema = z.object({
  classId: z.string(),
  message: z.string().trim().min(1),
  attachment: z.string().optional(),
});

/** Annonces à une classe de l'enseignant (§6.6). */
@Roles('enseignant')
@Controller('me/teacher')
export class TeacherAnnouncementsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly delivery: AnnouncementsService,
    private readonly policy: SchoolPolicy,
  ) {}

  @Get('announcement-templates')
  templates() {
    return ANNOUNCE_TEMPLATES;
  }

  /** Annonce à UNE classe de l'enseignant : conservée, notifiée, avec le nombre réel d'élèves et de parents joints. */
  @Post('announcements')
  async announce(
    @CurrentUser() user: AuthUser,
    @Body({ schema: announceSchema }) body: z.infer<typeof announceSchema>,
  ) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const cls = await assertTeaches(this.db, user, body.classId);
    const [a] = await this.db
      .insert(announcements)
      .values({
        id: randomUUID(),
        schoolId: sid,
        title: '',
        message: body.message,
        audience: 'class',
        target: cls.className,
        authorId: user.sub,
        classId: body.classId,
      })
      .returning();
    return {
      sent: true,
      id: a!.id,
      ...(await this.delivery.deliver(a!, user.name)),
      message: body.message,
    };
  }
}
