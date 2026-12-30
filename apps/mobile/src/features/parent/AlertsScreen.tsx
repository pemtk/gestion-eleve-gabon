import { View } from 'react-native';
import { Icon } from '@/components/icon';
import { B, Card, H, Hairline, Loading, Muted, Screen, Toggle } from '@/components/ui';
import { useApi } from '@/lib/use-api';
import { useSession } from '@/lib/session';
import { C } from '@/theme';

/** Alertes du parent (absences, retards, notes) et leurs réglages. */
export function AlertsScreen() {
  const { send } = useSession();
  const { data, error, setData } = useApi<{
    alerts: { id: string; icon: string; text: string; when: string; hot: boolean }[];
    prefs: { id: string; label: string; on: boolean }[];
  }>('/me/parent/alerts');
  if (!data) return <Loading error={error} />;
  const toggle = async (id: string) => {
    const prefs = data.prefs.map((p) => (p.id === id ? { ...p, on: !p.on } : p));
    setData({ ...data, prefs });
    try {
      await send(
        'PUT',
        '/me/parent/alert-prefs',
        prefs.map(({ id, on }) => ({ id, on })),
        'Réglages des alertes',
      );
    } catch {
      setData(data);
    }
  };
  return (
    <Screen gap={18}>
      <H size={34}>Alertes</H>
      {!data.alerts.length && <B color={C.n[700]}>Aucune alerte pour l’instant.</B>}
      {data.alerts.map((a) => (
        <Card key={a.id} tint={a.hot} style={{ flexDirection: 'row', gap: 12 }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: C.a[400],
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={a.icon} size={18} color={C.a[700]} />
          </View>
          <View style={{ flex: 1 }}>
            <B size={14.5}>{a.text}</B>
            <Muted size={12}>{a.when}</Muted>
          </View>
        </Card>
      ))}
      <View>
        <H size={22} semi style={{ marginBottom: 4 }}>
          Me prévenir quand…
        </H>
        {data.prefs.map((p) => (
          <View key={p.id}>
            <Hairline />
            <Toggle label={p.label} value={p.on} onChange={() => void toggle(p.id)} />
          </View>
        ))}
      </View>
    </Screen>
  );
}
