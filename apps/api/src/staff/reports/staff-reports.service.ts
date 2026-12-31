import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, isNull } from 'drizzle-orm';
import {
  contractState,
  monthBounds,
  monthLabel,
  longDate,
  STAFF_REPORTS,
  todayIso,
  type ReportFilter,
  type StaffReport,
  type StaffReportKind,
  type StaffReportOptions,
} from '@sge/shared';
import { DB, type Db } from '../../db/db.module.js';
import {
  campuses,
  departments,
  organizations,
  staff,
  staffContracts,
} from '../../db/schema.js';
import { getSetting } from '../../db/settings.js';
import type { StaffScope } from '../staff-access.service.js';
import { PayReportsService } from './pay-reports.service.js';
import {
  columnsOf,
  fullName,
  inReport,
  totalsOf,
  type ReportContext,
  type ReportTable,
} from './report-context.js';
import { TimeReportsService } from './time-reports.service.js';

/** Rapports du personnel : choisit le calcul demandé et décrit la période et les filtres appliqués. */
@Injectable()
export class StaffReportsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly time: TimeReportsService,
    private readonly pay: PayReportsService,
  ) {}

  async options(scope: StaffScope): Promise<StaffReportOptions> {
    const [sites, services] = await Promise.all([
      this.db
        .select({ id: campuses.id, name: campuses.name })
        .from(campuses)
        .where(
          and(
            eq(campuses.schoolId, scope.schoolId),
            scope.campusId ? eq(campuses.id, scope.campusId) : undefined,
          ),
        )
        .orderBy(asc(campuses.name)),
      this.db
        .select({ id: departments.id, name: departments.name })
        .from(departments)
        .where(eq(departments.schoolId, scope.schoolId))
        .orderBy(asc(departments.name)),
    ]);
    return { campuses: sites, departments: services };
  }

  async report(
    scope: StaffScope,
    kind: StaffReportKind,
    filter: ReportFilter,
  ): Promise<StaffReport> {
    const context: ReportContext = {
      scope,
      filter,
      from: monthBounds(filter.from).from,
      to: monthBounds(filter.to).to,
    };
    const [table, options, [school]] = await Promise.all([
      this.table(kind, context),
      this.options(scope),
      this.db
        .select({ name: organizations.name })
        .from(organizations)
        .where(eq(organizations.id, scope.schoolId)),
    ]);
    const nameIn = (list: { id: string; name: string }[], id?: string) =>
      list.find((item) => item.id === id)?.name;
    const { label, dated } = STAFF_REPORTS[kind];
    const months =
      filter.from === filter.to
        ? monthLabel(filter.from)
        : `${monthLabel(filter.from)} à ${monthLabel(filter.to)}`;
    return {
      kind,
      title: label,
      school: school?.name ?? '',
      scope: [
        dated ? months : `au ${longDate(new Date(`${todayIso()}T12:00:00`))}`,
        nameIn(options.campuses, filter.campusId ?? scope.campusId ?? '') ??
          'tous les campus',
        nameIn(options.departments, filter.departmentId) ??
          'tous les départements',
        filter.category ?? 'toutes les catégories',
      ]
        .join(' · ')
        .replace(/^./, (letter) => letter.toUpperCase()),
      ...table,
    };
  }

  private table(
    kind: StaffReportKind,
    context: ReportContext,
  ): Promise<ReportTable> {
    switch (kind) {
      case 'effectifs':
        return this.headcount(context);
      case 'contrats':
        return this.contracts(context);
      case 'presences':
        return this.time.attendance(context);
      case 'conges':
        return this.time.leaves(context);
      case 'heures':
        return this.time.teaching(context);
      case 'masse-salariale':
        return this.pay.payroll(context);
      case 'remunerations':
        return this.pay.history(context);
      case 'paiements':
        return this.pay.payments(context);
      case 'avances':
        return this.pay.loans(context);
    }
  }

  private async headcount(context: ReportContext): Promise<ReportTable> {
    const rows = await this.db
      .select({
        campus: campuses.name,
        department: departments.name,
        category: staff.category,
        people: count(),
      })
      .from(staff)
      .leftJoin(campuses, eq(campuses.id, staff.campusId))
      .leftJoin(departments, eq(departments.id, staff.departmentId))
      .where(and(inReport(context), isNull(staff.archivedAt)))
      .groupBy(campuses.name, departments.name, staff.category)
      .orderBy(asc(campuses.name), asc(departments.name), asc(staff.category));
    const columns = columnsOf(
      ['Campus', 'text'],
      ['Département', 'text'],
      ['Catégorie', 'text'],
      ['Personnes', 'number'],
    );
    const values = rows.map((row) => [
      row.campus ?? 'Non précisé',
      row.department ?? 'Non précisé',
      row.category,
      row.people,
    ]);
    return { columns, rows: values, totals: totalsOf(columns, values, [3]) };
  }

  private async contracts(context: ReportContext): Promise<ReportTable> {
    const [rows, setting] = await Promise.all([
      this.db
        .selectDistinctOn([staff.lastName, staff.firstName, staff.id], {
          member: staff,
          contract: staffContracts,
        })
        .from(staff)
        .leftJoin(staffContracts, eq(staffContracts.staffId, staff.id))
        .where(and(inReport(context), isNull(staff.archivedAt)))
        .orderBy(
          asc(staff.lastName),
          asc(staff.firstName),
          asc(staff.id),
          desc(staffContracts.startDate),
        ),
      getSetting(this.db, context.scope.schoolId, 'staff'),
    ]);
    const today = todayIso();
    return {
      columns: columnsOf(
        ['Matricule', 'text'],
        ['Nom', 'text'],
        ['Fonction', 'text'],
        ['Contrat', 'text'],
        ['Début', 'date'],
        ['Fin', 'date'],
        ['État', 'text'],
      ),
      rows: rows.map(({ member, contract }) => [
        member.number,
        fullName(member),
        member.jobTitle,
        contract?.type ?? null,
        contract?.startDate ?? null,
        contract?.endDate ?? null,
        contract
          ? contractState(contract, today, setting.contractAlertDays)
          : 'Sans contrat',
      ]),
      totals: null,
    };
  }
}
