import { plural } from './format.js';

interface People {
  students: number;
  parents: number;
  teachers?: number;
}

/** Portée réelle d'une annonce ou d'une tâche : comptes joints, et personnes sans compte à prévenir autrement. */
export interface Reach {
  recipients: People;
  unreached: People;
}

const list = (people: People) =>
  [
    people.students && plural(people.students, 'élève'),
    people.parents && plural(people.parents, 'parent'),
    people.teachers && plural(people.teachers, 'enseignant'),
  ]
    .filter(Boolean)
    .join(', ');

/** Ex. « 12 élèves, 9 parents. Sans compte actif : 3 parents. » */
export function reachLabel(recipients: People, unreached: People): string {
  const missing = list(unreached);
  return `${list(recipients) || 'aucun destinataire n’a encore de compte actif'}.${missing ? ` Sans compte actif : ${missing}.` : ''}`;
}
