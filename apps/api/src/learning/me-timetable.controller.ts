import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
} from '@nestjs/common';
import { CurrentUser, Roles, schoolOf, type AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import { classes } from '../db/schema.js';
import { and, eq } from 'drizzle-orm';
import { TimetableService } from '../school/timetable.service.js';
import { assertTeaches, studentOf, teacherClasses } from './context.js';
import { ParentChildrenService } from './parent/parent-children.service.js';

/**
 * Emploi du temps côté utilisateurs : grille de la classe pour l'élève et les parents,
 * créneaux personnels pour l'enseignant (qui peut aussi consulter la grille complète de ses classes).
 */
@Roles('eleve', 'parent', 'enseignant')
@Controller('me')
export class MeTimetableController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly timetable: TimetableService,
    private readonly children: ParentChildrenService,
  ) {}

  @Get('timetable')
  async mine(@CurrentUser() user: AuthUser) {
    if (user.role === 'enseignant') {
      const mine = await teacherClasses(this.db, user);
      return {
        type: 'teacher' as const,
        entries: mine.teacherId
          ? await this.timetable.entriesForTeacher(
              schoolOf(user),
              mine.teacherId,
            )
          : [],
        classes: mine.classes.map((c) => ({
          id: c.classId,
          name: c.className,
        })),
      };
    }
    if (user.role === 'eleve') {
      const student = await studentOf(this.db, user);
      if (!student)
        throw new NotFoundException('Compte non rattaché à une fiche élève.');
      const [cls] = await this.db
        .select({ name: classes.name })
        .from(classes)
        .where(
          and(
            eq(classes.id, student.classId),
            eq(classes.schoolId, student.schoolId),
          ),
        );
      return {
        type: 'student' as const,
        className: cls?.name ?? '',
        entries: await this.timetable.entriesForClass(
          student.schoolId,
          student.classId,
        ),
      };
    }
    // parent : la grille de chaque enfant rattaché (filtrée sur l'école de l'enfant, pas celle du parent)
    const kids = await this.children.kids(user.sub);
    return {
      type: 'parent' as const,
      children: await Promise.all(
        kids.map(async (k) => ({
          studentId: k.s.id,
          name: `${k.s.firstName} ${k.s.lastName}`,
          className: k.className,
          entries: await this.timetable.entriesForClass(
            k.s.schoolId,
            k.s.classId,
          ),
        })),
      ),
    };
  }

  /** Grille complète d'une classe que l'enseignant enseigne (toutes matières confondues). */
  @Roles('enseignant')
  @Get('teacher/classes/:classId/timetable')
  async classGrid(
    @CurrentUser() user: AuthUser,
    @Param('classId') classId: string,
  ) {
    await assertTeaches(this.db, user, classId);
    return this.timetable.entriesForClass(schoolOf(user), classId);
  }
}
