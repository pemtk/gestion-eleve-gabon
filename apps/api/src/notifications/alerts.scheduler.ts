import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { and, eq, gt, gte, isNotNull, lte, notExists } from 'drizzle-orm';
import { dueLabel } from '@sge/shared';
import { SCHOOL_TIME_ZONE } from '../common/timezone.js';
import { IncidentsService } from '../incidents/incidents.service.js';
import { DB, type Db } from '../db/db.module.js';
import {
  studentParents,
  students,
  taskCompletions,
  tasks,
} from '../db/schema.js';
import { NotificationsService } from './notifications.service.js';

const DAY_MS = 86_400_000;

/** Alertes automatiques des parents (§5.4) : échéance proche non faite (a1), inactivité 3 jours (a2). */
@Injectable()
export class AlertsScheduler {
  private readonly logger = new Logger('Alertes');
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly notifications: NotificationsService,
    private readonly incidents: IncidentsService,
  ) {}

  /** Toutes les heures, de 7 h à 19 h : aucun rappel ne sonne la nuit. */
  @Cron('0 7-19 * * *', { timeZone: SCHOOL_TIME_ZONE })
  async run() {
    try {
      await this.dueTomorrow();
      await this.inactiveThreeDays();
      await this.incidents.resolve('rappels');
    } catch (e) {
      this.logger.error((e as Error).message);
      await this.incidents.report('rappels');
    }
  }

  /** a1 — tâche qui échoit dans les 24 h et reste « non faite » : élève + parents prévenus une fois. */
  private async dueTomorrow() {
    const now = new Date();
    const soon = now.getTime() + DAY_MS;
    const due = await this.db
      .select()
      .from(tasks)
      .where(
        and(
          lte(tasks.due, new Date(soon)),
          gte(tasks.due, new Date(now.getTime() - DAY_MS)),
        ),
      );
    for (const task of due) {
      const roster = await this.db
        .select()
        .from(students)
        // Un élève sans téléphone ne peut pas valider de tâche : ses parents ne sont pas relancés.
        .where(
          and(eq(students.classId, task.classId), isNotNull(students.phone)),
        );
      const done = new Set(
        (
          await this.db
            .select({ studentId: taskCompletions.studentId })
            .from(taskCompletions)
            .where(
              and(
                eq(taskCompletions.taskId, task.id),
                eq(taskCompletions.status, 'done'),
              ),
            )
        ).map((r) => r.studentId),
      );
      for (const s of roster.filter((r) => !done.has(r.id))) {
        const parents = await this.parentsOf(s.id);
        await this.notifications.notify([s.userId], {
          kind: 'task_due_student',
          params: {
            title: task.title,
            subject: task.subject,
            due: dueLabel(task.due).toLowerCase(),
          },
          target: `/taches/${task.id}`,
          dedupe: `a1:${task.id}:${s.id}`,
        });
        await this.notifications.notify(parents, {
          kind: 'task_due_parent',
          params: {
            firstName: s.firstName,
            title: task.title,
            due: dueLabel(task.due).toLowerCase(),
          },
          target: '/activite',
          pref: 'a1',
          dedupe: `a1:${task.id}:${s.id}`,
        });
      }
    }
  }

  /** a2 — aucun travail validé depuis 3 jours : les parents sont prévenus (au plus une fois par semaine). */
  private async inactiveThreeDays() {
    const now = new Date();
    const since = new Date(now.getTime() - 3 * DAY_MS);
    const all = await this.db
      .select()
      .from(students)
      .where(
        and(
          eq(students.activated, true),
          isNotNull(students.classId),
          notExists(
            this.db
              .select({ id: taskCompletions.studentId })
              .from(taskCompletions)
              .where(
                and(
                  eq(taskCompletions.studentId, students.id),
                  gt(taskCompletions.completedAt, since),
                ),
              ),
          ),
        ),
      );
    const week = `${now.getFullYear()}-w${String(Math.ceil((now.getTime() - new Date(now.getFullYear(), 0, 1).getTime()) / (7 * DAY_MS))).padStart(2, '0')}`;
    for (const s of all) {
      await this.notifications.notify(await this.parentsOf(s.id), {
        kind: 'inactive',
        params: { firstName: s.firstName },
        target: '/activite',
        pref: 'a2',
        dedupe: `a2:${s.id}:${week}`,
      });
    }
  }

  /** Comptes des parents rattachés à l'élève (null tant que le parent n'a pas d'application). */
  private async parentsOf(studentId: string) {
    return (
      await this.db
        .select({ parentUserId: studentParents.parentUserId })
        .from(studentParents)
        .where(eq(studentParents.studentId, studentId))
    ).map((r) => r.parentUserId);
  }
}
