import { Form } from 'react-router';
import type { StaffMember } from '@sge/shared';
import { Button, Section, Tag, toneOf } from '~/components/ui';
import { useManualCodes } from '~/lib/manual-codes';

const HELP: Record<StaffMember['portal'], string> = {
  Fermé:
    'Cette personne pourra consulter ses contrats, ses présences et ses bulletins, et demander un congé. Son numéro de téléphone lui sert d’identifiant.',
  'Invitation envoyée':
    'Un SMS est parti. Cette personne active son compte à sa première connexion.',
  Ouvert: 'Cette personne consulte son dossier et peut demander un congé.',
};

/** Accès de la personne à « Mon dossier » : ouvrir, relancer l'invitation ou fermer. */
export function PortalSection({ member }: { member: StaffMember }) {
  const manualCodes = useManualCodes();
  const help =
    manualCodes && member.portal === 'Invitation envoyée'
      ? 'Remettez un code à cette personne depuis la page « Codes d’activation » : il ouvre son premier accès.'
      : HELP[member.portal];
  const step = (intent: string, label: string, primary = false) => (
    <Form method="post">
      <input type="hidden" name="intent" value={intent} />
      <Button type="submit" variant={primary ? 'primary' : 'secondary'}>
        {label}
      </Button>
    </Form>
  );
  return (
    <Section>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="min-w-[240px] flex-1">
          <h2 className="flex flex-wrap items-center gap-2.5 text-[21px]">
            Accès à « Mon dossier »
            <Tag tone={toneOf(member.portal === 'Ouvert' ? 'Actif' : member.portal)}>
              {member.portal}
            </Tag>
          </h2>
          <p className="mt-1 text-[13.5px] text-neutral-700">{help}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {member.portal === 'Fermé' && step('portalOpen', 'Ouvrir l’accès', true)}
          {member.portal === 'Invitation envoyée' &&
            !manualCodes &&
            step('portalResend', 'Renvoyer le SMS')}
          {member.portal !== 'Fermé' && step('portalClose', 'Fermer l’accès')}
        </div>
      </div>
    </Section>
  );
}
