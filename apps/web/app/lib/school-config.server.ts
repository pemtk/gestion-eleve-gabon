import type { spaceApi } from './api.server';
import { run } from './api.server';
import { flag, str } from './form';

type Api = Awaited<ReturnType<typeof spaceApi>>;

const classBody = (fd: FormData) => ({
  level: str(fd, 'level'),
  name: str(fd, 'name'),
  capacity: Number(str(fd, 'capacity')),
});

/** Actions de la page « Configuration » : années, classes, affectations, photos. */
export const configActions: Record<string, (api: Api, fd: FormData) => ReturnType<typeof run>> = {
  saveYear: (api, fd) =>
    run(
      () =>
        api.put('/school/years', {
          id: str(fd, 'id') || undefined,
          label: str(fd, 'label'),
          start: str(fd, 'start'),
          end: str(fd, 'end'),
          terms: [0, 1, 2].map((i) => ({
            name: str(fd, `t${i}-name`),
            start: str(fd, `t${i}-start`),
            end: str(fd, `t${i}-end`),
            coefficient: Number(str(fd, `t${i}-coef`).replace(',', '.')) || 1,
          })),
        }),
      'Année scolaire enregistrée.',
    ),
  activateYear: (api, fd) =>
    run(
      () => api.post(`/school/years/${str(fd, 'id')}/activate`),
      'Année scolaire activée. La précédente reste consultable dans « Résultats ».',
    ),
  class: (api, fd) => run(() => api.post('/school/classes', classBody(fd)), 'Classe créée.'),
  updateClass: (api, fd) =>
    run(() => api.patch(`/school/classes/${str(fd, 'id')}`, classBody(fd)), 'Classe modifiée.'),
  deleteClass: (api, fd) =>
    run(() => api.del(`/school/classes/${str(fd, 'id')}`), 'Classe supprimée.'),
  assign: (api, fd) =>
    run(
      () =>
        api.post('/school/assignments', {
          teacherId: str(fd, 'teacherId'),
          classId: str(fd, 'classId'),
          subject: str(fd, 'subject'),
          year: str(fd, 'year'),
          principal: flag(fd, 'principal'),
        }),
      'Affectation enregistrée.',
    ),
  unassign: (api, fd) =>
    run(() => api.del(`/school/assignments/${str(fd, 'id')}`), 'Affectation retirée.'),
  coefficients: (api, fd) => {
    const classId = str(fd, 'classId');
    return run(
      () =>
        api.put('/school/coefficients', {
          classId: classId || null,
          coefficients: [...fd.keys()]
            .filter((key) => key.startsWith('coef-'))
            .map((key) => ({
              subject: key.slice('coef-'.length),
              coefficient: str(fd, key).trim() ? Number(str(fd, key).replace(',', '.')) : null,
            })),
        }),
      'Coefficients enregistrés : les moyennes sont recalculées tout de suite.',
    );
  },
  photos: (api, fd) =>
    run(
      () =>
        api.put('/school/photo-settings', {
          proofVisibleToParents: flag(fd, 'proofVisibleToParents'),
        }),
      'Réglage des photos enregistré.',
    ),
};
