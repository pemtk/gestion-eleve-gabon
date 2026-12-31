import { optional } from '~/components/staff/form-data';
import { str } from '~/lib/form';

export const openingBody = (fd: FormData) => ({
  title: str(fd, 'title'),
  category: str(fd, 'category'),
  campusId: optional(fd, 'campusId'),
  departmentId: optional(fd, 'departmentId'),
  positions: Number(str(fd, 'positions')),
  closesOn: optional(fd, 'closesOn'),
  description: str(fd, 'description'),
});

export const applicationBody = (fd: FormData) => ({
  openingId: optional(fd, 'openingId'),
  firstName: str(fd, 'firstName'),
  lastName: str(fd, 'lastName'),
  phone: str(fd, 'phone'),
  email: str(fd, 'email'),
  source: str(fd, 'source'),
  note: str(fd, 'note'),
  receivedOn: str(fd, 'receivedOn'),
});
