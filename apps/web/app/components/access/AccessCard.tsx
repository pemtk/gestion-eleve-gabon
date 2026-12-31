import { useState } from 'react';
import { Form } from 'react-router';
import {
  SCHOOL_PERMISSIONS,
  SCHOOL_PERMISSION_KEYS,
  formatPhone,
  type Campus,
  type SchoolAccessRow,
} from '@sge/shared';
import { Button, Dialog, Section, Tag, toneOf } from '~/components/ui';
import { useManualCodes } from '~/lib/manual-codes';
import { AccessFields } from './AccessFields';

function ActionButton({ id, intent, label }: { id: string; intent: string; label: string }) {
  return (
    <Form method="post">
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="secondary">
        {label}
      </Button>
    </Form>
  );
}

/** Une personne ayant accès à l'espace établissement : son profil, ses droits et les actions possibles. */
export function AccessCard({ row, campuses }: { row: SchoolAccessRow; campuses: Campus[] }) {
  const manualCodes = useManualCodes();
  const [editing, setEditing] = useState(false);
  const everything = row.permissions.length === SCHOOL_PERMISSION_KEYS.length;
  return (
    <Section>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-[21px]">{row.name}</h2>
          <div className="tnum text-[13px] text-neutral-700">
            {[row.profile, row.campus, formatPhone(row.phone)].filter(Boolean).join(' · ')}
          </div>
        </div>
        <Tag tone={toneOf(row.status)}>{row.status}</Tag>
      </div>
      <p className="mt-2.5 text-[13.5px] text-neutral-700">
        {everything
          ? 'Tous les droits.'
          : `${row.permissions.map((permission) => SCHOOL_PERMISSIONS[permission]).join(' ; ')}.`}
      </p>
      {row.editable && (
        <div className="mt-3.5 flex flex-wrap gap-2">
          {row.status === 'Retiré' ? (
            <ActionButton id={row.id} intent="restore" label="Rétablir l’accès" />
          ) : (
            <>
              <Button variant="secondary" onClick={() => setEditing(true)}>
                Modifier les droits
              </Button>
              {row.status === 'Invitation envoyée' && !manualCodes && (
                <ActionButton id={row.id} intent="resend" label="Renvoyer l’invitation" />
              )}
              <ActionButton id={row.id} intent="revoke" label="Retirer l’accès" />
            </>
          )}
        </div>
      )}
      <Dialog open={editing} title={`Droits de ${row.name}`} onClose={() => setEditing(false)}>
        {editing && (
          <Form
            method="post"
            className="flex flex-col gap-3.5"
            onSubmit={() => setTimeout(() => setEditing(false), 0)}
          >
            <input type="hidden" name="intent" value="update" />
            <input type="hidden" name="id" value={row.id} />
            <AccessFields campuses={campuses} row={row} />
            <Button type="submit" icon="check">
              Enregistrer
            </Button>
          </Form>
        )}
      </Dialog>
    </Section>
  );
}
