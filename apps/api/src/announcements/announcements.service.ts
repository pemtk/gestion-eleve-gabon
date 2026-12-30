import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import type { AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import {
  announcements,
  assignments,
  classes,
  files,
  organizations,
  teachers,
  users,
} from '../db/schema.js';
import { toStored } from '../files/files.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { whenLabel } from '../notifications/when-label.js';
import {
  isRecipient,
  readerSchools,
  targetsClass,
  type Announcement,
} from './audience.js';
import { ClassRecipientsService } from './class-recipients.service.js';

/** Annonces relues par école avant de garder celles qui visent le lecteur. */
const SCAN = 200;
const SHOWN = 30;

/** Annonces de l'école et des enseignants : lecture par leurs destinataires et envoi des notifications. */
@Injectable()
export class AnnouncementsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly notifications: NotificationsService,
    private readonly recipients: ClassRecipientsService,
  ) {}

  /** Annonces qui s'adressent au lecteur (et celles qu'il a écrites), les plus récentes d'abord. */
  async forReader(user: AuthUser) {
    const schools = await readerSchools(this.db, user);
    const lists = await Promise.all(
      schools.map(async (school) => {
        const rows = await this.db
          .select({
            a: announcements,
            f: files,
            author: users.name,
            school: organizations.name,
          })
          .from(announcements)
          .innerJoin(
            organizations,
            eq(organizations.id, announcements.schoolId),
          )
          .leftJoin(users, eq(users.id, announcements.authorId))
          .leftJoin(files, eq(files.id, announcements.attachmentFileId))
          .where(eq(announcements.schoolId, school.schoolId))
          .orderBy(desc(announcements.at))
          .limit(SCAN);
        return rows.filter(({ a }) => isRecipient(a, user, school));
      }),
    );
    return lists
      .flat()
      .sort((x, y) => y.a.at.getTime() - x.a.at.getTime())
      .slice(0, SHOWN)
      .map(({ a, f, author, school }) => ({
        id: a.id,
        title: a.title,
        message: a.message,
        from: author ?? school,
        target: a.target,
        when: whenLabel(a.at),
        mine: a.authorId === user.sub,
        attachment: f ? toStored(f) : null,
      }));
  }

  /** Prévient chaque destinataire ; renvoie combien ont un compte actif et combien restent à prévenir autrement. */
  async deliver(a: Announcement, from: string) {
    const targeted = (
      await this.db
        .select()
        .from(classes)
        .where(eq(classes.schoolId, a.schoolId))
    ).filter((c) => targetsClass(a, c));
    const people = await this.recipients.of(
      a.schoolId,
      a.audience === 'teachers' ? [] : targeted.map((c) => c.id),
    );
    const staff = await this.staff(
      a,
      targeted.map((c) => c.id),
    );
    const withStudents = a.audience !== 'parents';
    await this.notifications.notify(
      [
        ...people.rows.flatMap((r) => [
          ...(withStudents ? [r.userId] : []),
          ...r.parentIds,
        ]),
        ...staff.map((t) => t.userId),
      ],
      {
        kind: 'announcement',
        params: { from, title: a.title || excerpt(a.message) },
        target: '/annonces',
        dedupe: `annonce:${a.id}`,
      },
    );
    const count = (n: { students: number; parents: number }) =>
      withStudents ? n : { ...n, students: 0 };
    return {
      recipients: {
        ...count(people.reached),
        teachers: staff.filter((t) => t.active).length,
      },
      unreached: count(people.unreached),
    };
  }

  /** Enseignants visés par une annonce de l'école : tous, ou ceux des classes ciblées. */
  private async staff(a: Announcement, classIds: string[]) {
    if (a.authorId || a.audience === 'parents') return [];
    const all = await this.db
      .select({
        id: teachers.id,
        userId: teachers.userId,
        active: users.activated,
      })
      .from(teachers)
      .innerJoin(users, eq(users.id, teachers.userId))
      .where(
        and(eq(teachers.schoolId, a.schoolId), isNotNull(teachers.userId)),
      );
    if (['school', 'teachers'].includes(a.audience)) return all;
    if (!classIds.length) return [];
    const teaching = new Set(
      (
        await this.db
          .select({ id: assignments.teacherId })
          .from(assignments)
          .where(inArray(assignments.classId, classIds))
      ).map((r) => r.id),
    );
    return all.filter((t) => teaching.has(t.id));
  }
}

const excerpt = (text: string, max = 90) =>
  text.length <= max ? text : `${text.slice(0, max).trimEnd()}…`;
