import { Pressable, View } from 'react-native';
import { formatAverage, rankLabel, trimesterLabel, type PublishedReportCard } from '@sge/shared';
import { Icon } from '@/components/icon';
import { B, H, Muted, Num } from '@/components/ui';
import { useSignedDocument } from '@/lib/use-signed-document';
import { C, R } from '@/theme';

/** Bulletins publiés par l'école, du plus récent au plus ancien ; un toucher ouvre le PDF. */
export function ReportCards({ cards }: { cards: PublishedReportCard[] }) {
  const { open, error } = useSignedDocument();
  if (!cards.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <H size={22} semi>
        Bulletins
      </H>
      {cards.map((card) => (
        <Pressable
          key={card.id}
          onPress={() => open(`/me/report-cards/${card.id}/url`)}
          accessibilityRole="button"
          accessibilityLabel={`Ouvrir le bulletin, ${trimesterLabel(card.trimester)} ${card.year}`}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            padding: 14,
            minHeight: 60,
            borderWidth: 1,
            borderColor: C.a[400],
            borderRadius: R.lg,
          }}
        >
          <Icon name="file-text" size={20} color={C.a[700]} />
          <View style={{ flex: 1 }}>
            <B>{trimesterLabel(card.trimester)}</B>
            <Muted size={12}>
              {card.year} · {rankLabel(card.rank)} sur {card.ranked}
            </Muted>
          </View>
          <Num size={24}>{formatAverage(card.average)}</Num>
        </Pressable>
      ))}
      {error && (
        <B size={13.5} color={C.a[800]}>
          {error}
        </B>
      )}
    </View>
  );
}
