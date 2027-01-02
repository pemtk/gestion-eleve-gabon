import { View } from 'react-native';
import { formatMoney, longDate, toCents, type ChargeStatus } from '@sge/shared';
import { B, H, Muted } from '@/components/ui';
import { C } from '@/theme';

/** Frais de l'enfant, du plus ancien au plus récent, avec ce qui reste à payer sur chacun. */
export function ChargeList({ lines }: { lines: ChargeStatus[] }) {
  return (
    <View>
      <H size={22} semi style={{ marginBottom: 6 }}>
        Frais
      </H>
      {lines.map((line) => (
        <View
          key={line.feeId}
          style={{
            flexDirection: 'row',
            gap: 12,
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderBottomColor: C.divider,
          }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <B>{line.label}</B>
            <Muted size={12.5}>Avant le {longDate(new Date(`${line.dueOn}T12:00:00`))}</Muted>
            {toCents(line.discount) > 0n && (
              <Muted size={12.5}>Réduction de {formatMoney(line.discount)}</Muted>
            )}
          </View>
          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <B>{formatMoney(line.net)}</B>
            <B size={12.5} color={line.state === 'En retard' ? C.a[800] : C.n[700]}>
              {line.state === 'Payé' || line.left === line.net
                ? line.state
                : `reste ${formatMoney(line.left)}`}
            </B>
          </View>
        </View>
      ))}
    </View>
  );
}
