import { useCallback, useEffect, useState } from 'react';
import type { NoticeLocale } from '@sge/shared';
import { api } from '@/lib/api';

/**
 * Langue des notifications de l'utilisateur (français ou sango), synchronisée avec le profil.
 * Les notifications déjà reçues gardent leur texte d'origine : la préférence vaut pour les suivantes.
 */
export function useLocale() {
  const [locale, setLocaleState] = useState<NoticeLocale>('fr');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api
      .get<{ locale?: NoticeLocale }>('/me/profile')
      .then((p) => {
        if (alive && p.locale) setLocaleState(p.locale);
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const setLocale = useCallback(async (next: NoticeLocale) => {
    setLocaleState(next);
    try {
      await api.put('/me/locale', { locale: next });
    } catch {
      setLocaleState('fr');
    }
  }, []);

  return { locale, setLocale, loading };
}
