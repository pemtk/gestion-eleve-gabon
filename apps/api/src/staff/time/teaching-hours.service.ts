import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  between,
  eq,
  inArray,
  isNotNull,
  isNull,
  or,
} from 'drizzle-orm';
import {
  holidayOn,
  monthBounds,
  occurrencesOf,
  payableTeacher,
  sessionMinutes,
  teachingTotals,
  todayIso,
  type SessionStatus,
  type TeachingHours,
  type TeachingSession,
  type TeachingSessionInput,
} from '@sge/shared';
import type { AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { getSetting } from '../../db/settings.js';
import {
  classes,
  teachers,
  teachingSessions,
  timetableCancellations,
  timetableEntries,
} from '../../db/schema.js';

type SessionRecord = typeof teachingSessions.$inferSelect;
const keyOf = (session: { entryId: string; date: string }) =>
  `${session.entryId}|${session.date}`;

/**
 * Heures de cours d'un mois : les cours prévus viennent de l'emploi du temps, ce qui s'est passé est enregistré à part.
 * Un cours validé ne bouge plus tant que la validation n'est pas rouverte.
 */
@Injectable()
export class TeachingHoursService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async month(schoolId: string, month: string): Promise<TeachingHours> {
    const [sessions, people] = await Promise.all([
      this.sessions(schoolId, month),
      this.db
        .select({ id: teachers.id, name: teachers.name })
        .from(teachers)
        .where(eq(teachers.schoolId, schoolId))
        .orderBy(asc(teachers.name)),
    ]);
    return {
      sessions,
      rows: teachingTotals(sessions, todayIso()),
      teachers: people,
    };
  }

  /** Enregistre ce qui s'est passé pour un cours prévu, ou l'efface (statut null). */
  async record(
    user: AuthUser,
    schoolId: string,
    input: TeachingSessionInput,
  ): Promise<void> {
    const planned = (
      await this.sessions(schoolId, input.date.slice(0, 7))
    ).find((session) => keyOf(session) === keyOf(input));
    if (!planned) throw new NotFoundException('Cours introuvable.');
    if (input.status && input.status !== 'Annulé' && input.status !== 'Reporté')
      this.assertPast(input.date);
    if (input.substituteId === planned.teacherId)
      throw new BadRequestException(
        'Le remplaçant est l’enseignant prévu : choisissez une autre personne.',
      );
    if (input.heldOn === input.date)
      throw new BadRequestException(
        'La date de report est celle du cours prévu.',
      );
    if (input.substituteId)
      await this.assertTeacher(schoolId, input.substituteId);
    if (!input.status) {
      const open = and(this.is(schoolId, input), this.open());
      const removed = await this.db
        .delete(teachingSessions)
        .where(open)
        .returning({ id: teachingSessions.id });
      if (!removed.length && planned.status) this.locked();
      return;
    }
    await this.save(user, schoolId, [{ ...planned, ...input }], true);
  }

  /** Marque « dispensés » tous les cours passés d'un enseignant qui n'ont pas encore de suivi. */
  async recordAll(
    user: AuthUser,
    schoolId: string,
    teacherId: string,
    month: string,
  ): Promise<{ count: number }> {
    await this.assertTeacher(schoolId, teacherId);
    const today = todayIso();
    const missing = (await this.sessions(schoolId, month)).filter(
      (session) =>
        session.teacherId === teacherId &&
        !session.status &&
        session.date <= today,
    );
    await this.save(
      user,
      schoolId,
      missing.map((session) => ({ ...session, status: 'Dispensé' })),
      false,
    );
    return { count: missing.length };
  }

  /** Valide les heures dues à un enseignant sur un mois (cours donnés, reportés tenus et remplacements assurés). */
  async validate(
    user: AuthUser,
    schoolId: string,
    teacherId: string,
    month: string,
  ): Promise<{ count: number }> {
    await this.assertTeacher(schoolId, teacherId);
    const today = todayIso();
    return this.db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(teachingSessions)
        .where(and(this.due(schoolId, teacherId, month), this.open()))
        .for('update');
      const ids = rows
        .filter(
          (row) =>
            payableTeacher(
              { ...row, status: row.status as SessionStatus },
              today,
            ) === teacherId,
        )
        .map((row) => row.id);
      if (!ids.length)
        throw new ConflictException('Aucune heure à valider pour ce mois.');
      await tx
        .update(teachingSessions)
        .set({ validatedAt: new Date(), validatedBy: user.sub })
        .where(inArray(teachingSessions.id, ids));
      return { count: ids.length };
    });
  }

  /** Annule la validation d'un mois pour corriger un cours ; le motif est gardé au journal d'audit. */
  async reopen(
    schoolId: string,
    teacherId: string,
    month: string,
  ): Promise<void> {
    await this.assertTeacher(schoolId, teacherId);
    // Seules les heures dues à cette personne : celles d'un remplaçant ont leur propre validation.
    const rows = await this.db
      .update(teachingSessions)
      .set({ validatedAt: null, validatedBy: null })
      .where(
        and(
          this.inMonth(schoolId, month),
          isNotNull(teachingSessions.validatedAt),
          or(
            and(
              eq(teachingSessions.teacherId, teacherId),
              isNull(teachingSessions.substituteId),
            ),
            eq(teachingSessions.substituteId, teacherId),
          ),
        ),
      )
      .returning({ id: teachingSessions.id });
    if (!rows.length) throw new ConflictException('Aucune heure validée.');
  }

  private async sessions(
    schoolId: string,
    month: string,
  ): Promise<TeachingSession[]> {
    const { from, to } = monthBounds(month);
    const [entries, cancelled, recorded, people, holidays] = await Promise.all([
      this.db
        .select({ entry: timetableEntries, className: classes.name })
        .from(timetableEntries)
        .innerJoin(classes, eq(classes.id, timetableEntries.classId))
        .where(eq(timetableEntries.schoolId, schoolId)),
      this.db
        .select({
          entryId: timetableCancellations.entryId,
          date: timetableCancellations.date,
        })
        .from(timetableCancellations)
        .innerJoin(
          timetableEntries,
          eq(timetableEntries.id, timetableCancellations.entryId),
        )
        .where(eq(timetableEntries.schoolId, schoolId)),
      this.db
        .select()
        .from(teachingSessions)
        .where(this.inMonth(schoolId, month)),
      this.db
        .select({ id: teachers.id, name: teachers.name })
        .from(teachers)
        .where(eq(teachers.schoolId, schoolId)),
      getSetting(this.db, schoolId, 'holidays'),
    ]);
    const names = new Map(people.map((person) => [person.id, person.name]));
    const nameOf = (id: string) => names.get(id) ?? '';
    const known = new Set([...cancelled, ...recorded].map(keyOf));
    const planned = entries.flatMap(({ entry, className }) => {
      const { teacherId } = entry;
      if (!teacherId) return [];
      return (
        occurrencesOf(entry, from, to)
          // Un cours de chaque semaine n'est pas attendu un jour férié ; un cours placé à cette date, si.
          .filter((date) => entry.date || !holidayOn(date, holidays))
          .map((date) => ({ entryId: entry.id, date }))
          .filter((occurrence) => !known.has(keyOf(occurrence)))
          .map((occurrence) => ({
            ...occurrence,
            startTime: entry.startTime,
            endTime: entry.endTime,
            className,
            subject: entry.subject,
            teacherId,
            status: null,
            substituteId: null,
            heldOn: null,
            validatedAt: null,
          }))
      );
    });
    return [...recorded, ...planned]
      .map((session) => ({
        entryId: session.entryId,
        date: session.date,
        startTime: session.startTime,
        endTime: session.endTime,
        minutes: sessionMinutes(session),
        className: session.className,
        subject: session.subject,
        teacherId: session.teacherId,
        teacherName: nameOf(session.teacherId),
        status: session.status as SessionStatus | null,
        substituteId: session.substituteId,
        substituteName: session.substituteId
          ? nameOf(session.substituteId)
          : null,
        heldOn: session.heldOn,
        validated: !!session.validatedAt,
      }))
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.startTime.localeCompare(b.startTime) ||
          a.className.localeCompare(b.className),
      );
  }

  /** Écrit des suivis. Un cours validé entre-temps n'est jamais modifié. */
  private async save(
    user: AuthUser,
    schoolId: string,
    sessions: TeachingSession[],
    overwrite: boolean,
  ): Promise<void> {
    if (!sessions.length) return;
    const values = sessions.map((session) => ({
      schoolId,
      entryId: session.entryId,
      date: session.date,
      startTime: session.startTime,
      endTime: session.endTime,
      className: session.className,
      subject: session.subject,
      teacherId: session.teacherId,
      status: session.status!,
      substituteId: session.substituteId,
      heldOn: session.heldOn,
      recordedBy: user.sub,
    }));
    const insert = this.db.insert(teachingSessions).values(values);
    const target = [teachingSessions.entryId, teachingSessions.date];
    if (!overwrite) {
      await insert.onConflictDoNothing({ target });
      return;
    }
    const { status, substituteId, heldOn, recordedBy } = values[0]!;
    const written = await insert
      .onConflictDoUpdate({
        target,
        set: { status, substituteId, heldOn, recordedBy },
        setWhere: this.open(),
      })
      .returning({ id: teachingSessions.id });
    if (!written.length) this.locked();
  }

  private inMonth(schoolId: string, month: string) {
    const { from, to } = monthBounds(month);
    return and(
      eq(teachingSessions.schoolId, schoolId),
      between(teachingSessions.date, from, to),
    );
  }

  private due(schoolId: string, teacherId: string, month: string) {
    return and(
      this.inMonth(schoolId, month),
      or(
        eq(teachingSessions.teacherId, teacherId),
        eq(teachingSessions.substituteId, teacherId),
      ),
    );
  }

  private is(
    schoolId: string,
    session: Pick<SessionRecord, 'entryId' | 'date'>,
  ) {
    return and(
      eq(teachingSessions.schoolId, schoolId),
      eq(teachingSessions.entryId, session.entryId),
      eq(teachingSessions.date, session.date),
    );
  }

  private open() {
    return isNull(teachingSessions.validatedAt);
  }

  private locked(): never {
    throw new ConflictException(
      'Ces heures sont validées : rouvrez la validation avant de corriger ce cours.',
    );
  }

  private assertPast(date: string) {
    if (date > todayIso())
      throw new BadRequestException('Ce cours n’a pas encore eu lieu.');
  }

  private async assertTeacher(schoolId: string, id: string): Promise<void> {
    const [row] = await this.db
      .select({ id: teachers.id })
      .from(teachers)
      .where(and(eq(teachers.id, id), eq(teachers.schoolId, schoolId)));
    if (!row) throw new NotFoundException('Enseignant introuvable.');
  }
}
