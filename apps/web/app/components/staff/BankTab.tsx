import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import { BANK_KINDS, groupNumber, type BankKind, type StaffBankDetails } from '@sge/shared';
import { Button, Field, Input, Notice, Section, Select } from '~/components/ui';
import { dayLabel } from '~/lib/date';

/** Coordonnées bancaires ou Mobile Money d'une personne, pour verser son salaire. */
export function BankTab({
  details,
  editable,
}: {
  details: StaffBankDetails | null;
  editable: boolean;
}) {
  const busy = useNavigation().state !== 'idle';
  const [kind, setKind] = useState<BankKind>(details?.kind ?? 'Compte bancaire');
  const mobile = kind === 'Mobile Money';
  return (
    <Section title="Coordonnées bancaires">
      <div className="mb-4">
        <Notice tone="info">
          Enregistrez-les seulement si vous payez cette personne par virement ou Mobile Money.
          Chaque consultation de cet onglet est tracée.
        </Notice>
      </div>
      {!details && !editable && <p className="text-[14px]">Aucune coordonnée enregistrée.</p>}
      {(details || editable) && (
        <Form method="post">
          <fieldset disabled={!editable || busy} className="flex flex-col gap-3.5">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Field label="Moyen de paiement">
                <Select
                  name="kind"
                  value={kind}
                  onChange={(event) => setKind(event.target.value as BankKind)}
                >
                  {BANK_KINDS.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </Select>
              </Field>
              <Field label={mobile ? 'Opérateur' : 'Banque'}>
                <Input
                  name="institution"
                  defaultValue={details?.institution}
                  required
                  maxLength={80}
                />
              </Field>
              <Field label="Titulaire">
                <Input name="holder" defaultValue={details?.holder} required maxLength={120} />
              </Field>
              <Field
                label={mobile ? 'Numéro Mobile Money' : 'Numéro de compte, RIB ou IBAN'}
                hint="Recopiez-le depuis un document officiel, puis relisez-le."
              >
                <Input
                  name="number"
                  defaultValue={details ? groupNumber(details.number) : undefined}
                  required
                  maxLength={60}
                  autoComplete="off"
                  className="tnum"
                />
              </Field>
            </div>
            {editable && (
              <Button type="submit" name="intent" value="bank" icon="check" className="self-start">
                Enregistrer
              </Button>
            )}
          </fieldset>
        </Form>
      )}
      {details && (
        <Form method="post" className="mt-4 flex flex-wrap items-center gap-3">
          <input type="hidden" name="intent" value="removeBank" />
          <span className="tnum text-[12.5px] text-neutral-600">
            Dernière modification le {dayLabel(details.updatedAt)}
          </span>
          <Button type="submit" variant="ghost" disabled={busy}>
            Supprimer ces coordonnées
          </Button>
        </Form>
      )}
    </Section>
  );
}
