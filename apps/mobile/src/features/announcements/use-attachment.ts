import { useSignedDocument } from '@/lib/use-signed-document';

/** Ouvre une pièce jointe par un lien signé, valable quelques minutes. */
export function useAttachment() {
  const { open, error } = useSignedDocument();
  return { open: (fileId: string) => open(`/files/${fileId}/url`), error };
}
