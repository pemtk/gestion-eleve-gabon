import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, type SQL } from 'drizzle-orm';
import {
  receiptNumber,
  settleCharges,
  sumMoney,
  toCents,
  todayIso,
  type Charge,
  type FeeAccountRow,
  type FeePayment,
  type FeeStatement,
} from '@sge/shared';
import type { Executor } from '../accounts/accounts.service.js';
import { DB, type Db } from '../db/db.module.js';
import {
  classes,
  feePayments,
  fees,
  studentContacts,
  studentFees,
  studentParents,
  students,
  users,
} from '../db/schema.js';
import { syncStudentFees } from './sync-student-fees.js';

/** Comptes de scolarité : ce que chaque élève doit, ce qu'il a versé et ce qui reste. */
@Injectable()
export class FeeAccountsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Sommes dues, par élève. */
  private async charges(db: Executor, where: SQL) {
    const rows = await db
      .select({
        studentId: studentFees.studentId,
        feeId: fees.id,
        year: fees.year,
        label: fees.label,
        dueOn: fees.dueOn,
        amount: fees.amount,
        discount: studentFees.discount,
        discountReason: studentFees.discountReason,
      })
      .from(studentFees)
      .innerJoin(fees, eq(fees.id, studentFees.feeId))
      .where(where);
    const byStudent = new Map<string, Charge[]>();
    for (const { studentId, ...charge } of rows)
      byStudent.set(studentId, [...(byStudent.get(studentId) ?? []), charge]);
    return byStudent;
  }

  /** Tous les élèves inscrits, et ceux qui sont partis avec un compte non soldé. */
  async list(schoolId: string): Promise<FeeAccountRow[]> {
    await syncStudentFees(this.db, schoolId);
    const [pupils, charges, payments, contacts, parents] = await Promise.all([
      this.db
        .select({ s: students, className: classes.name })
        .from(students)
        .leftJoin(classes, eq(classes.id, students.classId))
        .where(eq(students.schoolId, schoolId))
        .orderBy(asc(students.lastName), asc(students.firstName)),
      this.charges(this.db, eq(studentFees.schoolId, schoolId)),
      this.db
        .select({
          studentId: feePayments.studentId,
          amount: feePayments.amount,
        })
        .from(feePayments)
        .where(
          and(
            eq(feePayments.schoolId, schoolId),
            isNull(feePayments.cancelledAt),
          ),
        ),
      this.db
        .select()
        .from(studentContacts)
        .where(eq(studentContacts.schoolId, schoolId))
        .orderBy(desc(studentContacts.id)),
      this.db
        .select({ studentId: studentParents.studentId })
        .from(studentParents)
        .innerJoin(students, eq(students.id, studentParents.studentId))
        .where(eq(students.schoolId, schoolId)),
    ]);
    const paid = new Map<string, string[]>();
    for (const row of payments)
      paid.set(row.studentId, [...(paid.get(row.studentId) ?? []), row.amount]);
    const firstContact = new Map(contacts.map((row) => [row.studentId, row]));
    const reachable = new Set(parents.map((row) => row.studentId));
    const today = todayIso();
    return pupils
      .map(({ s, className }): FeeAccountRow => {
        const contact = firstContact.get(s.id);
        return {
          ...settleCharges(
            charges.get(s.id) ?? [],
            sumMoney(paid.get(s.id) ?? []),
            today,
          ).balance,
          studentId: s.id,
          name: `${s.lastName} ${s.firstName}`,
          number: s.number,
          className: className ?? s.lastClass ?? '',
          gone: !s.classId,
          contact: contact
            ? { name: contact.name, phone: contact.phone }
            : null,
          reachable: reachable.has(s.id),
        };
      })
      .filter(
        (row) =>
          !row.gone || toCents(row.left) > 0n || toCents(row.credit) > 0n,
      );
  }

  async statement(
    schoolId: string,
    studentId: string,
    db: Executor = this.db,
  ): Promise<FeeStatement> {
    await syncStudentFees(db, schoolId);
    const [row] = await db
      .select({ s: students, className: classes.name })
      .from(students)
      .leftJoin(classes, eq(classes.id, students.classId))
      .where(and(eq(students.id, studentId), eq(students.schoolId, schoolId)));
    if (!row) throw new NotFoundException('Élève introuvable.');
    const charges = await this.charges(
      db,
      eq(studentFees.studentId, studentId),
    );
    const payments = await this.payments(
      schoolId,
      eq(feePayments.studentId, studentId),
      db,
    );
    const { s, className } = row;
    return {
      student: {
        id: s.id,
        name: `${s.lastName} ${s.firstName}`,
        number: s.number,
        className: className ?? s.lastClass ?? '',
      },
      ...settleCharges(
        charges.get(studentId) ?? [],
        sumMoney(
          payments
            .filter((p) => !p.cancelledAt)
            .map((payment) => payment.amount),
        ),
        todayIso(),
      ),
      payments,
    };
  }

  /** Encaissements, du plus récent au plus ancien, annulations comprises. */
  async payments(
    schoolId: string,
    where: SQL,
    db: Executor = this.db,
  ): Promise<FeePayment[]> {
    const rows = await db
      .select({
        payment: feePayments,
        firstName: students.firstName,
        lastName: students.lastName,
        author: users.name,
      })
      .from(feePayments)
      .innerJoin(students, eq(students.id, feePayments.studentId))
      .leftJoin(users, eq(users.id, feePayments.authorId))
      .where(and(eq(feePayments.schoolId, schoolId), where))
      .orderBy(desc(feePayments.paidOn), desc(feePayments.receipt));
    return rows.map(({ payment: p, firstName, lastName, author }) => ({
      id: p.id,
      receipt: receiptNumber(p.receipt),
      studentId: p.studentId,
      student: `${lastName} ${firstName}`,
      amount: p.amount,
      paidOn: p.paidOn,
      method: p.method,
      account: p.account,
      reference: p.reference,
      payer: p.payer,
      author,
      cancelledAt: p.cancelledAt?.toISOString() ?? null,
      cancelReason: p.cancelReason,
    }));
  }

  /** Élèves choisis dont une échéance est dépassée, avec les comptes de leurs parents. */
  async late(schoolId: string, studentIds: string[]) {
    const wanted = new Set(studentIds);
    const rows = (await this.list(schoolId)).filter(
      (row) => wanted.has(row.studentId) && toCents(row.overdue) > 0n,
    );
    const links = rows.length
      ? await this.db
          .select({
            studentId: studentParents.studentId,
            userId: studentParents.parentUserId,
            firstName: students.firstName,
          })
          .from(studentParents)
          .innerJoin(students, eq(students.id, studentParents.studentId))
          .where(
            inArray(
              studentParents.studentId,
              rows.map((row) => row.studentId),
            ),
          )
      : [];
    return rows.map((row) => {
      const own = links.filter((link) => link.studentId === row.studentId);
      return {
        studentId: row.studentId,
        firstName: own[0]?.firstName ?? '',
        overdue: row.overdue,
        parents: own.map((link) => link.userId),
      };
    });
  }
}
