import { View } from 'react-native';
import { Icon } from '@/components/icon';
import { B, Btn, Card, H, Muted } from '@/components/ui';
import { C } from '@/theme';
import type { Announcement } from '../types';

/** Une annonce : auteur, date, texte et pièce jointe. `short` limite le texte à trois lignes (accueil). */
export function AnnouncementCard({
  item,
  short,
  onOpenFile,
}: {
  item: Announcement;
  short?: boolean;
  onOpenFile?: (fileId: string) => void;
}) {
  return (
    <Card style={{ flexDirection: 'row', gap: 12 }}>
      <Icon name="megaphone" size={20} color={C.a[700]} />
      <View style={{ flex: 1, gap: 2 }}>
        <Muted size={12}>
          {[item.mine ? 'Envoyée par vous' : item.from, item.target, item.when]
            .filter(Boolean)
            .join(' · ')}
        </Muted>
        {!!item.title && (
          <H size={19} semi>
            {item.title}
          </H>
        )}
        <B size={14.5} numberOfLines={short ? 3 : undefined}>
          {item.message}
        </B>
        {item.attachment && onOpenFile && (
          <Btn
            variant="link"
            icon="paperclip"
            label={item.attachment.name}
            onPress={() => onOpenFile(item.attachment!.id)}
          />
        )}
      </View>
    </Card>
  );
}
