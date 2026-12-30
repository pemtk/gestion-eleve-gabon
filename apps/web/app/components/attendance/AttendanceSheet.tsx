import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import type { StaffAttendanceRow } from '@sge/shared';
import { EmptyState } from '~/components/blocks';
import { Button, Section } from '~/components/ui';
import { AttendanceRow, type Mark } from './AttendanceRow';

const markOf = (row: StaffAttendanceRow): Mark => ({
  staffId: row.staffId,
  status: row.status,
  minutes: row.minutes,
  justified: row.justified,
  note: row.note,
});
const same = (a: Mark, b: Mark) => JSON.stringify(a) === JSON.stringify(b);

/** Feuille de présence d'un jour. Seules les lignes modifiées sont envoyées, pour ne pas écraser la saisie d'un collègue. */
export function AttendanceSheet({ rows, date }: { rows: StaffAttendanceRow[]; date: string }) {
  const busy = useNavigation().state !== 'idle';
  const [marks, setMarks] = useState(() => rows.map(markOf));
  const changed = marks.filter((mark, i) => !same(mark, markOf(rows[i]!)));
  const unmarked = marks.filter((mark, i) => !mark.status && !rows[i]!.onLeave).length;
  if (!rows.length)
    return <EmptyState icon="users" title="Aucun dossier du personnel en poste pour le moment." />;
  return (
    <Form method="post" className="flex flex-col gap-4">
      <input type="hidden" name="intent" value="attendance" />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="marks" value={JSON.stringify(changed)} />
      <Section className="!py-1.5">
        <ul>
          {rows.map((row, i) => (
            <AttendanceRow
              key={row.staffId}
              row={row}
              mark={marks[i]!}
              onChange={(next) =>
                setMarks((current) => current.map((mark, j) => (j === i ? next : mark)))
              }
            />
          ))}
        </ul>
      </Section>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" icon="check" disabled={busy || !changed.length}>
          Enregistrer la feuille
        </Button>
        {unmarked > 0 && (
          <Button
            variant="secondary"
            onClick={() =>
              setMarks((current) =>
                current.map((mark, i) =>
                  mark.status || rows[i]!.onLeave ? mark : { ...mark, status: 'Présent' },
                ),
              )
            }
          >
            Marquer présents les {unmarked} non pointés
          </Button>
        )}
        {changed.length > 0 && (
          <span className="text-[13px] text-neutral-700" role="status">
            Modifications non enregistrées : {changed.length}
          </span>
        )}
      </div>
    </Form>
  );
}
