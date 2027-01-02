import { useState } from 'react';
import { View } from 'react-native';
import { B, Btn } from '@/components/ui';
import { useSession } from '@/lib/session';
import { C } from '@/theme';

/** Supprimer une récompense, après confirmation. */
export function RemoveReward({
  id,
  label,
  onRemoved,
}: {
  id: string;
  label: string;
  onRemoved: () => void;
}) {
  const { send } = useSession();
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const remove = async () => {
    try {
      const { queued } = await send(
        'DELETE',
        `/me/parent/rewards/${id}`,
        undefined,
        `Suppression de la récompense « ${label} »`,
      );
      if (queued) setNote('La suppression partira au retour du réseau.');
      else onRemoved();
    } catch {
      setNote('Suppression impossible pour le moment.');
    }
  };
  if (note)
    return (
      <B size={13} color={C.a[800]}>
        {note}
      </B>
    );
  if (!asking)
    return (
      <Btn variant="link" label="Supprimer cette récompense" onPress={() => setAsking(true)} />
    );
  return (
    <View style={{ flexDirection: 'row', gap: 18 }}>
      <Btn variant="link" label="Confirmer la suppression" onPress={remove} />
      <Btn variant="link" label="Garder" onPress={() => setAsking(false)} />
    </View>
  );
}
