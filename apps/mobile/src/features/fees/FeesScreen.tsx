import { useLocalSearchParams } from 'expo-router';

import { formatMoney, toCents, type FeeStatement } from '@sge/shared';
import { B, Card, H, Header, Loading, Muted, Num, Screen } from '@/components/ui';
import type { Kid } from '@/features/parent/types';
import { useApi } from '@/lib/use-api';
import { C } from '@/theme';
import { ChargeList } from './components/ChargeList';
import { ReceiptList } from './components/ReceiptList';

/** Scolarité d'un enfant : reste à payer, retard éventuel, frais et reçus. Le paiement se fait à l'école. */
export function FeesScreen() {
  const { kid: asked } = useLocalSearchParams<{ kid?: string }>();
  const kids = useApi<Kid[]>('/me/parent/children');
  const kid = kids.data?.find((child) => child.id === asked) ?? kids.data?.[0];
  const { data, error } = useApi<FeeStatement>(kid ? `/me/parent/children/${kid.id}/fees` : null);
  if (!kid || !data) return <Loading error={error ?? kids.error} />;
  const { balance, lines, payments } = data;
  const late = toCents(balance.overdue) > 0n;
  return (
    <Screen gap={18}>
      <Header title={`Scolarité · ${kid.name}`} sub={`${kid.className} · ${kid.school}`} />
      {!lines.length && !payments.length ? (
        <Card>
          <B color={C.n[700]}>L’école n’a pas encore enregistré de frais pour cet enfant.</B>
        </Card>
      ) : (
        <>
          <Card tint style={{ gap: 4 }}>
            <H size={20} semi>
              {toCents(balance.left) > 0n ? 'Reste à payer' : 'Tout est réglé'}
            </H>
            <Num size={36} color={C.a[800]}>
              {formatMoney(balance.left)}
            </Num>
            {late && (
              <B size={13.5} color={C.a[800]}>
                Dont {formatMoney(balance.overdue)} en retard.
              </B>
            )}
            <Muted size={12.5}>
              {formatMoney(balance.paid)} payés sur {formatMoney(balance.due)}. Le paiement se fait
              auprès de l’école.
            </Muted>
          </Card>
          {lines.length > 0 && <ChargeList lines={lines} />}
          <ReceiptList payments={payments} />
        </>
      )}
    </Screen>
  );
}
