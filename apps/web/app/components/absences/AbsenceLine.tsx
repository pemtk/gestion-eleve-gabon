import { useState } from 'react';
import { Form } from 'react-router';
import { JUSTIFICATIONS, type AttendanceStatus } from '@sge/shared';
import { Icon } from '~/components/icon';
import { Button, Select, Tag, cx } from '~/components/ui';
import type { AbsenceRow } from '~/lib/types';

export const ABSENCE_COLUMNS = '[--cols:1.3fr_.8fr_.8fr_1fr_1fr_1.3fr_.4fr]';
export const STATUS_LABEL: Record<AttendanceStatus, string> = {
  P: 'Présent',
  A: 'Absent',
  R: 'En retard',
};

/** Une absence : lecture, puis correction du statut ou du motif sur la même ligne. */
export function AbsenceLine({ row: r }: { row: AbsenceRow }) {
  const [edit, setEdit] = useState(false);
  const cols = cx(
    'data-row',
    ABSENCE_COLUMNS,
    'items-center border-b border-divider px-2 py-2 text-[13.5px]',
  );
  if (edit) {
    return (
      <Form method="post" preventScrollReset onSubmit={() => setEdit(false)} className={cols}>
        <input type="hidden" name="id" value={r.id} />
        <div className="px-2">{r.student}</div>
        <div data-label="Classe" className="px-2">
          {r.className}
        </div>
        <div data-label="Date" className="px-2">
          {r.dateLabel}
        </div>
        <div data-label="Cours" className="tnum px-2">
          {r.lesson || 'Journée'}
        </div>
        <div data-label="Statut" className="px-2 sm:px-1">
          <Select
            name="status"
            defaultValue={r.status}
            aria-label="Statut"
            className="!min-h-8 !text-[13px]"
          >
            {(['P', 'A', 'R'] as const).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </div>
        <div data-label="Justification" className="px-2 sm:px-1">
          <Select
            name="justification"
            defaultValue={r.justification ?? ''}
            aria-label="Justification"
            className="!min-h-8 !text-[13px]"
          >
            <option value="">Non justifié</option>
            {JUSTIFICATIONS.map((j) => (
              <option key={j}>{j}</option>
            ))}
          </Select>
        </div>
        <div className="flex px-1">
          <Button type="submit" variant="ghost" aria-label="Enregistrer">
            <Icon name="check" size={16} />
          </Button>
        </div>
      </Form>
    );
  }
  return (
    <div className={cols}>
      <div className="px-2">{r.student}</div>
      <div data-label="Classe" className="px-2">
        {r.className}
      </div>
      <div data-label="Date" className="px-2">
        {r.dateLabel}
      </div>
      <div data-label="Cours" className="tnum px-2">
        {r.lesson || 'Journée'}
      </div>
      <div data-label="Statut" className="px-2">
        <Tag tone={r.status === 'A' ? 'warn' : 'n'}>{STATUS_LABEL[r.status]}</Tag>
      </div>
      <div
        data-label="Justification"
        className={r.justification ? 'px-2' : 'px-2 italic text-accent-800'}
      >
        <div>
          {r.justification ?? 'Non justifié'}
          {!r.justification && r.parentReason && (
            <Form
              method="post"
              preventScrollReset
              className="text-[12.5px] text-neutral-700 not-italic"
            >
              <input type="hidden" name="id" value={r.id} />
              <input type="hidden" name="status" value={r.status} />
              <input type="hidden" name="justification" value={r.parentReason} />
              Parent : {[r.parentReason, r.parentNote].filter(Boolean).join(', ')}
              <Button type="submit" variant="ghost" className="!px-0">
                Accepter ce motif
              </Button>
            </Form>
          )}
        </div>
      </div>
      <div className="px-1">
        <Button
          variant="ghost"
          aria-label={`Modifier l’absence de ${r.student}`}
          onClick={() => setEdit(true)}
        >
          <Icon name="pencil" size={15} />
        </Button>
      </div>
    </div>
  );
}
