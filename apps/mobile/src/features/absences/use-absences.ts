import { useState } from 'react';
import type { ChildAbsence } from '@sge/shared';
import type { Kid } from '@/features/parent/types';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';

/** Absences d'un enfant et envoi du motif à l'école, même hors ligne. */
export function useAbsences(kid: Kid | undefined) {
  const { send } = useSession();
  const path = kid ? `/me/parent/children/${kid.id}/absences` : null;
  const { data, error, setData } = useApi<ChildAbsence[]>(path);
  const [note, setNote] = useState<string | null>(null);
  const explain = async (date: string, reason: string, detail: string) => {
    const { queued } = await send(
      'POST',
      `${path}/${date}/reason`,
      { reason, note: detail },
      `Motif d’absence · ${kid?.name}`,
    );
    setData(
      (data ?? []).map((day) => (day.date === date ? { ...day, reason, note: detail } : day)),
    );
    setNote(
      queued
        ? 'Motif gardé sur le téléphone ; il partira au retour du réseau.'
        : 'Motif envoyé. L’école vous répondra dans l’application.',
    );
  };
  return { data, error, note, explain };
}
