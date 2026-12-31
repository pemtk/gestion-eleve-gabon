import { and, eq } from 'drizzle-orm';
import { SALARY_DOCUMENT } from '@sge/shared';
import type { AuthUser } from '../common/auth.js';
import type { Db } from '../db/db.module.js';
import { getSetting } from '../db/settings.js';
import { isRecipient, readerSchools } from '../announcements/audience.js';
import { accessOf, conversationById } from '../messaging/access.js';
import {
  announcements,
  assignments,
  files,
  staff,
  staffDocuments,
  studentParents,
  students,
  tasks,
  teachers,
  users,
  visitReports,
} from '../db/schema.js';
import { hasPermission } from '../school/access/school-access.js';

type FileRow = typeof files.$inferSelect;

/** Le lecteur a-t-il un enfant dans cet établissement (et, si `classId`, dans cette classe) ? */
async function parentHasChild(
  db: Db,
  parentId: string,
  schoolId: string,
  classId?: string | null,
): Promise<boolean> {
  const rows = await db
    .select({ id: students.id })
    .from(studentParents)
    .innerJoin(students, eq(students.id, studentParents.studentId))
    .where(
      and(
        eq(studentParents.parentUserId, parentId),
        eq(students.schoolId, schoolId),
        classId ? eq(students.classId, classId) : undefined,
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** L'enseignant connecté a-t-il cette classe dans ses affectations ? */
async function teachesClass(
  db: Db,
  userId: string,
  schoolId: string,
  classId: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: assignments.id })
    .from(assignments)
    .innerJoin(teachers, eq(teachers.id, assignments.teacherId))
    .where(
      and(
        eq(teachers.userId, userId),
        eq(teachers.schoolId, schoolId),
        eq(assignments.schoolId, schoolId),
        eq(assignments.classId, classId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** Deux comptes se côtoient-ils : même établissement, ou parent d'un élève de l'établissement de l'autre ? */
async function sameCommunity(
  db: Db,
  viewer: AuthUser,
  owner: { id: string; schoolId: string | null },
): Promise<boolean> {
  if (owner.schoolId && viewer.schoolId)
    return owner.schoolId === viewer.schoolId;
  if (owner.schoolId && viewer.role === 'parent')
    return parentHasChild(db, viewer.sub, owner.schoolId);
  if (!owner.schoolId && viewer.schoolId)
    return parentHasChild(db, owner.id, viewer.schoolId);
  return false;
}

/** Dossier du personnel : même école, droit de consultation, campus de l'accès ; un contrat demande le droit de voir les salaires. */
async function canReadStaffFile(
  db: Db,
  user: AuthUser,
  f: FileRow,
): Promise<boolean> {
  // Justificatif d'un salaire versé : réservé à ceux qui lisent la paie.
  if (f.refType === 'salary-payment')
    return (
      !!user.schoolId &&
      user.schoolId === f.schoolId &&
      hasPermission(user, 'payroll.prepare')
    );
  // Pièce d'une candidature : réservée à ceux qui recrutent.
  if (f.refType === 'job-application')
    return (
      !!user.schoolId &&
      user.schoolId === f.schoolId &&
      hasPermission(user, 'recruitment.manage')
    );
  if (!user.schoolId || !f.refId) return false;
  const [shared] = await db
    .select({ id: staffDocuments.id })
    .from(staffDocuments)
    .innerJoin(staff, eq(staff.id, staffDocuments.staffId))
    .where(
      and(
        eq(staffDocuments.id, f.refId),
        eq(staffDocuments.schoolId, user.schoolId),
        eq(staffDocuments.visibleToStaff, true),
        eq(staff.userId, user.sub),
      ),
    );
  // Son propre document, partagé par l'école.
  if (shared) return true;
  if (!hasPermission(user, 'staff.read')) return false;
  const [doc] = await db
    .select({ category: staffDocuments.category, campusId: staff.campusId })
    .from(staffDocuments)
    .innerJoin(staff, eq(staff.id, staffDocuments.staffId))
    .where(
      and(
        eq(staffDocuments.id, f.refId),
        eq(staffDocuments.schoolId, user.schoolId),
      ),
    );
  if (!doc) return false;
  if (doc.category === SALARY_DOCUMENT && !hasPermission(user, 'salary.read'))
    return false;
  const campusId = user.access?.campusId;
  return !campusId || doc.campusId === campusId;
}

/** Photo d'un membre du personnel : lui-même, et ceux qui consultent son dossier (même école, même campus si l'accès y est limité). */
async function canReadStaffPhoto(
  db: Db,
  user: AuthUser,
  staffId: string | null,
): Promise<boolean> {
  if (!user.schoolId || !staffId) return false;
  const [member] = await db
    .select({ userId: staff.userId, campusId: staff.campusId })
    .from(staff)
    .where(and(eq(staff.id, staffId), eq(staff.schoolId, user.schoolId)));
  if (!member) return false;
  if (member.userId === user.sub) return true;
  const campusId = user.access?.campusId;
  return (
    hasPermission(user, 'staff.read') &&
    (!campusId || member.campusId === campusId)
  );
}

/**
 * Qui peut lire un fichier, d'après l'objet auquel il est rattaché. Le propriétaire lit toujours le sien ; tout le reste
 * dépend de l'usage et se vérifie en base à chaque lecture (un fichier qui n'est rattaché à rien n'est lisible que de son propriétaire).
 */
export async function canRead(
  db: Db,
  user: AuthUser,
  f: FileRow,
): Promise<boolean> {
  // Document du personnel : les droits de l'instant décident, même pour la personne qui l'a déposé.
  if (f.kind === 'staff' && f.status === 'attached')
    return canReadStaffFile(db, user, f);
  if (f.kind === 'staff-photo' && f.status === 'attached')
    return canReadStaffPhoto(db, user, f.refId);
  // Identité de l'école : logo et bannière pour ses membres, signature pour la direction seule.
  if (f.kind === 'branding' && f.status === 'attached')
    return (
      !!user.schoolId &&
      user.schoolId === f.schoolId &&
      (f.refType !== 'branding-signature' || !!user.access?.full)
    );
  if (f.ownerId === user.sub) return true;
  if (f.status !== 'attached' || !f.refId) return false;
  switch (f.kind) {
    case 'proof': {
      // Photo de preuve : l'enseignant de la classe ; le parent de l'élève seulement si l'école l'a autorisé. Pas la direction.
      const [taskId, studentId] = f.refId.split(':');
      const [task] = taskId
        ? await db.select().from(tasks).where(eq(tasks.id, taskId))
        : [];
      if (!task || !studentId || (!user.schoolId && user.role !== 'parent'))
        return false;
      if (user.role === 'enseignant')
        return (
          !!user.schoolId &&
          user.schoolId === task.schoolId &&
          teachesClass(db, user.sub, task.schoolId, task.classId)
        );
      if (user.role === 'parent') {
        if (
          !(await getSetting(db, task.schoolId, 'photos')).proofVisibleToParents
        )
          return false;
        const rows = await db
          .select({ id: studentParents.id })
          .from(studentParents)
          .where(
            and(
              eq(studentParents.studentId, studentId),
              eq(studentParents.parentUserId, user.sub),
            ),
          )
          .limit(1);
        return rows.length > 0;
      }
      return false;
    }
    case 'avatar': {
      const [owner] = await db
        .select({
          id: users.id,
          schoolId: users.schoolId,
          visibility: users.photoVisibility,
        })
        .from(users)
        .where(eq(users.id, f.ownerId));
      if (!owner || owner.visibility === 'private') return false;
      if (!(await sameCommunity(db, user, owner))) return false;
      return owner.visibility === 'school' || user.role === 'enseignant';
    }
    case 'attachment': {
      const [a] = await db
        .select()
        .from(announcements)
        .where(eq(announcements.id, f.refId));
      if (!a) return false;
      if (user.role === 'etablissement')
        return (
          user.schoolId === a.schoolId && hasPermission(user, 'communication')
        );
      return (await readerSchools(db, user)).some((school) =>
        isRecipient(a, user, school),
      );
    }
    case 'report': {
      if (user.role === 'admin') return true;
      const [r] = await db
        .select()
        .from(visitReports)
        .where(eq(visitReports.id, Number(f.refId)));
      return (
        !!r &&
        user.role === 'etablissement' &&
        !!user.access?.full &&
        r.visibleToSchool &&
        user.schoolId === r.schoolId
      );
    }
    case 'message': {
      // Image de message : lisible de ceux qui peuvent lire la conversation à laquelle elle est jointe.
      if (
        user.role === 'etablissement' &&
        !hasPermission(user, 'communication')
      )
        return false;
      const conv = await conversationById(db, f.refId);
      return !!conv && (await accessOf(db, user, conv)).read;
    }
    default:
      return false;
  }
}
