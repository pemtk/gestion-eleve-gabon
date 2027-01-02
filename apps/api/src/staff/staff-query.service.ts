import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  ilike,
  isNotNull,
  isNull,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
  SALARY_DOCUMENT,
  STAFF_PAGE_SIZE,
  todayIso,
  type StaffCategory,
  type StaffDocumentCategory,
  type StaffListResult,
  type StaffMember,
  type StaffRow,
  type StaffStatus,
  type StaffSummary,
} from '@sge/shared';
import { DB, type Db } from '../db/db.module.js';
import {
  campuses,
  departments,
  files,
  staff,
  staffDocuments,
  staffEvents,
  teachers,
  users,
} from '../db/schema.js';
import { staffCsv } from './staff-csv.js';
import {
  inScope,
  StaffAccessService,
  type StaffScope,
} from './staff-access.service.js';
import { StaffContractsService } from './staff-contracts.service.js';

export interface StaffFilter {
  q?: string;
  category?: string;
  status?: string;
  campusId?: string;
  archived?: boolean;
}

/** Statut du jour : une personne active dont un congé approuvé couvre aujourd'hui est « En congé ». */
const currentStatus = () =>
  sql<string>`case when ${staff.status} = 'Actif' and exists (
    select 1 from staff_leaves l where l.staff_id = staff.id and l.status = 'Approuvé'
      and ${todayIso()}::date between l.start_date and l.end_date
  ) then 'En congé' else ${staff.status} end`;

const total = async (query: Promise<{ n: number }[]>) =>
  (await query)[0]?.n ?? 0;

