import type { spaceApi } from './api.server';
import { run } from './api.server';
import { str } from './form';

type Api = Awaited<ReturnType<typeof spaceApi>>;

/** Corrections, départs et retours d'élèves ou d'enseignants depuis la page « Utilisateurs ». */
export const moveActions: Record<string, (api: Api, fd: FormData) => ReturnType<typeof run>> = {
  updateStudent: (api, fd) =>
    run(
      () =>
        api.patch<{ transferred: boolean }>(`/school/students/${str(fd, 'id')}`, {
          lastName: str(fd, 'lastName'),
          firstName: str(fd, 'firstName'),
          phone: str(fd, 'phone'),
          classId: str(fd, 'classId'),
        }),
      (r) => (r.transferred ? 'Élève transféré dans sa nouvelle classe.' : 'Fiche corrigée.'),
    ),
  leaveStudent: (api, fd) =>
    run(
      () =>
        api.post(`/school/students/${str(fd, 'id')}/leave`, {
          leftOn: str(fd, 'leftOn'),
          reason: str(fd, 'reason'),
        }),
      'Départ enregistré. La fiche et les notes restent dans « Élèves partis ».',
    ),
  returnStudent: (api, fd) =>
    run(
      () =>
        api.post(`/school/students/${str(fd, 'id')}/return`, {
          classId: str(fd, 'classId'),
        }),
      'Élève réinscrit : son compte est rouvert.',
    ),
  updateTeacher: (api, fd) =>
    run(
      () =>
        api.patch(`/school/teachers/${str(fd, 'id')}`, {
          name: str(fd, 'name'),
          phone: str(fd, 'phone'),
        }),
      'Enseignant modifié.',
    ),
  leaveTeacher: (api, fd) =>
    run(
      () => api.post(`/school/teachers/${str(fd, 'id')}/leave`, { leftOn: str(fd, 'leftOn') }),
      'Départ enregistré : compte fermé, affectations retirées.',
    ),
};
