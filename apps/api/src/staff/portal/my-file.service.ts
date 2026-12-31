import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, between, desc, eq } from 'drizzle-orm';
import {
  maskNumber,
  monthBounds,
  payableTeacher,
  todayIso,
  type MyPay,
  type MyPresence,
  type MyStaffFile,
  type Payslip,
  type StaffAttendanceStatus,
  type StaffContract,
} from '@sge/shared';
import { schoolOf, type AuthUser } from '../../common/auth.js';
import { DB, type Db } from '../../db/db.module.js';
import { staff, staffAttendance, staffLoans } from '../../db/schema.js';
import { LoansQueryService } from '../../payroll/loans/loans-query.service.js';
import { PayrollQueryService } from '../../payroll/payroll-query.service.js';
import type { StaffRecord, StaffScope } from '../staff-access.service.js';
import { StaffBankService } from '../staff-bank.service.js';
import { StaffContractsService } from '../staff-contracts.service.js';
import { StaffQueryService } from '../staff-query.service.js';
import { TeachingHoursService } from '../time/teaching-hours.service.js';
import { StaffChangesService } from './staff-changes.service.js';

/** Portée d'une personne sur son propre dossier ; à n'utiliser qu'avec l'identifiant rendu par `find`. */
export const ownScope = (member: StaffRecord): StaffScope => ({
  schoolId: member.schoolId,
  campusId: null,
  salary: true,
});

/** « Mon dossier » : tout part du dossier relié au compte connecté, jamais d'un identifiant reçu. */
@Injectable()
export class MyFileService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly members: StaffQueryService,
    private readonly contracts: StaffContractsService,
    private readonly payroll: PayrollQueryService,
    private readonly loans: LoansQueryService,
    private readonly hours: TeachingHoursService,
    private readonly changes: StaffChangesService,
    private readonly bank: StaffBankService,
  ) {}

  async linked(user: AuthUser): Promise<StaffRecord | null> {
    if (!user.schoolId) return null;
    const [row] = await this.db
      .select()
      .from(staff)
      .where(
        and(eq(staff.userId, user.sub), eq(staff.schoolId, schoolOf(user))),
      );
    return row ?? null;
  }

  async find(user: AuthUser): Promise<StaffRecord> {
    const member = await this.linked(user);
    if (!member)
      throw new NotFoundException(
        'Votre dossier n’est pas ouvert : demandez-le à l’administration de l’école.',
      );
    return member;
  }

  async file(user: AuthUser): Promise<MyStaffFile> {
    const own = await this.find(user);
    const [member, change] = await Promise.all([
      this.members.member(ownScope(own), own.id),
      this.changes.last(own),
    ]);
    return {
      id: member.id,
      number: member.number,
      firstName: member.firstName,
      lastName: member.lastName,
      photoFileId: member.photoFileId,
      category: member.category,
      jobTitle: member.jobTitle,
      status: member.status,
      hiredOn: member.hiredOn,
      campus: member.campus,
      department: member.department,
      manager: member.manager,
      phone: member.phone,
      email: member.email,
      address: member.address,
      emergencyName: member.emergencyName,
      emergencyPhone: member.emergencyPhone,
      teaches: !!own.teacherId,
      documents: member.documents.filter((doc) => doc.visibleToStaff),
      change,
    };
  }

  /** Contrats signés : un projet de contrat reste entre les mains de l'école. */
  async signedContracts(user: AuthUser): Promise<StaffContract[]> {
    const own = await this.find(user);
    const rows = await this.contracts.ofMember(ownScope(own), own.id);
    return rows.filter((contract) => contract.signedOn);
  }

  async presence(user: AuthUser, month: string): Promise<MyPresence> {
    const own = await this.find(user);
    const { from, to } = monthBounds(month);
    const { teacherId } = own;
    const [days, teaching] = await Promise.all([
      this.db
        .select({
          date: staffAttendance.date,
          status: staffAttendance.status,
          minutes: staffAttendance.minutes,
          justified: staffAttendance.justified,
          note: staffAttendance.note,
        })
        .from(staffAttendance)
        .where(
          and(
            eq(staffAttendance.staffId, own.id),
            between(staffAttendance.date, from, to),
          ),
        )
        .orderBy(asc(staffAttendance.date)),
      teacherId ? this.hours.month(own.schoolId, month) : null,
    ]);
    const today = todayIso();
    return {
      days: days.map((day) => ({
        ...day,
        status: day.status as StaffAttendanceStatus,
      })),
      // Ses cours, et ceux qu'elle a assurés en remplacement.
      sessions: (teaching?.sessions ?? [])
        .filter(
          (session) =>
            session.teacherId === teacherId ||
            session.substituteId === teacherId,
        )
        .map((session) => ({
          date: session.date,
          startTime: session.startTime,
          endTime: session.endTime,
          minutes: session.minutes,
          className: session.className,
          subject: session.subject,
          status:
            session.substituteId === teacherId
              ? 'Remplacement assuré'
              : (session.status ?? 'Prévu'),
          validated:
            session.validated && payableTeacher(session, today) === teacherId,
        })),
    };
  }

  /** Bulletins des paies clôturées, avances ou prêts, et compte où le salaire est versé (numéro masqué). */
  async pay(user: AuthUser): Promise<MyPay> {
    const own = await this.find(user);
    const [slips, loans, bank] = await Promise.all([
      this.payroll.closedOf(own.schoolId, own.id),
      this.db
        .select({ id: staffLoans.id })
        .from(staffLoans)
        .where(
          and(
            eq(staffLoans.staffId, own.id),
            eq(staffLoans.schoolId, own.schoolId),
          ),
        )
        .orderBy(desc(staffLoans.requestedAt)),
      this.bank.of(ownScope(own), own.id),
    ]);
    return {
      bank: bank && {
        kind: bank.kind,
        institution: bank.institution,
        holder: bank.holder,
        number: maskNumber(bank.number),
      },
      payslips: slips.map(({ id, month, gross, net, paid }) => ({
        id,
        month,
        gross,
        net,
        paid,
      })),
      loans: await Promise.all(
        loans.map(({ id }) => this.loans.detail(own.schoolId, id)),
      ),
    };
  }

  /** Un de ses bulletins définitifs ; tout autre est introuvable. Les versements perdent ce qui est interne à l'école. */
  async payslip(user: AuthUser, id: string): Promise<Payslip> {
    const own = await this.find(user);
    const slip = await this.payroll.payslip(own.schoolId, id);
    if (slip.staffId !== own.id || slip.status !== 'Clôturée')
      throw new NotFoundException('Bulletin introuvable.');
    return {
      ...slip,
      warnings: [],
      payments: slip.payments
        .filter((payment) => !payment.cancelledAt)
        .map((payment) => ({
          ...payment,
          account: '',
          fileId: null,
          author: null,
        })),
    };
  }
}
