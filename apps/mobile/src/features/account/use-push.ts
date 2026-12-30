import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { disablePush, enablePush, pushEnabled, pushSupported } from '@/lib/push';

/** Réglage « Notifications push » de ce téléphone, propre au compte connecté. */
export function usePush(userId: string | undefined) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (userId) void pushEnabled(userId).then(setOn);
  }, [userId]);
  const change = useCallback(
    async (next: boolean) => {
      if (!userId) return;
      setOn(next);
      if (!next) return disablePush(userId);
      if (await enablePush(userId)) return;
      setOn(false);
      Alert.alert(
        'Notifications non activées',
        'Autorisez Scovia à envoyer des notifications dans les réglages du téléphone, puis réessayez avec du réseau.',
      );
    },
    [userId],
  );
  return { supported: pushSupported, on, change };
}
