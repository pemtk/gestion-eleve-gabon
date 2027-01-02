import { Pressable, View } from 'react-native';
import { formatMoney, longDate, type FeePayment } from '@sge/shared';
import { Icon } from '@/components/icon';
import { B, H, Muted } from '@/components/ui';
import { useSignedDocument } from '@/lib/use-signed-document';
import { C } from '@/theme';

/** Versements reçus par l'école ; un toucher ouvre le reçu en PDF. */
export function ReceiptList({ payments }: { payments: FeePayment[] }) {
  const { open, error } = useSignedDocument();
  return (
    <View>
      <H size={22} semi style={{ marginBottom: 6 }}>
        Reçus
      </H>
      {!payments.length && <Muted>Aucun versement pour l’instant.</Muted>}
      {payments.map((payment) => (
        <Pressable
          key={payment.id}
          onPress={() => open(`/me/fee-receipts/${payment.id}/url`)}
          accessibilityRole="button"
          accessibilityLabel={`Ouvrir le reçu ${payment.receipt}`}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            minHeight: 56,
            paddingVertical: 10,
            borderBottomWidth: 1,
            borderBottomColor: C.divider,
          }}
        >
          <Icon name="file-text" size={18} color={C.a[700]} />
          <View style={{ flex: 1 }}>
            <B>{payment.receipt}</B>
            <Muted size={12.5}>
              {longDate(new Date(`${payment.paidOn}T12:00:00`))} · {payment.method}
              {payment.cancelledAt && ' · annulé par l’école'}
            </Muted>
          </View>
          <B
            style={
              payment.cancelledAt ? { textDecorationLine: 'line-through' as const } : undefined
            }
          >
            {formatMoney(payment.amount)}
          </B>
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
