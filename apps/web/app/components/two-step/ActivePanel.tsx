import { useState } from 'react';
import { useFetcher } from 'react-router';
import { type TwoStepStatus } from '@sge/shared';
import { Button, Dialog, Field, Input, Notice, Section, Tag } from '~/components/ui';
import { dateLabel } from '~/lib/date';
import type { SecurityResult } from '~/lib/two-step';

const ACTIONS = {
  codes: {
    title: 'Créer de nouveaux codes de secours',
    text: 'Les anciens codes ne fonctionneront plus.',
    submit: 'Créer les codes',
  },
  disable: {
    title: 'Désactiver la deuxième étape',
    text: 'Votre mot de passe ou un code reçu suffira de nouveau pour entrer.',
    submit: 'Désactiver',
  },
} as const;

/** Protection active : codes de secours restants, renouvellement et désactivation, chacun confirmé par un code. */
export function ActivePanel({ status }: { status: TwoStepStatus }) {
  const fetcher = useFetcher<SecurityResult>({ key: 'two-step-codes' });
  const [open, setOpen] = useState<keyof typeof ACTIONS | null>(null);
  const [answered, setAnswered] = useState(fetcher.data);
  // Une réponse réussie ferme la boîte de dialogue ; un refus la laisse ouverte avec son message.
  if (fetcher.data !== answered) {
    setAnswered(fetcher.data);
    if (fetcher.data && !('error' in fetcher.data)) setOpen(null);
  }
  const action = ACTIONS[open ?? 'codes'];
  const left = status.recoveryCodesLeft;
  return (
    <Section title="Connexion en deux étapes">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3 text-[14px]">
          <Tag tone="hi">Activée</Tag>
          {status.since && (
            <span className="text-neutral-700">depuis le {dateLabel(status.since)}</span>
          )}
        </div>
        {left < 3 && (
          <Notice tone="error">
            {left
              ? `Il vous reste ${left} code${left > 1 ? 's' : ''} de secours. Créez-en de nouveaux.`
              : 'Vous n’avez plus de code de secours. Créez-en de nouveaux.'}
          </Notice>
        )}
        {left >= 3 && (
          <p className="text-[14px] text-neutral-700">
            <span className="tnum">{left}</span> codes de secours disponibles, pour entrer sans
            votre téléphone.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon="key-round" onClick={() => setOpen('codes')}>
            Nouveaux codes de secours
          </Button>
          <Button variant="secondary" onClick={() => setOpen('disable')}>
            Désactiver
          </Button>
        </div>
      </div>
      <Dialog open={!!open} title={action.title} onClose={() => setOpen(null)}>
        <fetcher.Form method="post" key={open} className="flex flex-col gap-3.5">
          <input type="hidden" name="intent" value={open ?? ''} />
          <p className="text-[14px] text-neutral-700">{action.text}</p>
          <Field label="Code de votre application, ou code de secours">
            <Input name="code" autoComplete="one-time-code" maxLength={12} required />
          </Field>
          {fetcher.data && 'error' in fetcher.data && (
            <Notice tone="error">{fetcher.data.error}</Notice>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={fetcher.state !== 'idle'}>
              {action.submit}
            </Button>
            <Button variant="secondary" onClick={() => setOpen(null)}>
              Annuler
            </Button>
          </div>
        </fetcher.Form>
      </Dialog>
    </Section>
  );
}
