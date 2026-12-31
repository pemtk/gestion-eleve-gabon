import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq } from 'drizzle-orm';
import {
  HIRED,
  isOpenApplication,
  todayIso,
  type ApplicationDetail,
  type ApplicationRow,
  type ApplicationStatus,
  type Interview,
  type JobOpening,
  type RecruitmentBoard,
  type StaffCategory,
} from '@sge/shared';
import { DB, type Db } from '../db/db.module.js';
import {
  campuses,
  departments,
  files,
  jobApplicationDocuments,
  jobApplications,
  jobInterviews,
  jobOpenings,
  users,
} from '../db/schema.js';

type Rated = Pick<typeof jobInterviews.$inferSelect, 'rating'>;

/** Moyenne des entretiens évalués, au dixième. */
function averageRating(interviews: Rated[]): number | null {
  const ratings = interviews.flatMap(({ rating }) => rating ?? []);
  if (!ratings.length) return null;
  const sum = ratings.reduce((total, rating) => total + rating, 0);
  return Math.round((sum / ratings.length) * 10) / 10;
}

/** Lecture du recrutement d'une école : postes, liste des candidatures et fiche d'une candidature. */
@Injectable()
export class RecruitmentQueryService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async board(schoolId: string): Promise<RecruitmentBoard> {
    const [openings, applications, interviews] = await Promise.all([
      this.db
        .select({
          opening: jobOpenings,
          campus: campuses.name,
          department: departments.name,
        })
        .from(jobOpenings)
        .leftJoin(campuses, eq(campuses.id, jobOpenings.campusId))
        .leftJoin(departments, eq(departments.id, jobOpenings.departmentId))
        .where(eq(jobOpenings.schoolId, schoolId))
        .orderBy(desc(jobOpenings.createdAt)),
      this.db
        .select()
        .from(jobApplications)
        .where(eq(jobApplications.schoolId, schoolId))
        .orderBy(
          desc(jobApplications.receivedOn),
          desc(jobApplications.createdAt),
        ),
      this.db
        .select()
        .from(jobInterviews)
        .where(eq(jobInterviews.schoolId, schoolId))
        .orderBy(asc(jobInterviews.date), asc(jobInterviews.time)),
    ]);
    const titles = new Map(
      openings.map(({ opening }) => [opening.id, opening.title]),
    );
    const today = todayIso();
    const count = (
      openingId: string,
      keep: (s: ApplicationStatus) => boolean,
    ) =>
      applications.filter(
        (row) =>
          row.openingId === openingId && keep(row.status as ApplicationStatus),
      ).length;
    return {
      openings: openings.map(({ opening, campus, department }): JobOpening => ({
        id: opening.id,
        title: opening.title,
        category: opening.category as StaffCategory,
        campusId: opening.campusId,
        departmentId: opening.departmentId,
        positions: opening.positions,
        closesOn: opening.closesOn,
        description: opening.description,
        closedAt: opening.closedAt?.toISOString() ?? null,
        campus,
        department,
        open: count(opening.id, isOpenApplication),
        hired: count(opening.id, (status) => status === HIRED),
      })),
      applications: applications.map((row): ApplicationRow => {
        const mine = interviews.filter((i) => i.applicationId === row.id);
        const next = isOpenApplication(row.status as ApplicationStatus)
          ? mine.find((i) => i.rating === null && i.date >= today)
          : undefined;
        return {
          id: row.id,
          openingId: row.openingId,
          opening: titles.get(row.openingId ?? '') ?? null,
          firstName: row.firstName,
          lastName: row.lastName,
          status: row.status as ApplicationStatus,
          receivedOn: row.receivedOn,
          rating: averageRating(mine),
          nextInterview: next ? { date: next.date, time: next.time } : null,
        };
      }),
    };
  }

  async detail(schoolId: string, id: string): Promise<ApplicationDetail> {
    const [[row], interviews, documents] = await Promise.all([
      this.db
        .select({
          application: jobApplications,
          opening: jobOpenings,
          decidedBy: users.name,
        })
        .from(jobApplications)
        .leftJoin(jobOpenings, eq(jobOpenings.id, jobApplications.openingId))
        .leftJoin(users, eq(users.id, jobApplications.decidedBy))
        .where(
          and(
            eq(jobApplications.id, id),
            eq(jobApplications.schoolId, schoolId),
          ),
        ),
      this.db
        .select()
        .from(jobInterviews)
        .where(
          and(
            eq(jobInterviews.applicationId, id),
            eq(jobInterviews.schoolId, schoolId),
          ),
        )
        .orderBy(asc(jobInterviews.date), asc(jobInterviews.time)),
      this.db
        .select({
          id: jobApplicationDocuments.id,
          category: jobApplicationDocuments.category,
          label: jobApplicationDocuments.label,
          fileId: jobApplicationDocuments.fileId,
          size: files.size,
        })
        .from(jobApplicationDocuments)
        .innerJoin(files, eq(files.id, jobApplicationDocuments.fileId))
        .where(
          and(
            eq(jobApplicationDocuments.applicationId, id),
            eq(jobApplicationDocuments.schoolId, schoolId),
          ),
        )
        .orderBy(asc(jobApplicationDocuments.createdAt)),
    ]);
    if (!row) throw new NotFoundException('Candidature introuvable.');
    const { application, opening } = row;
    return {
      id: application.id,
      openingId: application.openingId,
      opening: opening?.title ?? null,
      firstName: application.firstName,
      lastName: application.lastName,
      status: application.status as ApplicationStatus,
      receivedOn: application.receivedOn,
      rating: averageRating(interviews),
      phone: application.phone,
      email: application.email,
      source: application.source,
      note: application.note,
      category: (opening?.category as StaffCategory | undefined) ?? null,
      campusId: opening?.campusId ?? null,
      departmentId: opening?.departmentId ?? null,
      decisionNote: application.decisionNote,
      decidedBy: row.decidedBy,
      decidedAt: application.decidedAt?.toISOString() ?? null,
      staffId: application.staffId,
      interviews: interviews.map(
        ({
          id,
          date,
          time,
          place,
          interviewers,
          rating,
          summary,
        }): Interview => ({
          id,
          date,
          time,
          place,
          interviewers,
          rating,
          summary,
        }),
      ),
      documents,
    };
  }
}
