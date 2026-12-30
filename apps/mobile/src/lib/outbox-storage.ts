import { local } from './storage';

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
export interface Outbox {
  queued: QueuedAction[];
  failed: FailedAction[];
}
export const EMPTY_OUTBOX: Outbox = { queued: [], failed: [] };

const LEGACY_QUEUE = 'sge.outbox';
const LEGACY_FAILED = 'sge.outbox-failed';
/** Une file par compte : sur un téléphone partagé, les actions d'une personne ne partent jamais sous le nom d'une autre. */
const keyOf = (userId: string) => `sge.outbox.${userId}`;

export async function loadOutbox(userId: string): Promise<Outbox> {
  const saved = await local.getItem(keyOf(userId));
  return saved ? (JSON.parse(saved) as Outbox) : EMPTY_OUTBOX;
}

export const saveOutbox = (userId: string, outbox: Outbox) =>
  local.setItem(keyOf(userId), JSON.stringify(outbox));

export async function removeFromOutbox(userId: string, actionId: string): Promise<void> {
  const own = await loadOutbox(userId);
  await saveOutbox(userId, { ...own, queued: own.queued.filter((a) => a.id !== actionId) });
}

/** Ancienne file commune (versions précédentes) : confiée au compte resté connecté sur ce téléphone. */
export async function adoptLegacyOutbox(userId: string): Promise<void> {
  const [queued, failed] = await Promise.all([
    local.getItem(LEGACY_QUEUE),
    local.getItem(LEGACY_FAILED),
  ]);
  if (!queued && !failed) return;
  const own = await loadOutbox(userId);
  await saveOutbox(userId, {
    queued: [...(queued ? JSON.parse(queued) : []), ...own.queued],
    failed: [...(failed ? JSON.parse(failed) : []), ...own.failed],
  });
  await Promise.all([local.removeItem(LEGACY_QUEUE), local.removeItem(LEGACY_FAILED)]);
}
