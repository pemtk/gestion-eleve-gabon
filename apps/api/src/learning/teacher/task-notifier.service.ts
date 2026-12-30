import { Injectable } from '@nestjs/common';
import { dueLabel } from '@sge/shared';
import { ClassRecipientsService } from '../../announcements/class-recipients.service.js';
import type { tasks } from '../../db/schema.js';
import { NotificationsService } from '../../notifications/notifications.service.js';

/** Nouvelle tâche publiée : les élèves de la classe et leurs parents sont prévenus dans l'application (§6.2). */
@Injectable()
export class TaskNotifierService {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly recipients: ClassRecipientsService,
  ) {}

  async published(task: typeof tasks.$inferSelect) {
    const people = await this.recipients.of(task.schoolId, [task.classId]);
    const params = {
      title: task.title,
      subject: task.subject,
      due: dueLabel(task.due).toLowerCase(),
    };
    await this.notifications.notify(
      people.rows.map((r) => r.userId),
      {
        kind: 'task_new_student',
        params,
        target: `/taches/${task.id}`,
        dedupe: `tache:${task.id}`,
      },
    );
    for (const row of people.rows.filter((r) => r.parentIds.length))
      await this.notifications.notify(row.parentIds, {
        kind: 'task_new_parent',
        params: { ...params, firstName: row.firstName },
        target: `/activite?kid=${row.studentId}`,
        dedupe: `tache:${task.id}:${row.studentId}`,
      });
    return { notified: people.reached, unreached: people.unreached };
  }
}
