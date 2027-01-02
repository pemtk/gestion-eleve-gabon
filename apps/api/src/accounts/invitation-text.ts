import type { Role } from '@sge/shared';
import { SMS_LENGTH, toSmsText } from '../sms/sms-text.js';

const WEB_ROLES = new Set<Role>([
  'personnel',
  'etablissement',
  'agent',
  'partenaire',
  'admin',
]);

/**
 * Texte de l'invitation, tenu en un seul SMS (chaque SMS supplémentaire est facturé) :
 * le nom de l'établissement n'est cité que s'il reste de la place.
 */
export function invitationText(
  user: { phone: string; name: string; role: string },
  where?: string,
): string {
  const first = user.name.split(' ')[0]!.slice(0, 20);
  const how = WEB_ROLES.has(user.role as Role)
    ? `Allez sur ${process.env.WEB_URL ?? 'http://localhost:5173'}`
    : 'Installez l’application Scovia';
  const text = (place: string) =>
    toSmsText(
      `Bonjour ${first}, votre compte Scovia${place} est prêt. ${how}, choisissez « Code SMS » et entrez le ${user.phone}.`,
    );
  const full = text(where ? ` (${where})` : '');
  return full.length <= SMS_LENGTH ? full : text('');
}
