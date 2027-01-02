import { useState } from 'react';
import { Linking } from 'react-native';
import { api, API_URL } from '@/lib/api';

/** Ouvre le PDF d'un bulletin par un lien signé, valable quelques minutes. */
export function useReportCard() {
  const [error, setError] = useState<string | null>(null);
  const open = async (id: string) => {
    setError(null);
    try {
      const { url } = await api.get<{ url: string }>(`/me/report-cards/${id}/url`);
      await Linking.openURL(new URL(url, API_URL).toString());
    } catch {
      setError('Le bulletin n’a pas pu être ouvert. Vérifiez votre réseau et réessayez.');
    }
  };
  return { open, error };
}
