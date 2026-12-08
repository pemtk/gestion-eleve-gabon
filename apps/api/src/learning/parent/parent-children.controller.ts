import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { and, desc, eq, gte, inArray, isNull } from 'drizzle-orm';
import { linkChildSchema } from '@sge/shared';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import {
  attendanceRecords,
  classes,
  linkRequests,
  rewards,
  studentParents,
  students,
  taskCompletions,
  tasks,
  workSessions,
} from '../../db/schema.js';
import { GamificationService } from '../gamification.service.js';
import { dateLabel, recentGrades, subjectResults } from '../results.js';
import { ParentChildrenService } from './parent-children.service.js';

const DAY_LABELS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

const hoursLabel = (minutes: number) =>
  `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;

/** Enfants du parent : liste, fiche détaillée et rattachement par code d'invitation (§5.2). */
@Roles('parent')
@Controller('me/parent')
export class ParentChildrenController {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly family: ParentChildrenService,
    private readonly gamification: GamificationService,
  ) {}

  /** Accueil : une phrase d'état par enfant (« Tout va bien… » ou l'absence non justifiée). */
  @Get('children')
  async children(@CurrentUser() user: AuthUser) {
    const rows = await this.family.kids(user.sub);
    const ids = rows.map((r) => r.s.id);
    const unjustified = ids.length
      ? await this.db
          .select()
          .from(attendanceRecords)
          .where(
            and(
              eq(attendanceRecords.status, 'A'),
              isNull(attendanceRecords.justification),
              inArray(attendanceRecords.studentId, ids),
            ),
          )
          .orderBy(desc(attendanceRecords.date))
      : [];
    return Promise.all(
      rows.map(async ({ s, className, school }) => {
        const absence = unjustified.find((a) => a.studentId === s.id);
        let status = 'Aucune activité enregistrée pour l’instant.';
        if (absence)
          status = `Absent le ${dateLabel(absence.date).replace(/\.$/, '')}. Justifiez ou écrivez à l’école.`;
        else {
          const l = await this.gamification.stats(s.id);
          status = `Tout va bien. ${l.doneToday} tâche${l.doneToday > 1 ? 's' : ''} faite${l.doneToday > 1 ? 's' : ''} aujourd’hui.`;
        }
        return {
          id: s.id,
          name: s.firstName,
          initials: `${s.firstName[0]}${s.lastName[0]}`.toUpperCase(),
          className,
          school,
          alert: !!absence,
          status,
          icon: absence ? 'user-x' : 'circle-check',
        };
      }),
    );
  }

  @Get('children/:id')
  async child(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const { s, className, school } = await this.family.kid(user.sub, id);
    const l = await this.gamification.stats(s.id);
    const classTasks = await this.db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.schoolId, s.schoolId), eq(tasks.classId, s.classId)));
    const doneIds = new Set(
      (
        await this.db
          .select({ id: taskCompletions.taskId })
          .from(taskCompletions)
          .where(
            and(
              eq(taskCompletions.studentId, s.id),
              eq(taskCompletions.status, 'done'),
            ),
          )
      ).map((c) => c.id),
    );
    const todo = classTasks.filter((t) => !doneIds.has(t.id)).length;

    // Temps de travail des 7 derniers jours, jour par jour (séances enregistrées à la fin de chaque tâche).
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - 6);
    const sessions = s.userId
      ? await this.db
          .select()
          .from(workSessions)
          .where(
            and(eq(workSessions.userId, s.userId), gte(workSessions.at, since)),
          )
      : [];
    const week = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(since);
      d.setDate(since.getDate() + i);
      const minutes = Math.round(
        sessions
          .filter((w) => w.at.toDateString() === d.toDateString())
          .reduce((n, w) => n + w.seconds, 0) / 60,
      );
      return { day: DAY_LABELS[d.getDay()]!, minutes };
    });

    const mine = (
      await this.db.select().from(rewards).where(eq(rewards.ownerId, user.sub))
    )
      .filter((r) => r.threshold > l.points)
      .sort((a, b) => a.threshold - b.threshold)[0];
    const grades = recentGrades(
      await subjectResults(this.db, s.schoolId, s.id, 'T1'),
    );
    return {
      kid: {
        id: s.id,
        name: s.firstName,
        initials: `${s.firstName[0]}${s.lastName[0]}`.toUpperCase(),
        className,
        school,
      },
      stats: [
        {
          icon: 'list-checks',
          value: `${l.doneToday}`,
          label: 'tâches faites aujourd’hui',
        },
        { icon: 'clipboard-list', value: `${todo}`, label: 'tâches à faire' },
        { icon: 'flame', value: `${l.streak} j`, label: 'de série' },
        { icon: 'award', value: `${l.points}`, label: 'points' },
      ],
      week,
      weekTotalLabel: hoursLabel(week.reduce((n, w) => n + w.minutes, 0)),
      reward: mine
        ? {
            label: mine.label,
            threshold: mine.threshold,
            points: l.points,
            left: mine.threshold - l.points,
          }
        : null,
      lastGrades: grades.map((g) => ({ subject: g.subject, value: g.value })),
    };
  }

  /**
   * §5.1 — rattachement par code à 6 chiffres ou QR code. Un code valide rattache tout de suite ;
   * un code déjà utilisé deux fois attend la validation de l'école (jamais de rattachement automatique).
   */
  @Post('children/link')
  async link(
    @CurrentUser() user: AuthUser,
    @Body({ schema: linkChildSchema }) body: z.infer<typeof linkChildSchema>,
  ) {
    if (!body.code)
      throw new BadRequestException('Saisissez le code à 6 chiffres.');
    const [row] = await this.db
      .select({ s: students, className: classes.name })
      .from(students)
      .innerJoin(classes, eq(classes.id, students.classId))
      .where(eq(students.code, body.code));
    if (!row)
      throw new NotFoundException({
        code: 'link_code_invalid',
        message:
          'Ce code ne correspond à aucun élève. Vérifiez la fiche remise par l’école.',
      });
    const child = `${row.s.firstName} ${row.s.lastName}`;
    const existing = await this.db
      .select()
      .from(studentParents)
      .where(eq(studentParents.studentId, row.s.id));
    if (existing.some((p) => p.parentUserId === user.sub))
      throw new ConflictException({
        code: 'already_linked',
        message: 'Cet enfant est déjà rattaché à votre compte.',
        child: { name: child, className: row.className },
      });
    if (existing.length >= 2) {
      await this.db.insert(linkRequests).values({
        id: randomUUID(),
        schoolId: row.s.schoolId,
        parent: user.name,
        relation: body.relation,
        child,
        studentId: row.s.id,
        parentUserId: user.sub,
        meta: 'Code déjà utilisé deux fois · à l’instant',
      });
      return {
        status: 'pending' as const,
        child: { name: child, className: row.className },
        note: 'Code déjà utilisé deux fois : l’école confirme le lien sous 48 h. Vous serez prévenu par SMS.',
      };
    }
    await this.db.insert(studentParents).values({
      studentId: row.s.id,
      name: user.name,
      relation: body.relation,
      parentUserId: user.sub,
    });
    return {
      status: 'active' as const,
      child: { name: child, className: row.className },
      note: 'Le rattachement est actif.',
    };
  }
}
