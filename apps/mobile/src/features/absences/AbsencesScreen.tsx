import { useLocalSearchParams } from 'expo-router';
import { B, Card, Header, Loading, Screen } from '@/components/ui';
import type { Kid } from '@/features/parent/types';
import { useApi } from '@/lib/use-api';
import { C } from '@/theme';
import { AbsenceCard } from './components/AbsenceCard';
import { useAbsences } from './use-absences';

/** Absences et retards d'un enfant ; le parent peut donner le motif de chacun. */
export function AbsencesScreen() {
  const { kid: asked } = useLocalSearchParams<{ kid?: string }>();
  const kids = useApi<Kid[]>('/me/parent/children');
  const kid = kids.data?.find((child) => child.id === asked) ?? kids.data?.[0];
  const { data, error, note, explain } = useAbsences(kid);
  if (!kid || !data) return <Loading error={error ?? kids.error} />;
  return (
    <Screen gap={14}>
      <Header title={`Absences · ${kid.name}`} sub={`${kid.className} · ${kid.school}`} />
      {note && (
        <Card tint>
          <B size={13.5} color={C.a[800]}>
            {note}
          </B>
        </Card>
      )}
      {!data.length && <B color={C.n[700]}>Aucune absence ni aucun retard.</B>}
      {data.map((day) => (
        <AbsenceCard key={day.date} day={day} onExplain={explain} />
      ))}
    </Screen>
  );
}
