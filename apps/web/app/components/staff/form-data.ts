import { str } from '~/lib/form';

/** Champ facultatif : vide = non renseigné. */
export const optional = (fd: FormData, key: string) => str(fd, key) || null;
/** Montant saisi à la française (« 185 000,50 ») → texte exact attendu par l'API. */
export const amount = (fd: FormData, key: string) =>
  str(fd, key).replace(/\s/g, '').replace(',', '.') || null;

/** Corps de la requête de création ou de modification d'un dossier. */
export function staffBody(fd: FormData) {
  const text = [
    'number',
    'firstName',
    'lastName',
    'nationality',
    'phone',
    'email',
    'address',
    'emergencyName',
    'emergencyPhone',
    'category',
    'jobTitle',
    'status',
  ];
  const nullable = ['birthDate', 'hiredOn', 'campusId', 'departmentId', 'managerId', 'teacherId'];
  return Object.fromEntries([
    ...text.map((key) => [key, str(fd, key)]),
    ...nullable.map((key) => [key, optional(fd, key)]),
  ]) as Record<string, string | null>;
}

/** Corps de la requête d'ajout d'un contrat. */
export const contractBody = (fd: FormData) => ({
  reference: str(fd, 'reference'),
  type: str(fd, 'type'),
  signedOn: optional(fd, 'signedOn'),
  startDate: str(fd, 'startDate'),
  endDate: optional(fd, 'endDate'),
  payMode: str(fd, 'payMode'),
  baseSalary: amount(fd, 'baseSalary'),
  hourlyRate: amount(fd, 'hourlyRate'),
  conditions: str(fd, 'conditions'),
});

export const campusBody = (fd: FormData) => ({
  name: str(fd, 'name'),
  city: str(fd, 'city'),
  address: str(fd, 'address'),
  phone: str(fd, 'phone'),
  managerId: str(fd, 'managerId') || null,
});

export const bankBody = (fd: FormData) => ({
  kind: str(fd, 'kind'),
  institution: str(fd, 'institution'),
  holder: str(fd, 'holder'),
  number: str(fd, 'number'),
});
