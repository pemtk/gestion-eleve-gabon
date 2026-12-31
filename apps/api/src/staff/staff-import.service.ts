import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import {
  checkStaffImport,
  countryByCode,
  todayIso,
  type StaffImportCheck,
  type StaffImportContext,
  type StaffImportResult,
  type StaffImportRow,
} from '@sge/shared';
import type { Executor } from '../accounts/accounts.service.js';
import type { AuthUser } from '../common/auth.js';
import { DB, type Db } from '../db/db.module.js';
import {
  campuses,
  departments,
  organizations,
  staff,
  teachers,
} from '../db/schema.js';
import type { StaffScope } from './staff-access.service.js';
import { StaffRecordsService } from './staff-records.service.js';

/** Import du personnel : contrôle des lignes d'un fichier, puis création de tous les dossiers ou d'aucun. */
@Injectable()
export class StaffImportService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly records: StaffRecordsService,
  ) {}

  async check(
    scope: StaffScope,
    rows: StaffImportRow[],
  ): Promise<StaffImportCheck> {
    const { errors } = checkStaffImport(
      rows,
      await this.context(this.db, scope),
    );
    return { errors };
  }

  async import(
    user: AuthUser,
    scope: StaffScope,
    rows: StaffImportRow[],
  ): Promise<StaffImportResult> {
    return this.db.transaction(async (tx) => {
      // Deux envois du même fichier passent l'un après l'autre : le second voit les dossiers du premier.
      await this.records.lockNumbers(tx, scope.schoolId);
      const { valid, errors } = checkStaffImport(
        rows,
        await this.context(tx, scope),
      );
      if (errors.length) return { created: 0, linked: 0, errors };
      // Les matricules du fichier d'abord : les numéros automatiques prennent la suite.
      const ordered = [
        ...valid.filter((input) => input.number),
        ...valid.filter((input) => !input.number),
      ];
      for (const input of ordered)
        await this.records.create(
          user,
          scope,
          input,
          tx,
          'Dossier importé depuis un fichier',
        );
      const linked = valid.filter((input) => input.teacherId).length;
      return { created: valid.length, linked, errors };
    });
  }

  /** Les doublons se cherchent dans toute l'école, dossiers archivés compris, même pour un accès de campus. */
  private async context(
    ex: Executor,
    { schoolId, campusId }: StaffScope,
  ): Promise<StaffImportContext> {
    const [school] = await ex
      .select({ country: organizations.country })
      .from(organizations)
      .where(eq(organizations.id, schoolId));
    const sites = await ex
      .select({ id: campuses.id, name: campuses.name })
      .from(campuses)
      .where(eq(campuses.schoolId, schoolId));
    const services = await ex
      .select({ id: departments.id, name: departments.name })
      .from(departments)
      .where(eq(departments.schoolId, schoolId));
    const people = await ex
      .select({
        number: staff.number,
        firstName: staff.firstName,
        lastName: staff.lastName,
        birthDate: staff.birthDate,
        phone: staff.phone,
      })
      .from(staff)
      .where(eq(staff.schoolId, schoolId));
    // Relier un compte enseignant concerne toute l'école : un accès de campus ne le fait pas.
    const freeTeachers = campusId
      ? []
      : await ex
          .select({ id: teachers.id, phone: teachers.phone })
          .from(teachers)
          .leftJoin(staff, eq(staff.teacherId, teachers.id))
          .where(and(eq(teachers.schoolId, schoolId), isNull(staff.id)));
    return {
      country: countryByCode(school?.country).code,
      today: todayIso(),
      campusId,
      campuses: sites,
      departments: services,
      people,
      freeTeachers,
    };
  }
}
