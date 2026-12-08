import { View } from 'react-native';
import { Icon } from '@/components/icon';
import { B, Btn, Card, H, Header, Muted, Screen } from '@/components/ui';
import { useSession, type QueuedAction } from '@/lib/session';
import { C } from '@/theme';

const LABELS: [RegExp, string][] = [
  [/\/attendance/, 'Appel'],
  [/\/tasks\/[^/]+\/complete/, 'Tâche terminée'],
  [/\/tasks/, 'Nouvelle tâche'],
  [/\/messages/, 'Message'],
  [/\/grades/, 'Notes'],
  [/\/announcements/, 'Annonce'],
];

/** Libellé lisible d'une action en file d'attente : le hint fourni à l'envoi, sinon déduit du chemin. */
const labelOf = (a: QueuedAction) =>
  a.hint ?? LABELS.find(([re]) => re.test(a.path))?.[1] ?? `${a.method} ${a.path}`;

/** File d'attente hors ligne : ce qui partira au retour du réseau, et ce qui a été refusé par le serveur. */
export function OutboxScreen() {
  const { queued, failed, retryFailed, dropFailed } = useSession();
  return (
    <Screen gap={18}>
      <Header title="File d’attente" />
      {failed.length > 0 && (
        <View style={{ gap: 10 }}>
          <Muted size={13} style={{ textTransform: 'uppercase', letterSpacing: 1 }}>
            À régler ({failed.length})
          </Muted>
          {failed.map((a) => (
            <Card key={a.id} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <Icon name="triangle-alert" size={18} color={C.a[800]} />
                <B semi style={{ flex: 1 }}>
                  {labelOf(a)}
                </B>
              </View>
              <Muted size={13}>{a.message}</Muted>
              <Muted size={12} italic>
                Le serveur a refusé l’envoi : renvoyez-la si la situation a changé, ou
                abandonnez-la.
              </Muted>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Btn
                  label="Renvoyer"
                  variant="secondary"
                  onPress={() => retryFailed(a.id)}
                  style={{ flex: 1 }}
                />
                <Btn
                  label="Abandonner"
                  variant="link"
                  onPress={() => dropFailed(a.id)}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          ))}
        </View>
      )}
      {queued.length > 0 && (
        <View style={{ gap: 10 }}>
          <Muted size={13} style={{ textTransform: 'uppercase', letterSpacing: 1 }}>
            Partiront au retour du réseau ({queued.length})
          </Muted>
          {queued.map((a) => (
            <View
              key={a.id}
              style={{
                flexDirection: 'row',
                gap: 10,
                alignItems: 'center',
                paddingVertical: 10,
                borderTopWidth: 1,
                borderTopColor: C.divider,
              }}
            >
              <Icon name="clock" size={16} color={C.n[600]} />
              <B style={{ flex: 1 }}>{labelOf(a)}</B>
              <Muted size={12.5}>en attente</Muted>
            </View>
          ))}
        </View>
      )}
      {failed.length === 0 && queued.length === 0 && (
        <View style={{ alignItems: 'center', gap: 12, paddingTop: 40 }}>
          <View
            style={{
              width: 84,
              height: 84,
              borderRadius: 42,
              borderWidth: 1.5,
              borderColor: C.a[400],
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="check" size={36} color={C.a[700]} />
          </View>
          <H size={26}>Tout est synchronisé</H>
          <Muted style={{ textAlign: 'center', maxWidth: 300 }}>
            Les actions faites hors ligne ont toutes été envoyées au serveur.
          </Muted>
        </View>
      )}
    </Screen>
  );
}
