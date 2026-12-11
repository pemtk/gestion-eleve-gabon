import { Platform } from 'react-native';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { api } from './api';

/**
 * Notifications push (§3.2) : le jeton Expo de l'appareil est enregistré sur le compte
 * à la connexion et retiré à la déconnexion. Import dynamique d'expo-notifications :
 * indisponible en Expo Go récent et sur le web — l'app fonctionne sans.
 */
async function expoNotifications() {
  try {
    return await import('expo-notifications');
  } catch {
    return null;
  }
}

let registeredToken: string | null = null;

/** Demande la permission puis enregistre le jeton auprès de l'API. Sans effet hors appareil physique. */
export async function registerPush() {
  const Notifications = await expoNotifications();
  if (!Notifications || !Device.isDevice) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: false,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
    const perm = await Notifications.getPermissionsAsync();
    const granted =
      perm.status === 'granted' ||
      (await Notifications.requestPermissionsAsync()).status === 'granted';
    if (!granted) return;
    // Requis sur build natif (dev/prod) : rempli par `eas init` dans extra.eas.projectId.
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)
      ?.eas?.projectId;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    if (token === registeredToken) return;
    await api.post('/me/push-token', { token, platform: Platform.OS });
    registeredToken = token;
  } catch {
    // Pas de projet EAS configuré ou plateforme sans push : on reste silencieux.
  }
}

/** Retire le jeton côté serveur (déconnexion) — tant que le jeton d'accès est encore valide. */
export async function unregisterPush() {
  if (!registeredToken) return;
  try {
    await api.del(`/me/push-token`, { token: registeredToken });
  } catch {
    // Sans réseau le jeton expirera côté serveur à la prochaine notification.
  }
  registeredToken = null;
}
