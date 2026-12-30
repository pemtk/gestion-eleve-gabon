import { plural } from '@sge/shared';
import { ApiError, run, type spaceApi } from './api.server';
import { str } from './form';

type Api = Awaited<ReturnType<typeof spaceApi>>;

/** Actions sur les congés, communes à la page « Congés » et à la fiche d'une personne ; null si l'intention n'en est pas une. */
export function leaveAction(api: Api, fd: FormData, memberId?: string) {
  const leave = `/school/staff-leaves/${encodeURIComponent(str(fd, 'id'))}`;
  const staffId = memberId ?? str(fd, 'staffId');
  const note = str(fd, 'note');
  switch (str(fd, 'intent')) {
    case 'leave':
      return run(
        () =>
          api.post(`/school/staff/${encodeURIComponent(staffId)}/leaves`, {
            type: str(fd, 'type'),
            startDate: str(fd, 'startDate'),
            endDate: str(fd, 'endDate'),
            reason: str(fd, 'reason'),
          }),
        'Demande enregistrée.',
      );
    case 'review':
      return run(() => api.post(`${leave}/review`), 'Demande vérifiée.');
    case 'approve':
      return run(() => api.post(`${leave}/approve`, { note }), 'Congé approuvé.');
    case 'refuse':
      return run(() => api.post(`${leave}/refuse`, { note }), 'Demande refusée.');
    case 'cancel':
      return run(() => api.post(`${leave}/cancel`, { note }), 'Congé annulé.');
    case 'credit':
      return run(
        () => {
          if (!staffId) throw new ApiError(400, 'Choisissez une personne.');
          return api.post<{ count: number }>('/school/leave-credits', {
            staffId: staffId === 'all' ? null : staffId,
            kind: str(fd, 'kind'),
            days: str(fd, 'days').replace(',', '.'),
            note,
          });
        },
        (r) => `Solde mis à jour pour ${plural(r.count, 'personne')}.`,
      );
  }
  return null;
}
