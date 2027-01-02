import { useLocalSearchParams } from 'expo-router';
import { Header, Loading, Screen } from '@/components/ui';
import { ResultsView } from '@/features/results';
import { useApi } from '@/lib/use-api';
import type { Kid } from './types';

/** Résultats d'un enfant : toutes ses notes, ses moyennes et ses bulletins. */
export function ResultsScreen() {
  const { kid: asked } = useLocalSearchParams<{ kid?: string }>();
  const { data: kids, error } = useApi<Kid[]>('/me/parent/children');
  const kid = kids?.find((child) => child.id === asked) ?? kids?.[0];
  if (!kid) return <Loading error={error} />;
  return (
    <Screen gap={16}>
      <Header title={`Résultats · ${kid.name}`} sub={`${kid.className} · ${kid.school}`} />
      <ResultsView
        key={kid.id}
        resultsPath={`/me/parent/children/${kid.id}/results`}
        reportCardsPath={`/me/report-cards?studentId=${kid.id}`}
      />
    </Screen>
  );
}
