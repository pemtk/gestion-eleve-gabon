import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { ApiError, NetworkError, request, serverReachable } from './api';
import {
  EMPTY_OUTBOX,
  loadOutbox,
  removeFromOutbox,
  saveOutbox,
  type Outbox,
  type QueuedAction,
} from './outbox-storage';

export { adoptLegacyOutbox, type FailedAction, type QueuedAction } from './outbox-storage';

export type SendAction = <T = unknown>(
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  hint?: string,
) => Promise<{ queued: boolean; data?: T }>;

const RETRY_EVERY_MS = 10_000;
/** Réponses passagères (surcharge, redémarrage du serveur) : l'action reste en file et repart plus tard. */
const TEMPORARY = new Set([401, 429, 502, 503, 504]);

/**
 * File d'envoi hors ligne du compte connecté : garde les actions sur le téléphone, vérifie seule le retour du réseau
 * et les rejoue dans l'ordre. Chaque compte a sa propre file ; elle l'attend jusqu'à sa prochaine connexion.
 */
export function useOutbox(userId: string | null) {
  const [offline, setOffline] = useState(false);
  const [outbox, setOutbox] = useState<Outbox>(EMPTY_OUTBOX);
  const current = useRef<{ userId: string | null; outbox: Outbox }>({
    userId: null,
    outbox: EMPTY_OUTBOX,
  });
  const flushing = useRef(false);

  const update = useCallback((change: (outbox: Outbox) => Outbox) => {
    const owner = current.current.userId;
    if (!owner) return;
    const next = change(current.current.outbox);
    current.current.outbox = next;
    setOutbox(next);
    void saveOutbox(owner, next);
  }, []);

  /** Rejoue la file, une action à la fois ; s'arrête si le réseau retombe ou si le compte change. */
  const flush = useCallback(async () => {
    const owner = current.current.userId;
    if (flushing.current || !owner) return;
    flushing.current = true;
    try {
      while (current.current.userId === owner && current.current.outbox.queued.length) {
        const action = current.current.outbox.queued[0]!;
        const rejection = await replay(action);
        if (rejection === 'offline') return setOffline(true);
        if (rejection === 'later') return;
        if (current.current.userId !== owner) {
          // Le compte a changé pendant l'envoi : l'action est partie, on la retire de la file de son auteur.
          if (!rejection) await removeFromOutbox(owner, action.id);
          return;
        }
        // Erreur métier (conflit, droits, données) : l'action attend une décision de l'utilisateur, jamais abandonnée en silence.
        update((o) => ({
          queued: o.queued.filter((x) => x.id !== action.id),
          failed: rejection ? [...o.failed, { ...action, ...rejection }] : o.failed,
        }));
      }
    } finally {
      flushing.current = false;
    }
  }, [update]);

  const retryNow = useCallback(async () => {
    if (!(await serverReachable())) return;
    setOffline(false);
    await flush();
  }, [flush]);

  // Changement de compte : la file affichée est celle de la personne connectée.
  useEffect(() => {
    current.current = { userId: null, outbox: EMPTY_OUTBOX };
    setOutbox(EMPTY_OUTBOX);
    if (!userId) return;
    let alive = true;
    void loadOutbox(userId)
      .catch(() => EMPTY_OUTBOX)
      .then((saved) => {
        if (!alive) return;
        current.current = { userId, outbox: saved };
        setOutbox(saved);
        void flush();
      });
    return () => {
      alive = false;
    };
  }, [userId, flush]);

  // Tant qu'il reste quelque chose à faire, on réessaie : toutes les 10 s, et dès que l'application revient au premier plan.
  const waiting = offline || outbox.queued.length > 0;
  useEffect(() => {
    if (!userId || !waiting) return;
    const timer = setInterval(() => void retryNow(), RETRY_EVERY_MS);
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') void retryNow();
    });
    return () => {
      clearInterval(timer);
      foreground.remove();
    };
  }, [userId, waiting, retryNow]);

  const send = useCallback<SendAction>(
    async (method, path, body, hint) => {
      const enqueue = () => {
        // Jamais annoncer « gardé » une action qu'aucune file ne peut recevoir (file du compte pas encore lue).
        if (!current.current.userId) throw new NetworkError('Pas de réseau. Réessayez.');
        const action = { id: `${Date.now()}-${Math.random()}`, method, path, body, hint };
        update((o) => ({ ...o, queued: [...o.queued, action] }));
        return { queued: true as const };
      };
      if (offline) return enqueue();
      try {
        return { queued: false, data: (await request(method, path, body)) as never };
      } catch (e) {
        if (!(e instanceof NetworkError)) throw e;
        setOffline(true);
        return enqueue();
      }
    },
    [offline, update],
  );

  const retryFailed = useCallback(
    (id: string) => {
      update((o) => {
        const action = o.failed.find((x) => x.id === id);
        if (!action) return o;
        const { message: _message, ...queued } = action;
        return { queued: [...o.queued, queued], failed: o.failed.filter((x) => x.id !== id) };
      });
      if (!offline) void flush();
    },
    [update, offline, flush],
  );
  const dropFailed = useCallback(
    (id: string) => update((o) => ({ ...o, failed: o.failed.filter((x) => x.id !== id) })),
    [update],
  );

  return useMemo(
    () => ({
      offline,
      retryNow,
      pending: outbox.queued.length,
      queued: outbox.queued,
      failed: outbox.failed,
      retryFailed,
      dropFailed,
      send,
    }),
    [offline, retryNow, outbox, retryFailed, dropFailed, send],
  );
}

/** Envoie une action : `null` si le serveur l'a acceptée, sinon la raison. */
async function replay(
  action: QueuedAction,
): Promise<null | 'offline' | 'later' | { message: string }> {
  try {
    await request(action.method, action.path, action.body);
    return null;
  } catch (e) {
    if (e instanceof NetworkError) return 'offline';
    if (e instanceof ApiError && TEMPORARY.has(e.status)) return 'later';
    return { message: e instanceof ApiError ? e.message : 'Erreur inconnue.' };
  }
}
