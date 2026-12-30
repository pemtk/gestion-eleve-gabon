import { useState } from 'react';
import { Linking } from 'react-native';
import { api, API_URL } from '@/lib/api';

/** Ouvre une pièce jointe par un lien signé, valable quelques minutes. */
export function useAttachment() {
  const [error, setError] = useState<string | null>(null);
  const open = async (fileId: string) => {
    setError(null);
    try {
      const { url } = await api.get<{ url: string }>(`/files/${fileId}/url`);
      await Linking.openURL(new URL(url, API_URL).toString());
    } catch {
      setError('Le document n’a pas pu être ouvert. Vérifiez votre réseau et réessayez.');
    }
  };
  return { open, error };
}
