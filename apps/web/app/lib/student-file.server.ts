import type { NewStudent, Sex, StudentContact } from '@sge/shared';
import { str } from './form';

/** Lit la fiche d'un élève dans le formulaire (création ou modification). Les contacts sans nom ni numéro sont ignorés. */
export function studentFile(fd: FormData): NewStudent {
  const contacts = [1, 2]
    .map((row) => ({
      name: str(fd, `contact${row}-name`).trim(),
      relation: str(fd, `contact${row}-relation`) as StudentContact['relation'],
      phone: str(fd, `contact${row}-phone`).trim(),
    }))
    .filter((contact) => contact.name || contact.phone);
  return {
    lastName: str(fd, 'lastName'),
    firstName: str(fd, 'firstName'),
    classId: str(fd, 'classId'),
    phone: str(fd, 'phone').trim(),
    number: str(fd, 'number'),
    sex: str(fd, 'sex') as '' | Sex,
    birthDate: str(fd, 'birthDate'),
    birthPlace: str(fd, 'birthPlace'),
    address: str(fd, 'address'),
    contacts,
  };
}
