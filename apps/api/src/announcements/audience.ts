import { and, eq } from 'drizzle-orm';
import type { AuthUser } from '../common/auth.js';
import type { Db } from '../db/db.module.js';
import {
  type announcements,
  assignments,
  classes,
  studentParents,
  students,
  teachers,
} from '../db/schema.js';

export type Announcement = typeof announcements.$inferSelect;
type TargetClass = Pick<typeof classes.$inferSelect, 'id' | 'name' | 'level'>;

/** Une école du lecteur et les classes qui le concernent (la sienne, celles de ses enfants, celles où il enseigne). */
export interface ReaderSchool {
  schoolId: string;
  classes: TargetClass[];
}

/** La classe fait-elle partie de celles que vise l'annonce ? */
export function targetsClass(a: Announcement, cls: TargetClass): boolean {
  if (a.classId) return a.classId === cls.id;
  if (a.audience === 'class') return a.target === cls.name;
  if (a.audience === 'level') return a.target === cls.level;
  return true;
}

/** Le lecteur fait-il partie des destinataires ? Même règle pour la liste, les notifications et la pièce jointe. */
export function isRecipient(
  a: Announcement,
  user: Pick<AuthUser, 'sub' | 'role'>,
  school: ReaderSchool,
): boolean {
  if (a.schoolId !== school.schoolId) return false;
  if (a.authorId === user.sub) return true;
  const reached = school.classes.some((c) => targetsClass(a, c));
  if (user.role === 'eleve')
    return !['teachers', 'parents'].includes(a.audience) && reached;
  if (user.role === 'parent') return a.audience !== 'teachers' && reached;
  if (user.role === 'enseignant') {
    // L'annonce d'un collègue s'adresse aux élèves et aux parents de sa classe.
    if (a.authorId || a.audience === 'parents') return false;
    return ['school', 'teachers'].includes(a.audience) || reached;
  }
  return false;
}

/** Écoles et classes du lecteur, relues en base à chaque demande. */
export async function readerSchools(
  db: Db,
  user: AuthUser,
): Promise<ReaderSchool[]> {
  const columns = {
    schoolId: classes.schoolId,
    id: classes.id,
    name: classes.name,
    level: classes.level,
  };
  const bySchool = new Map<string, TargetClass[]>();
  if (user.role === 'parent') {
    const rows = await db
      .select(columns)
      .from(studentParents)
      .innerJoin(students, eq(students.id, studentParents.studentId))
      .innerJoin(classes, eq(classes.id, students.classId))
      .where(eq(studentParents.parentUserId, user.sub));
    for (const { schoolId, ...cls } of rows)
      bySchool.set(schoolId, [...(bySchool.get(schoolId) ?? []), cls]);
  } else if (user.schoolId) {
    const rows =
      user.role === 'eleve'
        ? await db
            .select(columns)
            .from(students)
            .innerJoin(classes, eq(classes.id, students.classId))
            .where(
              and(
                eq(students.userId, user.sub),
                eq(students.schoolId, user.schoolId),
              ),
            )
        : await db
            .select(columns)
            .from(teachers)
            .innerJoin(assignments, eq(assignments.teacherId, teachers.id))
            .innerJoin(classes, eq(classes.id, assignments.classId))
            .where(
              and(
                eq(teachers.userId, user.sub),
                eq(teachers.schoolId, user.schoolId),
              ),
            );
    bySchool.set(user.schoolId, rows);
  }
  return [...bySchool].map(([schoolId, list]) => ({ schoolId, classes: list }));
}