/** Lecture des dossiers du personnel : liste filtrée, compteurs et fiche complète. Aucune de ces réponses ne contient de rémunération. */
@Injectable()
export class StaffQueryService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly access: StaffAccessService,
    private readonly contracts: StaffContractsService,
  ) {}

  private where(scope: StaffScope, filter: StaffFilter) {
    const words = (filter.q ?? '').trim().split(/\s+/).filter(Boolean);
    return and(
      inScope(scope),
      filter.archived ? isNotNull(staff.archivedAt) : isNull(staff.archivedAt),
      filter.category ? eq(staff.category, filter.category) : undefined,
      filter.status ? eq(currentStatus(), filter.status) : undefined,
      filter.campusId ? eq(staff.campusId, filter.campusId) : undefined,
      // Chaque mot doit se trouver dans le nom, le prénom ou le matricule (% et _ sont pris à la lettre).
      ...words.map((word) => {
        const pattern = `%${word.replace(/[\\%_]/g, '\\$&')}%`;
        return or(
          ilike(staff.lastName, pattern),
          ilike(staff.firstName, pattern),
          ilike(staff.number, pattern),
        );
      }),
    );
  }

  private select(scope: StaffScope, filter: StaffFilter) {
    return this.db
      .select({
        member: { ...getTableColumns(staff), status: currentStatus() },
        campus: campuses.name,
        department: departments.name,
      })
      .from(staff)
      .leftJoin(campuses, eq(campuses.id, staff.campusId))
      .leftJoin(departments, eq(departments.id, staff.departmentId))
      .where(this.where(scope, filter))
      .orderBy(asc(staff.lastName), asc(staff.firstName), asc(staff.number));
  }

  async list(
    scope: StaffScope,
    filter: StaffFilter,
    wantedPage: number,
  ): Promise<StaffListResult> {
    const found = await total(
      this.db
        .select({ n: count() })
        .from(staff)
        .where(this.where(scope, filter)),
    );
    const pages = Math.max(1, Math.ceil(found / STAFF_PAGE_SIZE));
    const page = Math.min(Math.max(1, wantedPage), pages);
    const rows = await this.select(scope, filter)
      .limit(STAFF_PAGE_SIZE)
      .offset((page - 1) * STAFF_PAGE_SIZE);
    return {
      total: found,
      page,
      pages,
      rows: rows.map(({ member, campus, department }): StaffRow => ({
        id: member.id,
        number: member.number,
        firstName: member.firstName,
        lastName: member.lastName,
        category: member.category as StaffCategory,
        jobTitle: member.jobTitle,
        status: member.status as StaffStatus,
        phone: member.phone,
        campus,
        department,
        photoFileId: member.photoFileId,
        archived: !!member.archivedAt,
      })),
    };
  }

  async summary(scope: StaffScope): Promise<StaffSummary> {
    const current = and(inScope(scope), isNull(staff.archivedAt));
    const n = { n: count() };
    const [active, teaching, unavailable, contractsToHandle, withoutFile] =
      await Promise.all([
        total(this.db.select(n).from(staff).where(current)),
        total(
          this.db
            .select(n)
            .from(staff)
            .where(and(current, eq(staff.category, 'Enseignant'))),
        ),
        total(
          this.db
            .select(n)
            .from(staff)
            .where(and(current, ne(currentStatus(), 'Actif'))),
        ),
        this.contracts.alertCount(scope),
        // Un accès de campus ne reprend pas les comptes enseignants de toute l'école.
        scope.campusId
          ? 0
          : total(
              this.db
                .select(n)
                .from(teachers)
                .leftJoin(staff, eq(staff.teacherId, teachers.id))
                .where(
                  and(eq(teachers.schoolId, scope.schoolId), isNull(staff.id)),
                ),
            ),
      ]);
    return {
      active,
      teachers: teaching,
      unavailable,
      contractsToHandle,
      teachersWithoutFile: withoutFile,
    };
  }

  async member(scope: StaffScope, id: string): Promise<StaffMember> {
    const row = await this.access.find(scope, id);
    const manager = alias(staff, 'manager');
    const [[names], events, documents] = await Promise.all([
      this.db
        .select({
          campus: campuses.name,
          department: departments.name,
          portalActive: users.activated,
          manager: sql<
            string | null
          >`${manager.firstName} || ' ' || ${manager.lastName}`,
        })
        .from(staff)
        .leftJoin(campuses, eq(campuses.id, staff.campusId))
        .leftJoin(departments, eq(departments.id, staff.departmentId))
        .leftJoin(manager, eq(manager.id, staff.managerId))
        .leftJoin(users, eq(users.id, staff.userId))
        .where(eq(staff.id, row.id)),
      this.db
        .select({ event: staffEvents, author: users.name })
        .from(staffEvents)
        .leftJoin(users, eq(users.id, staffEvents.authorId))
        .where(eq(staffEvents.staffId, row.id))
        .orderBy(desc(staffEvents.id)),
      this.db
        .select({ doc: staffDocuments, name: files.name, size: files.size })
        .from(staffDocuments)
        .innerJoin(files, eq(files.id, staffDocuments.fileId))
        .where(
          and(
            eq(staffDocuments.staffId, row.id),
            scope.salary
              ? undefined
              : ne(staffDocuments.category, SALARY_DOCUMENT),
          ),
        )
        .orderBy(desc(staffDocuments.createdAt)),
    ]);
    const { schoolId: _school, createdAt: _created, userId, ...fields } = row;
    return {
      ...fields,
      category: row.category as StaffCategory,
      status: row.status as StaffMember['status'],
      archivedAt: row.archivedAt?.toISOString() ?? null,
      campus: names?.campus ?? null,
      department: names?.department ?? null,
      manager: names?.manager ?? null,
      portal: !userId
        ? 'Fermé'
        : names?.portalActive
          ? 'Ouvert'
          : 'Invitation envoyée',
      events: events.map(({ event, author }) => ({
        id: event.id,
        at: event.at.toISOString(),
        label: event.label,
        from: event.from,
        to: event.to,
        reason: event.reason,
        author,
      })),
      documents: documents.map(({ doc, name, size }) => ({
        id: doc.id,
        category: doc.category as StaffDocumentCategory,
        label: doc.label,
        fileId: doc.fileId,
        fileName: name,
        size,
        createdAt: doc.createdAt.toISOString(),
        visibleToStaff: doc.visibleToStaff,
      })),
    };
  }

  /** Export CSV (séparateur « ; », lu directement par Excel en français), avec les mêmes filtres que la liste. */
  async exportCsv(scope: StaffScope, filter: StaffFilter): Promise<string> {
    const rows = await this.select(scope, filter);
    return staffCsv(rows);
  }
}
