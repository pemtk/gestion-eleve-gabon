import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'expo-router';
import type { Role, SessionUser } from '@sge/shared';
import { api, ApiError, getRefreshToken, NetworkError, onSession, request, setTokens } from './api';
import { local, secure } from './storage';
import { registerPush, unregisterPush } from './push';

export interface QueuedAction {
  id: string;
  method: string;
  path: string;
  body?: unknown;
  /** Libellé lisible de l'action (ex. « Appel du 10 nov. »), affiché en cas d'échec. */
  hint?: string;
}
/** Action rejetée par le serveur à la synchronisation (conflit, droits, données invalides) : gardée jusqu'à décision de l'utilisateur. */
export interface FailedAction extends QueuedAction {
  message: string;
}
interface Ctx {
  ready: boolean;
  user: SessionUser | null;
  signIn: (token: string, refreshToken: string, user: SessionUser) => Promise<void>;
  signOut: () => Promise<void>;
  /** Mode hors ligne : réel (échec réseau) ou simulé depuis la barre d'état (démo). */
  offline: boolean;
  setOffline: (v: boolean) => void;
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
  send: <T = unknown>(
    method: 'POST' | 'PUT',
    path: string,
    body?: unknown,
    hint?: string,
  ) => Promise<{ queued: boolean; data?: T }>;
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
const QUEUE_KEY = 'sge.outbox';
const FAILED_KEY = 'sge.outbox-failed';

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [offline, setOffline] = useState(false);
  const [queue, setQueue] = useState<QueuedAction[]>([]);
  const [failed, setFailed] = useState<FailedAction[]>([]);
  const queueRef = useRef<QueuedAction[]>([]);
  const failedRef = useRef<FailedAction[]>([]);
  const router = useRouter();

  const persist = useCallback((q: QueuedAction[]) => {
    queueRef.current = q;
    setQueue(q);
    void local.setItem(QUEUE_KEY, JSON.stringify(q));
  }, []);
  const persistFailed = useCallback((f: FailedAction[]) => {
    failedRef.current = f;
    setFailed(f);
    void local.setItem(FAILED_KEY, JSON.stringify(f));
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const [t, r, u, q, f] = await Promise.all([
          secure.get('sge.token'),
          secure.get('sge.refresh'),
          local.getItem('sge.user'),
          local.getItem(QUEUE_KEY),
          local.getItem(FAILED_KEY),
        ]);
        if (t && r && u) {
          setTokens(t, r);
          setUser(JSON.parse(u));
          void registerPush();
        }
        if (q) {
          queueRef.current = JSON.parse(q);
          setQueue(queueRef.current);
        }
        if (f) {
          failedRef.current = JSON.parse(f);
          setFailed(failedRef.current);
        }
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const signIn = useCallback(async (token: string, refresh: string, u: SessionUser) => {
    setTokens(token, refresh);
    setUser(u);
    void registerPush();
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

  const flush = useCallback(async () => {
    for (const a of queueRef.current) {
      try {
        await request(a.method, a.path, a.body);
      } catch (e) {
        if (e instanceof NetworkError) return; // on réessaiera
        if (e instanceof ApiError && e.status === 401) return;
        // erreur métier (conflit, droits, données) : l'action sort de la file et attend
        // une décision de l'utilisateur — jamais abandonnée en silence.
        persist(queueRef.current.filter((x) => x.id !== a.id));
        persistFailed([
          ...failedRef.current,
          {
            ...a,
            message: e instanceof ApiError ? e.message : 'Erreur inconnue.',
          },
        ]);
        continue;
      }
      persist(queueRef.current.filter((x) => x.id !== a.id));
    }
  }, [persist, persistFailed]);

  const retryFailed = useCallback(
    (id: string) => {
      const a = failedRef.current.find((x) => x.id === id);
      if (!a) return;
      persistFailed(failedRef.current.filter((x) => x.id !== id));
      persist([...queueRef.current, a]);
      if (!offline) void flush();
    },
    [persist, persistFailed, offline, flush],
  );
  const dropFailed = useCallback(
    (id: string) => {
      persistFailed(failedRef.current.filter((x) => x.id !== id));
    },
    [persistFailed],
  );

  // Retour du réseau (ou fin de la simulation) : on rejoue la file, dans l'ordre.
  useEffect(() => {
    if (!offline && user && queue.length) void flush();
  }, [offline, user, queue.length, flush]);
  useEffect(() => {
    if (!user) return;
    const t = setInterval(() => {
      if (!offline && queueRef.current.length) void flush();
    }, 15000);
    return () => clearInterval(t);
  }, [user, offline, flush]);

  const send = useCallback<Ctx['send']>(
    async (method, path, body, hint) => {
      const enqueue = () => {
        persist([
          ...queueRef.current,
          { id: `${Date.now()}-${Math.random()}`, method, path, body, hint },
        ]);
        return { queued: true as const };
      };
      if (offline) return enqueue();
      try {
        return { queued: false, data: (await request(method, path, body)) as never };
      } catch (e) {
        if (e instanceof NetworkError) {
          setOffline(true);
          return enqueue();
        }
        throw e;
      }
    },
    [offline, persist],
  );

  const value = useMemo(
    () => ({
      ready,
      user,
      signIn,
      signOut,
      offline,
      setOffline,
      pending: queue.length,
      queued: queue,
      failed,
      retryFailed,
      dropFailed,
      send,
    }),
    [ready, user, signIn, signOut, offline, queue, failed, retryFailed, dropFailed, send],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export type { Role };
export { api };
