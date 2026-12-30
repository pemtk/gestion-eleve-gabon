import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { SectionTitle } from '@/components/ui';
import { useApi } from '@/lib/use-api';
import { useRolePrefix } from '@/lib/use-role-prefix';
import type { Announcement } from '../types';
import { AnnouncementCard } from './AnnouncementCard';

const SHOWN = 2;

/** Accueil : les dernières annonces reçues. Rien n'est affiché tant qu'il n'y en a pas. */
export function LatestAnnouncements() {
  const router = useRouter();
  const prefix = useRolePrefix();
  const { data } = useApi<Announcement[]>('/me/announcements');
  const received = (data ?? []).filter((a) => !a.mine).slice(0, SHOWN);
  if (!received.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle
        title="Annonces"
        action="Toutes les annonces"
        onAction={() => router.push(`${prefix}/annonces` as '/')}
      />
      {received.map((a) => (
        <AnnouncementCard key={a.id} item={a} short />
      ))}
    </View>
  );
}
