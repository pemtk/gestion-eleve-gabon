import {
  foreignKey,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { organizations } from './platform.js';
import { classes, teachers } from './school.js';

/**
 * Créneau d'emploi du temps d'une classe. Récurrent (`dayOfWeek` 1–7, revient chaque semaine)
 * ou exceptionnel (`date`, n'existe que ce jour-là) — exactement l'un des deux.
 * L'enseignant est facultatif : l'administration peut poser la grille avant d'affecter.
 */
export const timetableEntries = pgTable(
  'timetable_entries',
  {
    id: text('id').primaryKey(),
    schoolId: text('school_id')
      .notNull()
      .references(() => organizations.id),
    classId: text('class_id').notNull(),
    subject: text('subject').notNull(),
    teacherId: text('teacher_id'),
    /** 1 = lundi … 7 = dimanche ; null si le créneau est daté (exception). */
    dayOfWeek: integer('day_of_week'),
    /** Date ISO (AAAA-MM-JJ) d'un créneau exceptionnel ; null si récurrent. */
    date: text('date'),
    startTime: text('start_time').notNull(),
    endTime: text('end_time').notNull(),
    room: text('room'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index('timetable_entries_school_idx').on(t.schoolId),
    index('timetable_entries_class_idx').on(t.classId),
    index('timetable_entries_teacher_idx').on(t.teacherId),
    foreignKey({
      columns: [t.classId, t.schoolId],
      foreignColumns: [classes.id, classes.schoolId],
      name: 'timetable_entries_class_same_school_fk',
    }),
    foreignKey({
      columns: [t.teacherId, t.schoolId],
      foreignColumns: [teachers.id, teachers.schoolId],
      name: 'timetable_entries_teacher_same_school_fk',
    }),
  ],
);

/** Annulation d'une occurrence d'un créneau récurrent pour une date (ferié, absence annoncée…). */
export const timetableCancellations = pgTable(
  'timetable_cancellations',
  {
    id: serial('id').primaryKey(),
    entryId: text('entry_id')
      .notNull()
      .references(() => timetableEntries.id, { onDelete: 'cascade' }),
    /** Date ISO (AAAA-MM-JJ) de l'occurrence annulée. */
    date: text('date').notNull(),
  },
  (t) => [
    uniqueIndex('timetable_cancellations_entry_date_uq').on(t.entryId, t.date),
  ],
);
