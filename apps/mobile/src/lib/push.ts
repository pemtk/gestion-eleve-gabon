import { Platform } from 'react-native';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { api } from './api';
import { local } from './storage';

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

/** Le navigateur et les simulateurs ne reçoivent pas de push : le réglage n'y est pas affiché. */
export const pushSupported = Platform.OS !== 'web' && Device.isDevice;

/** Choix gardé par compte sur ce téléphone ; les notifications sont actives par défaut. */
const offKey = (userId: string) => `sge.push-off.${userId}`;
export const pushEnabled = async (userId: string) => !(await local.getItem(offKey(userId)));

/** À l'ouverture de la session : respecte le choix fait dans « Mon compte ». */
export async function startPush(userId: string) {
  if (await pushEnabled(userId)) await registerPush();
}

/** Active les notifications ; `false` si le téléphone les refuse ou si l'enregistrement échoue. */
export async function enablePush(userId: string): Promise<boolean> {
  const done = await registerPush();
  if (done) await local.removeItem(offKey(userId));
  return done;
}

export async function disablePush(userId: string) {
  await local.setItem(offKey(userId), '1');
  await unregisterPush();
}

/** Demande la permission puis enregistre le jeton auprès de l'API. Sans effet hors appareil physique. */
async function registerPush(): Promise<boolean> {
  const Notifications = await expoNotifications();
  if (!Notifications || !Device.isDevice) return false;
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
    if (!granted) return false;
    // Requis sur build natif (dev/prod) : rempli par `eas init` dans extra.eas.projectId.
    const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)
      ?.eas?.projectId;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    if (token === registeredToken) return true;
    await api.post('/me/push-token', { token, platform: Platform.OS });
    registeredToken = token;
    return true;
  } catch {
    // Pas de projet EAS configuré ou plateforme sans push : on reste silencieux.
    return false;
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
