import { useState } from 'react';
import { Form } from 'react-router';
import { formatPhone, type TwoStepAccount } from '@sge/shared';
import { Button, Dialog, Section } from '~/components/ui';

/** Comptes à deux étapes que l'on peut débloquer si la personne a perdu son téléphone et ses codes. Rien s'il n'y en a pas. */
export function ProtectedAccounts({ accounts }: { accounts: TwoStepAccount[] }) {
  const [target, setTarget] = useState<TwoStepAccount | null>(null);
  if (!accounts.length) return null;
  return (
    <Section title="Connexion en deux étapes">
      <p className="mb-1 text-[13.5px] text-neutral-700">
        Téléphone perdu et plus de code de secours : retirez la deuxième étape, après vous être
        assuré de l’identité de la personne.
      </p>
      <ul>
        {accounts.map((account) => (
          <li
            key={account.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-divider py-3 last:border-0"
          >
            <div className="min-w-[180px] flex-1">
              <div className="text-[15px]">{account.name}</div>
              <div className="tnum text-[12.5px] text-neutral-600">
                {[account.title, formatPhone(account.phone)].filter(Boolean).join(' · ')}
              </div>
            </div>
            <Button variant="secondary" onClick={() => setTarget(account)}>
              Débloquer
            </Button>
          </li>
        ))}
      </ul>
      <Dialog
        open={!!target}
        title={`Débloquer ${target?.name ?? ''}`}
        onClose={() => setTarget(null)}
      >
        <p className="text-[14px] text-neutral-700">
          La deuxième étape sera retirée et ses appareils déconnectés. La personne se reconnecte
          avec son mot de passe, puis peut la réactiver. Ce geste est inscrit au journal.
        </p>
        <Form method="post" onSubmit={() => setTarget(null)} className="flex flex-wrap gap-2">
          <input type="hidden" name="intent" value="two-step-reset" />
          <input type="hidden" name="id" value={target?.id ?? ''} />
          <Button type="submit">Débloquer le compte</Button>
          <Button variant="secondary" onClick={() => setTarget(null)}>
            Annuler
          </Button>
        </Form>
      </Dialog>
    </Section>
  );
}
