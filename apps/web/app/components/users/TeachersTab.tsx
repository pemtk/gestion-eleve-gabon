import { Form } from 'react-router';
import { formatPhone } from '@sge/shared';
import { Icon } from '~/components/icon';
import { Button, Field, Input, Section, Tag, cx, toneOf } from '~/components/ui';
import { useManualCodes } from '~/lib/manual-codes';
import type { UsersData } from './types';
import { TeacherMoves } from './TeacherMoves';
import { ResendInviteButton } from './ResendInviteButton';

/** Onglet « Enseignants » : inviter, corriger un nom ou un numéro, enregistrer un départ. */
export function TeachersTab({ d }: { d: UsersData }) {
  const manualCodes = useManualCodes();
  return (
    <>
      <Section>
        <Form method="post" className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <input type="hidden" name="intent" value="invite" />
          <Field label="Prénom et nom">
            <Input name="name" placeholder="Ex. Rachel Nziengui" required />
          </Field>
          <Field label="Téléphone">
            <Input name="phone" inputMode="tel" placeholder="Ex. +236 70 12 34 56" required />
          </Field>
          <Button type="submit" icon="send">
            {manualCodes || !d.sms ? 'Créer le compte' : 'Inviter par SMS'}
          </Button>
        </Form>
        {!d.sms && (
          <div className="mt-3 flex items-center gap-2 text-[13px] text-accent-800">
            <Icon name="info" size={14} className="flex-none" />
            L’invitation par SMS commence à la formule Standard. Le compte est créé quand même :
            l’enseignant l’active avec son numéro, en choisissant « Code SMS ».
          </div>
        )}
      </Section>
      <Section className="overflow-x-auto !p-0">
        <div className="sm:min-w-[760px]">
          <div className="data-head [--cols:1.2fr_1fr_1.6fr_1fr_1fr] border-b border-divider px-2 text-[11px] tracking-[.08em] text-neutral-700 uppercase">
            {['Enseignant', 'Téléphone', 'Affectations', 'Statut', ''].map((h, i) => (
              <div key={i} className="px-2 py-2.5">
                {h}
              </div>
            ))}
          </div>
          {d.teachers.map((t) => (
            <div
              key={t.id}
              className="data-row [--cols:1.2fr_1fr_1.6fr_1fr_1fr] items-center border-b border-divider px-2 py-2.5 text-[13.5px]"
            >
              <div className="px-2">{t.name}</div>
              <div data-label="Téléphone" className="tnum px-2">
                {formatPhone(t.phone)}
              </div>
              <div
                data-label="Affectations"
                className={cx(
                  'px-2',
                  t.assignments ? 'text-neutral-700' : 'italic text-accent-800',
                )}
              >
                {t.assignments || 'aucune affectation'}
              </div>
              <div data-label="Statut" className="px-2">
                <Tag tone={toneOf(t.status)}>{t.status}</Tag>
              </div>
              <div className="flex flex-wrap items-center px-2">
                <TeacherMoves teacher={t} />
                {t.status !== 'Activé' && !manualCodes && d.sms && <ResendInviteButton id={t.id} />}
              </div>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
