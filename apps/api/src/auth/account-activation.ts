import { eq } from 'drizzle-orm';
import type { Db } from '../db/db.module.js';
import { institutionalUsers, students, teachers } from '../db/schema.js';

/** Un compte vient d'être activé : les fiches élève, enseignant et partenaire suivent (listes et indicateurs d'activation). */
export async function markRecordsActivated(db: Db, userId: string) {
  await db
    .update(students)
    .set({ activated: true })
    .where(eq(students.userId, userId));
  await db
    .update(teachers)
    .set({ status: 'Activé' })
    .where(eq(teachers.userId, userId));
  await db
    .update(institutionalUsers)
    .set({ status: 'Activé' })
    .where(eq(institutionalUsers.userId, userId));
}
