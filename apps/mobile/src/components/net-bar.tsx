import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { C } from '@/theme';
import { useSession } from '@/lib/session';
import { B } from './ui';
import { Icon } from './icon';

/** Indicateur réseau et file d'attente : le hors-ligne et les échecs de synchronisation se voient toujours. */
export function NetBar() {
  const { offline, retryNow, pending, failed } = useSession();
  const router = useRouter();
  return (
    <View style={{ backgroundColor: C.bg }}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'flex-end',
          paddingHorizontal: 20,
          paddingTop: 6,
        }}
      >
        <Pressable
          onPress={() => void retryNow()}
          disabled={!offline}
          accessibilityRole="button"
          accessibilityLabel={offline ? 'Hors ligne : réessayer maintenant' : 'En ligne'}
          hitSlop={8}
          style={{ flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: 32 }}
        >
          <Icon
            name={offline ? 'wifi-off' : 'wifi'}
            size={15}
            color={offline ? C.a[800] : C.n[700]}
          />
          <B size={12} color={offline ? C.a[800] : C.n[700]}>
            {offline ? 'Hors ligne' : 'En ligne'}
          </B>
        </Pressable>
      </View>
      {failed.length > 0 && (
        <Pressable
          onPress={() => router.push('/file-attente')}
          accessibilityRole="button"
          accessibilityLabel="Voir les actions en échec de synchronisation"
          style={{
            marginHorizontal: 14,
            marginBottom: 6,
            padding: 10,
            borderRadius: 7,
            backgroundColor: C.a[200],
            borderWidth: 1,
            borderColor: C.a[400],
            flexDirection: 'row',
            gap: 10,
            alignItems: 'center',
          }}
        >
          <Icon name="triangle-alert" size={17} color={C.a[900]} />
          <B size={12.5} color={C.a[900]} style={{ flex: 1 }}>
            {failed.length > 1
              ? `${failed.length} actions n’ont pas pu être synchronisées.`
              : 'Une action n’a pas pu être synchronisée.'}
          </B>
          <B size={12.5} semi color={C.a[900]}>
            Régler
          </B>
        </Pressable>
      )}
      {(offline || pending > 0) && (
        <View
          accessibilityLiveRegion="polite"
          style={{
            marginHorizontal: 14,
            marginBottom: 6,
            padding: 10,
            borderRadius: 7,
            backgroundColor: C.a[100],
            borderWidth: 1,
            borderColor: C.a[300],
            flexDirection: 'row',
            gap: 10,
            alignItems: 'center',
          }}
        >
          <Icon name="cloud-off" size={17} color={C.a[800]} />
          <B size={12.5} color={C.a[800]} style={{ flex: 1 }}>
            {offline
              ? 'Hors ligne. Vos actions sont gardées et partiront dès le retour du réseau.'
              : 'Synchronisation en cours…'}
          </B>
          <B size={12.5} semi color={C.a[800]}>
            {pending} en attente
          </B>
        </View>
      )}
    </View>
  );
}
