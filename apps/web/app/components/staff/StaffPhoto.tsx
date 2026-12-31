import { initials } from '@sge/shared';
import { Avatar } from '~/components/ui';

/** Photo d'une personne, ou ses initiales si elle n'en a pas. */
export function StaffPhoto({
  person,
  size,
}: {
  person: { firstName: string; lastName: string; photoFileId: string | null };
  size?: number;
}) {
  const name = `${person.firstName} ${person.lastName}`.trim();
  return (
    <Avatar
      initials={initials(name)}
      size={size}
      src={person.photoFileId ? `/fichiers/${person.photoFileId}` : undefined}
    />
  );
}
