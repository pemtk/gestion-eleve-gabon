import { useState } from 'react';
import { Form } from 'react-router';
import {
  PAY_ITEM_KINDS,
  plural,
  type PayItem,
  type PaymentSettings,
  type PayrollSettings,
} from '@sge/shared';
import { EmptyState } from '~/components/blocks';
import { Button, Dialog, Field, Input, Notice, Section } from '~/components/ui';
import { PaymentSettingsForm } from '../payments/PaymentSettingsForm';
import { itemRule } from './item-rule';
import { PayItemForm } from './PayItemForm';

/** Rubriques de paie de l'école et nombre de jours d'un mois payé. */
export function PayItemsTab({
  items,
  settings,
  people,
  payments,
}: {
  items: PayItem[];
  settings: PayrollSettings;
  people: { id: string; name: string }[];
  /** Modes de paiement ; absent sans le droit de payer. */
  payments: PaymentSettings | null;
}) {
  const [editing, setEditing] = useState<PayItem | 'new' | null>(null);
  const [removing, setRemoving] = useState<PayItem | null>(null);
  return (
    <>
      <Notice tone="info">
        Scovia ne fournit aucun taux de cotisation ni d’impôt. Saisissez ceux que votre comptable a
        validés, puis faites vérifier un premier bulletin avant de payer.
      </Notice>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          {!items.length && (
            <EmptyState
              icon="wallet"
              title="Aucune rubrique : les bulletins ne contiennent que le salaire du contrat."
            />
          )}
          {PAY_ITEM_KINDS.map((kind) => {
            const group = items.filter((item) => item.kind === kind);
            return (
              group.length > 0 && (
                <Section key={kind} title={kind}>
                  <ul>
                    {group.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-divider py-2.5 last:border-b-0"
                      >
                        <div className="min-w-0 flex-1 text-[14.5px]">
                          {item.name}
                          <span className="tnum block text-[12.5px] text-neutral-600">
                            {itemRule(item)} ·{' '}
                            {item.everyone
                              ? 'tout le personnel'
                              : plural(item.people.length, 'personne')}
                          </span>
                        </div>
                        <Button
                          variant="ghost"
                          aria-label={`Modifier ${item.name}`}
                          onClick={() => setEditing(item)}
                        >
                          Modifier
                        </Button>
                        <Button
                          variant="ghost"
                          aria-label={`Supprimer ${item.name}`}
                          onClick={() => setRemoving(item)}
                        >
                          Supprimer
                        </Button>
                      </li>
                    ))}
                  </ul>
                </Section>
              )
            );
          })}
          <Button icon="plus" className="self-start" onClick={() => setEditing('new')}>
            Ajouter une rubrique
          </Button>
        </div>
        <div className="flex flex-col gap-5">
          <Section title="Absences non rémunérées">
            <Form method="post" className="flex flex-col gap-3">
              <input type="hidden" name="intent" value="settings" />
              <Field
                label="Jours dans un mois payé"
                hint="Sert à calculer la valeur d’un jour d’absence. Vide : les absences sont signalées, sans retenue."
              >
                <Input
                  type="number"
                  name="dayDivisor"
                  min={1}
                  max={31}
                  defaultValue={settings.dayDivisor ?? ''}
                />
              </Field>
              <Button type="submit" variant="secondary">
                Enregistrer
              </Button>
            </Form>
          </Section>
          {payments && <PaymentSettingsForm settings={payments} />}
        </div>
      </div>
      <Dialog
        open={!!editing}
        title={editing === 'new' ? 'Nouvelle rubrique' : 'Modifier la rubrique'}
        onClose={() => setEditing(null)}
      >
        {editing && (
          <PayItemForm
            item={editing === 'new' ? undefined : editing}
            people={people}
            onSubmitted={() => setEditing(null)}
          />
        )}
      </Dialog>
      <Dialog
        open={!!removing}
        title={`Supprimer « ${removing?.name ?? ''} » ?`}
        onClose={() => setRemoving(null)}
      >
        {removing && (
          <Form
            method="post"
            className="flex flex-col gap-3"
            onSubmit={() => setTimeout(() => setRemoving(null), 0)}
          >
            <input type="hidden" name="intent" value="removeItem" />
            <input type="hidden" name="id" value={removing.id} />
            <p className="text-[14px]">
              Elle ne sera plus appliquée aux prochains calculs. Les paies clôturées ne changent
              pas.
            </p>
            <Button type="submit">Supprimer la rubrique</Button>
          </Form>
        )}
      </Dialog>
    </>
  );
}
