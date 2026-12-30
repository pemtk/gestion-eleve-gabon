import { B, Header, Loading, Screen } from '@/components/ui';
import { useApi } from '@/lib/use-api';
import { C } from '@/theme';
import { AnnouncementCard } from './components/AnnouncementCard';
import type { Announcement } from './types';
import { useAttachment } from './use-attachment';

/** Annonces de l'école et des enseignants, avec leurs pièces jointes. */
export function AnnouncementsScreen() {
  const { data, error } = useApi<Announcement[]>('/me/announcements');
  const attachment = useAttachment();
  if (!data) return <Loading error={error} />;
  return (
    <Screen gap={12}>
      <Header title="Annonces" />
      {!data.length && <B color={C.n[700]}>Aucune annonce pour l’instant.</B>}
      {attachment.error && <B color={C.a[800]}>{attachment.error}</B>}
      {data.map((a) => (
        <AnnouncementCard key={a.id} item={a} onOpenFile={(id) => void attachment.open(id)} />
      ))}
    </Screen>
  );
}
