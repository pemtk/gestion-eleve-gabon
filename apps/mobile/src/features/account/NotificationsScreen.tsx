import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import type { NoticeKind } from '@sge/shared';
import { Icon } from '@/components/icon';
import { B, Btn, Header, Muted, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { useRolePrefix } from '@/lib/use-role-prefix';
import { useLocale } from './use-locale';
import { useNoticeVoice } from './use-notice-voice';
import { C, R } from '@/theme';

/* ---------------- Notifications (§3.2) ---------------- */
export function NotificationsScreen() {
  const router = useRouter();
  const prefix = useRolePrefix();
  const { locale } = useLocale();
  const voice = useNoticeVoice(locale);
  const { data, reload } = useApi<
    {
      id: string;
      icon: string;
      text: string;
      kind: NoticeKind | null;
      when: string;
      target: string;
      read: boolean;
    }[]
  >('/notifications');
  const open = (target: string) =>
    router.push(`${prefix}${target.replace('/taches/', '/tache/')}` as '/');
  return (
    <Screen gap={12}>
      <Header
        title="Notifications"
        right={
          <Btn
            variant="link"
            label="Tout marquer comme lu"
            onPress={async () => {
              await api.post('/notifications/read-all');
              void reload();
            }}
          />
        }
      />
      {data && !data.length && <B color={C.n[700]}>Aucune notification pour l’instant.</B>}
      {(data ?? []).map((n) => (
        // Conteneur neutre (pas un bouton) : la ligne contient déjà le bouton « écouter »,
        // et un <button> dans un <button> est invalide sur le web.
        <View
          key={n.id}
          style={{
            flexDirection: 'row',
            gap: 12,
            alignItems: 'center',
            borderRadius: R.lg,
            padding: 14,
            borderWidth: 1,
            borderColor: C.divider,
            backgroundColor: n.read ? 'transparent' : C.a[100],
          }}
        >
          <Pressable
            onPress={() => open(n.target)}
            disabled={!n.target}
            accessibilityRole="button"
            accessibilityLabel={`Ouvrir : ${n.text}`}
            style={{ flex: 1, flexDirection: 'row', gap: 12, alignItems: 'center' }}
          >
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
              <Icon name={n.icon} size={18} color={C.a[700]} />
            </View>
            <View style={{ flex: 1 }}>
              <B size={14.5}>{n.text}</B>
              <Muted size={12}>{n.when}</Muted>
            </View>
          </Pressable>
          <Pressable
            onPress={() => voice.toggle(n.id, n.kind, n.text)}
            accessibilityRole="button"
            accessibilityLabel={
              voice.playingId === n.id ? 'Arrêter la lecture' : 'Écouter la notification'
            }
            hitSlop={10}
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              borderWidth: 1,
              borderColor: C.a[400],
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={voice.playingId === n.id ? 'pause' : 'play'} size={15} color={C.a[700]} />
          </Pressable>
          {!n.read && (
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent }} />
          )}
        </View>
      ))}
    </Screen>
  );
}
