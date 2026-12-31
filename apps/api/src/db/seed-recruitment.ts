import { addDays, todayIso } from '@sge/shared';
import type { Executor } from '../accounts/accounts.service.js';
import { jobApplications, jobInterviews, jobOpenings } from './schema.js';

/** Recrutement fictif de l'école de démonstration : un poste ouvert et deux candidatures, dont une avec un entretien prévu. */
export async function seedRecruitment(
  tx: Executor,
  schoolId: string,
): Promise<void> {
  const today = todayIso();
  await tx.insert(jobOpenings).values({
    id: 'demo-opening-1',
    schoolId,
    title: 'Professeur de physique-chimie',
    category: 'Enseignant',
    campusId: 'demo-campus-1',
    departmentId: 'demo-dept-1',
    closesOn: addDays(today, 30),
    description: 'Classes de 4ème et 3ème, 18 heures par semaine.',
  });
  const application = {
    schoolId,
    openingId: 'demo-opening-1',
    source: 'Annonce',
  };
  await tx.insert(jobApplications).values([
    {
      ...application,
      id: 'demo-application-1',
      firstName: 'Estelle',
      lastName: 'Mabika',
      email: 'estelle.mabika@example.com',
      receivedOn: addDays(today, -6),
      status: 'Entretien',
    },
    {
      ...application,
      id: 'demo-application-2',
      firstName: 'Brice',
      lastName: 'Nguema',
      email: 'brice.nguema@example.com',
      receivedOn: addDays(today, -2),
    },
  ]);
  await tx.insert(jobInterviews).values({
    id: 'demo-interview-1',
    schoolId,
    applicationId: 'demo-application-1',
    date: addDays(today, 3),
    time: '09:30',
    place: 'Salle des professeurs',
    interviewers: 'Direction',
  });
}
