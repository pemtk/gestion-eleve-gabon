import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, lte } from 'drizzle-orm';
import { DB, type Db } from '../db/db.module.js';
import { rewards, studentParents, type students } from '../db/schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';

/** Récompense fixée par un parent (§5.6) : il est prévenu quand son enfant atteint le nombre de points. */
@Injectable()
export class RewardNotifierService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly notifications: NotificationsService,
  ) {}

  /** À appeler après un gain : seules les récompenses dont le seuil vient d'être franchi préviennent. */
  async afterGain(
    student: typeof students.$inferSelect,
    points: number,
    gained: number,
  ) {
    const reached = await this.db
      .select({ r: rewards })
      .from(rewards)
      .innerJoin(
        studentParents,
        eq(studentParents.parentUserId, rewards.ownerId),
      )
      .where(
        and(
          eq(studentParents.studentId, student.id),
          lte(rewards.threshold, points),
          gt(rewards.threshold, points - gained),
        ),
      );
    for (const { r } of reached)
      await this.notifications.notify([r.ownerId], {
        kind: 'reward_reached',
        params: { firstName: student.firstName, title: r.label },
        target: '/recompenses',
        dedupe: `recompense:${r.id}:${student.id}`,
      });
  }
}
