import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { DB, type Db } from '../db/db.module.js';
import { studentParents, students, users } from '../db/schema.js';

/** Un élève destinataire et ses parents ; `null` pour une personne sans compte. */
export interface StudentRecipients {
  studentId: string;
  firstName: string;
  userId: string | null;
  parentIds: string[];
}

export interface ReachCount {
  students: number;
  parents: number;
}

/** Élèves de classes données et leurs parents, avec le compte exact de ceux que l'application peut joindre. */
@Injectable()
export class ClassRecipientsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async of(schoolId: string, classIds: string[]) {
    if (!classIds.length)
      return { rows: [], reached: zero(), unreached: zero() };
    const scope = and(
      eq(students.schoolId, schoolId),
      inArray(students.classId, classIds),
    );
    const parentUser = alias(users, 'parent_user');
    const [kids, parents] = await Promise.all([
      this.db
        .select({
          studentId: students.id,
          firstName: students.firstName,
          userId: students.userId,
          active: users.activated,
        })
        .from(students)
        .leftJoin(users, eq(users.id, students.userId))
        .where(scope),
      this.db
        .select({
          linkId: studentParents.id,
          studentId: studentParents.studentId,
          userId: studentParents.parentUserId,
          active: parentUser.activated,
        })
        .from(studentParents)
        .innerJoin(students, eq(students.id, studentParents.studentId))
        .leftJoin(parentUser, eq(parentUser.id, studentParents.parentUserId))
        .where(scope),
    ]);
    const parentsOf = new Map<string, string[]>();
    for (const p of parents)
      if (p.userId)
        parentsOf.set(p.studentId, [
          ...(parentsOf.get(p.studentId) ?? []),
          p.userId,
        ]);
    const rows: StudentRecipients[] = kids.map((k) => ({
      studentId: k.studentId,
      firstName: k.firstName,
      userId: k.userId,
      parentIds: parentsOf.get(k.studentId) ?? [],
    }));
    const active = kids.filter((k) => k.active).length;
    return {
      rows,
      /** Comptes activés : ces personnes voient l'information dans l'application. */
      reached: {
        students: active,
        parents: new Set(parents.filter((p) => p.active).map((p) => p.userId))
          .size,
      },
      /** Sans compte, ou compte jamais activé : l'école doit les prévenir autrement. */
      unreached: {
        students: kids.length - active,
        parents: new Set(
          parents
            .filter((p) => !p.active)
            .map((p) => p.userId ?? `lien-${p.linkId}`),
        ).size,
      },
    };
  }
}

const zero = (): ReachCount => ({ students: 0, parents: 0 });
