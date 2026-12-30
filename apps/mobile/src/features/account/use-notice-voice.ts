import { useCallback, useEffect, useState } from 'react';
import type { NoticeKind, NoticeLocale } from '@sge/shared';
import { playNotice, stopVoice } from '@/lib/voice';

/** Écoute d'une notification : une seule lecture à la fois, arrêt au second toucher ou en quittant l'écran. */
export function useNoticeVoice(locale: NoticeLocale) {
  const [playingId, setPlayingId] = useState<string | null>(null);

  useEffect(
    () => () => {
      void stopVoice();
    },
    [],
  );

  const toggle = useCallback(
    (id: string, kind: NoticeKind | null, text: string) => {
      if (playingId === id) {
        void stopVoice();
        setPlayingId(null);
        return;
      }
      setPlayingId(id);
      void playNotice(kind, text, locale, () =>
        setPlayingId((current) => (current === id ? null : current)),
      ).then((started) => {
        if (!started) setPlayingId(null);
      });
    },
    [playingId, locale],
  );

  return { playingId, toggle };
}
