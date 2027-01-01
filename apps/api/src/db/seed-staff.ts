import {
  addDays,
  DEFAULT_LEAVE_SETTINGS,
  DEMO_USERS,
  leaveDays,
  todayIso,
} from '@sge/shared';
import type { Executor } from '../accounts/accounts.service.js';
import {
  campuses,
  departments,
  staff,
  staffContracts,
  staffLeaveCredits,
  staffLeaves,
} from './schema.js';

/** Personnel fictif de l'école de démonstration : deux campus, trois départements des contrats à différents stades et une demande de congé. */
export async function seedStaff(tx: Executor, schoolId: string): Promise<void> {
  const today = todayIso();
  await tx.insert(campuses).values([
    { id: 'demo-campus-1', schoolId, name: 'Campus principal' },
    { id: 'demo-campus-2', schoolId, name: 'Annexe' },
  ]);
  await tx.insert(departments).values([
    { id: 'demo-dept-1', schoolId, name: 'Sciences' },
    { id: 'demo-dept-2', schoolId, name: 'Administration' },
    { id: 'demo-dept-3', schoolId, name: 'Vie scolaire' },
  ]);
  const people = [
    ['1', 'Claire', 'Moussavou', 'Administratif', 'Comptable', '1', '2'],
    [
      '2',
      'Serge',
      'Ndong',
      'Enseignant',
      'Professeur de mathématiques',
      '1',
      '1',
    ],
    ['3', 'Alain', 'Boukandou', 'Surveillant', 'Surveillant général', '1', '3'],
    [
      '4',
      'Denise',
      'Ibinga',
      'Agent technique',
      'Agente d’entretien',
      '2',
      '2',
    ],
  ] as const;
  await tx.insert(staff).values(
    people.map(
      ([n, firstName, lastName, category, jobTitle, campus, dept]) => ({
        id: `demo-staff-${n}`,
        schoolId,
        number: `P-000${n}`,
        firstName,
        lastName,
        category,
        jobTitle,
        campusId: `demo-campus-${campus}`,
        departmentId: `demo-dept-${dept}`,
        hiredOn: addDays(today, -700),
        teacherId: n === '2' ? 't1' : null,
        // Deux personnes ouvrent déjà « Mon dossier » : l'enseignant et le surveillant de la démonstration.
        userId:
          n === '2'
            ? DEMO_USERS.enseignant.id
            : n === '3'
              ? DEMO_USERS.personnel.id
              : null,
      }),
    ),
  );
  const contract = (n: string) => ({
    id: `demo-contract-${n}`,
    schoolId,
    staffId: `demo-staff-${n}`,
    reference: `P-000${n}-C1`,
  });
  await tx.insert(staffContracts).values([
    {
      ...contract('1'),
      type: 'CDI',
      signedOn: addDays(today, -702),
      startDate: addDays(today, -700),
      payMode: 'Mensuel',
      baseSalary: '320000',
    },
    {
      ...contract('2'),
      type: 'Enseignant',
      signedOn: addDays(today, -300),
      startDate: addDays(today, -300),
      endDate: addDays(today, 200),
      payMode: 'Mixte',
      baseSalary: '180000',
      hourlyRate: '3500',
    },
    {
      ...contract('3'),
      type: 'CDD',
      signedOn: addDays(today, -350),
      startDate: addDays(today, -350),
      endDate: addDays(today, 14),
      payMode: 'Mensuel',
      baseSalary: '210000',
    },
    {
      ...contract('4'),
      type: 'CDD',
      startDate: addDays(today, 5),
      endDate: addDays(today, 370),
      payMode: 'Mensuel',
      baseSalary: '120000',
    },
  ]);
  await tx.insert(staffLeaveCredits).values({
    schoolId,
    staffId: 'demo-staff-1',
    kind: 'Solde initial',
    days: '12',
    note: 'Reprise du registre papier',
  });
  await tx.insert(staffLeaves).values({
    id: 'demo-leave-1',
    schoolId,
    staffId: 'demo-staff-1',
    type: 'Congé annuel',
    deducts: true,
    startDate: addDays(today, 20),
    endDate: addDays(today, 24),
    days: String(
      leaveDays(
        addDays(today, 20),
        addDays(today, 24),
        DEFAULT_LEAVE_SETTINGS.workingDays,
      ),
    ),
    reason: 'Voyage en famille',
  });
}
