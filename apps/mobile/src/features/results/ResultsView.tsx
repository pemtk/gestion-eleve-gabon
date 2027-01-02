import { useState } from 'react';
import { Text, View } from 'react-native';
import { formatGrade, plural, type PublishedReportCard } from '@sge/shared';
import { Card, H, Loading, Muted, Num } from '@/components/ui';
import { useApi } from '@/lib/use-api';
import { C } from '@/theme';
import { NoResults } from './components/NoResults';
import { ReportCards } from './components/ReportCards';
import { SubjectCard } from './components/SubjectCard';
import { TrimesterTabs } from './components/TrimesterTabs';
import type { TermResults } from './types';

/** Moyenne, notes par matière et bulletins : la même vue pour l'élève et pour son parent. */
export function ResultsView({
  resultsPath,
  reportCardsPath,
}: {
  resultsPath: string;
  reportCardsPath: string;
}) {
  const [asked, setAsked] = useState<string | null>(null);
  const { data, error } = useApi<TermResults>(
    `${resultsPath}${asked ? `?trimester=${asked}` : ''}`,
  );
  const { data: cards } = useApi<PublishedReportCard[]>(reportCardsPath);
  return (
    <>
      <TrimesterTabs value={asked ?? data?.trimester} onChange={setAsked} />
      {!data ? (
        <Loading error={error} />
      ) : data.average === null ? (
        <NoResults />
      ) : (
        <>
          <Card tint style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <H size={20} semi>
                Moyenne générale
              </H>
              <Muted size={12}>{plural(data.subjects.length, 'matière')} · notes publiées</Muted>
            </View>
            <Num size={40} color={C.a[800]}>
              {formatGrade(data.average)}
              <Text style={{ fontSize: 18 }}>/20</Text>
            </Num>
          </Card>
          {data.subjects.map((subject) => (
            <SubjectCard key={subject.subject} subject={subject} />
          ))}
        </>
      )}
      <ReportCards cards={cards ?? []} />
    </>
  );
}
