import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Inject,
  NotFoundException,
  Param,
  Patch,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { dayFromIso, taskUpdateSchema, type TaskUpdate } from '@sge/shared';
import {
  CurrentUser,
  Roles,
  schoolOf,
  type AuthUser,
} from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { taskCompletions, tasks } from '../../db/schema.js';
import { SchoolPolicy } from '../../school/school.policy.js';
import { assertTeaches } from '../context.js';

/** Corriger ou retirer une tâche déjà publiée (§6.2). */
@Roles('enseignant')
@Controller('me/teacher')
export class TeacherTaskEditController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly policy: SchoolPolicy,
  ) {}

  @Patch('tasks/:id')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body({ schema: taskUpdateSchema }) body: TaskUpdate,
  ) {
    await this.assertMine(user, id);
    await this.db
      .update(tasks)
      .set({
        title: body.title,
        description: body.description,
        due: dayFromIso(body.due),
      })
      .where(eq(tasks.id, id));
    return { id };
  }

  /** Une tâche déjà commencée par un élève ne se supprime pas : ses points et son temps de travail en dépendent. */
  @Delete('tasks/:id')
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.assertMine(user, id);
    await this.db.transaction(async (tx) => {
      await tx
        .select({ id: tasks.id })
        .from(tasks)
        .where(eq(tasks.id, id))
        .for('update');
      const [started] = await tx
        .select({ studentId: taskCompletions.studentId })
        .from(taskCompletions)
        .where(eq(taskCompletions.taskId, id))
        .limit(1);
      if (started)
        throw new ConflictException(
          'Des élèves ont déjà commencé cette tâche : elle ne peut plus être supprimée, mais vous pouvez la corriger.',
        );
      await tx.delete(tasks).where(eq(tasks.id, id));
    });
    return { id };
  }

  /** La tâche doit être celle de l'enseignant, dans une classe qu'il a toujours. */
  private async assertMine(user: AuthUser, id: string) {
    const sid = schoolOf(user);
    await this.policy.assertWritable(sid);
    const [task] = await this.db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.schoolId, sid)));
    if (!task) throw new NotFoundException('Tâche introuvable.');
    const { teacherId } = await assertTeaches(this.db, user, task.classId);
    if (task.teacherId !== teacherId)
      throw new NotFoundException('Tâche introuvable.');
  }
}
