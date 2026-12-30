import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import type { Role, SessionUser } from '@sge/shared';
import { api, getRefreshToken, onSession, setTokens } from './api';
import {
  adoptLegacyOutbox,
  useOutbox,
  type FailedAction,
  type QueuedAction,
  type SendAction,
} from './use-outbox';
import { local, secure } from './storage';
import { startPush, unregisterPush } from './push';

interface Ctx {
  ready: boolean;
  user: SessionUser | null;
  signIn: (token: string, refreshToken: string, user: SessionUser) => Promise<void>;
  signOut: () => Promise<void>;
  /** Pas de réseau, ou serveur injoignable ; l'application réessaie seule. */
  offline: boolean;
  /** Réessaie tout de suite de joindre le serveur, puis envoie les actions en attente. */
  retryNow: () => Promise<void>;
  pending: number;
  /** Actions gardées sur le téléphone, qui partiront dès que le réseau le permet. */
  queued: QueuedAction[];
  /** Actions en échec de synchronisation : ni perdues ni renvoyées sans accord. */
  failed: FailedAction[];
  /** Remet l'action dans la file d'envoi (elle repart dès que le réseau le permet). */
  retryFailed: (id: string) => void;
  /** Abandonne définitivement l'action en échec. */
  dropFailed: (id: string) => void;
  /** Envoie une action ; hors ligne elle est gardée sur le téléphone puis rejouée au retour du réseau. */
  send: SendAction;
}

const SessionContext = createContext<Ctx | null>(null);
export const useSession = () => {
  const c = useContext(SessionContext);
  if (!c) throw new Error('useSession hors du SessionProvider');
  return c;
};

export const HOME: Record<string, string> = {
  eleve: '/eleve',
  parent: '/parent',
  enseignant: '/prof',
};
export const ROLE_PREFIX: Record<string, string> = HOME;

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const outbox = useOutbox(user?.id ?? null);
  const router = useRouter();

  useEffect(() => {
    void (async () => {
      try {
        const [t, r, u] = await Promise.all([
          secure.get('sge.token'),
          secure.get('sge.refresh'),
          local.getItem('sge.user'),
        ]);
        if (t && r && u) {
          setTokens(t, r);
          const saved = JSON.parse(u) as SessionUser;
          await adoptLegacyOutbox(saved.id);
          setUser(saved);
          void startPush(saved.id);
        }
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const signIn = useCallback(async (token: string, refresh: string, u: SessionUser) => {
    setTokens(token, refresh);
    setUser(u);
    void startPush(u.id);
    await Promise.all([
      secure.set('sge.token', token),
      secure.set('sge.refresh', refresh),
      local.setItem('sge.user', JSON.stringify(u)),
    ]);
  }, []);

  const clear = useCallback(async () => {
    setTokens(null, null);
    setUser(null);
    await Promise.all([
      secure.del('sge.token'),
      secure.del('sge.refresh'),
      local.removeItem('sge.user'),
    ]);
    router.replace('/login');
  }, [router]);

  /** Déconnexion volontaire : le jeton de renouvellement est révoqué côté serveur (au mieux : sans réseau, il expirera seul). */
  const signOut = useCallback(async () => {
    const refresh = getRefreshToken();
    await unregisterPush();
    if (refresh) await api.post('/auth/logout', { refreshToken: refresh }).catch(() => undefined);
    await clear();
  }, [clear]);

  // Renouvellement silencieux : les nouveaux jetons sont gardés ; une session perdue (révoquée, expirée) renvoie à la connexion.
  useEffect(() => {
    onSession({
      tokens: (a, r) => {
        void Promise.all([secure.set('sge.token', a), secure.set('sge.refresh', r)]);
      },
      expired: () => {
        void clear();
      },
    });
  }, [clear]);

  const value = useMemo(
    () => ({ ready, user, signIn, signOut, ...outbox }),
    [ready, user, signIn, signOut, outbox],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export type { FailedAction, QueuedAction, Role };
export { api };
