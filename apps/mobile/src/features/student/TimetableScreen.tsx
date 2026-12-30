import type { TimetableEntry } from '@sge/shared';
import { TimetableView } from '@/components/timetable';
import { H, Loading, Muted, Screen } from '@/components/ui';
import { useApi } from '@/lib/use-api';

/** Emploi du temps de la classe de l'élève, saisi par l'administration. */
export function TimetableScreen() {
  const { data: d, error } = useApi<{ className: string; entries: TimetableEntry[] }>(
    '/me/timetable',
  );
  if (!d) return <Loading error={error} />;
  return (
    <Screen gap={16}>
      <H size={30}>Emploi du temps</H>
      <Muted size={13}>{d.className}</Muted>
      {d.entries.length === 0 ? (
        <Muted italic>L’emploi du temps de votre classe n’est pas encore publié.</Muted>
      ) : (
        <TimetableView entries={d.entries} />
      )}
    </Screen>
  );
}
