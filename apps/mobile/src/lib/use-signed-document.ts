import { useState } from 'react';
import { Linking } from 'react-native';
import { api, API_URL } from './api';

/** Ouvre un document (bulletin, reçu) par un lien signé, valable quelques minutes ; `path` est la route qui délivre ce lien. */
export function useSignedDocument() {
  const [error, setError] = useState<string | null>(null);
  const open = async (path: string) => {
    setError(null);
    try {
      const { url } = await api.get<{ url: string }>(path);
      await Linking.openURL(new URL(url, API_URL).toString());
    } catch {
      setError('Le document n’a pas pu être ouvert. Vérifiez votre réseau et réessayez.');
    }
  };
  return { open, error };
}
