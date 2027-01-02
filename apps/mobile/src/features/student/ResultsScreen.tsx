import { H, Screen } from '@/components/ui';
import { ResultsView } from '@/features/results';

/** Résultats de l'élève par trimestre et par matière, et ses bulletins. */
export function ResultsScreen() {
  return (
    <Screen gap={16}>
      <H size={34}>Mes résultats</H>
      <ResultsView resultsPath="/me/student/results" reportCardsPath="/me/report-cards" />
    </Screen>
  );
}
