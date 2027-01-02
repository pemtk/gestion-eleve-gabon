import type { AttendanceStatus, Student, Teacher, Sex, StudentContact } from '@sge/shared';

export type StudentRow = Student & {
  /** Renseignements facultatifs : chaîne vide quand ils ne sont pas saisis. */
  number: string;
  sex: '' | Sex;
  birthDate: string;
  birthPlace: string;
  address: string;
  contacts: StudentContact[];
  className: string;
  codeLabel: string;
  codeValidUntil: string;
  initials: string;
  /** Jour et motif du départ ; null tant que l'élève est inscrit. */
  leftOn: string | null;
  leftReason: string | null;
};
export type TeacherRow = Teacher;
export type LinkRequestRow = {
  id: string;
  parent: string;
  relation: string;
  child: string;
  meta: string;
  decision: null | 'ok' | 'no';
};
export type ClassRow = {
  id: string;
  name: string;
  level: string;
  capacity: number;
  students: number;
  completion: number | null;
};
export type AbsenceRow = {
  id: string;
  studentId: string;
  student: string;
  className: string;
  date: string;
  dateLabel: string;
  /** Cours manqué (« 08:00 – 10:00 » ou la matière) ; vide = journée. */
  lesson: string;
  status: AttendanceStatus;
  justification: string | null;
  /** Motif indiqué par un parent, à accepter ou non. */
  parentReason: string | null;
  parentNote: string;
};
export type SubscriptionInfo = {
  plan: import('@sge/shared').Plan;
  suspended: boolean;
  /** « Actif », « Essai · 12 j », « Essai terminé », « À renouveler » ou « Suspendu ». */
  status: string;
  onTrial: boolean;
  requestedPlan: import('@sge/shared').Plan | null;
  features: { sms: boolean; stats: boolean; network: boolean; diocese: boolean };
  included: string[];
  missing: { label: string; needs: string }[];
  price: number;
  dueDate: string | null;
  /** Diocèse ou réseau de rattachement. */
  network: string | null;
  plans: {
    plan: import('@sge/shared').Plan;
    price: number;
    current: boolean;
    requested: boolean;
    upgrade: boolean;
  }[];
};
