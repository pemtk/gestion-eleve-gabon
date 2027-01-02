import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { api } from './api';

/**
 * Charge une ressource à chaque affichage de l'écran. Quand l'adresse change (autre classe, autre jour), les données
 * de la précédente ne sont plus renvoyées, et une réponse arrivée en retard est ignorée.
 */
export function useApi<T>(path: string | null) {
  const [loaded, setLoaded] = useState<{ path: string | null; data: T } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(path);
  latest.current = path;
  const load = useCallback(async () => {
    if (!path) return;
    try {
      setError(null);
      const data = await api.get<T>(path);
      if (latest.current === path) setLoaded({ path, data });
    } catch (e) {
      if (latest.current === path) setError(e instanceof Error ? e.message : 'Erreur');
    } finally {
      setLoading(false);
    }
  }, [path]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const setData = useCallback((data: T) => setLoaded({ path, data }), [path]);
  return {
    data: loaded && loaded.path === path ? loaded.data : null,
    error,
    loading,
    reload: load,
    setData,
  };
}
