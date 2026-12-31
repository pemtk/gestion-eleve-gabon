import { Link } from 'react-router';
import {
  STAFF_ATTENDANCE_STATUSES,
  canBeJustified,
  isTimed,
  type StaffAttendanceMark,
  type StaffAttendanceRow,
  type StaffAttendanceStatus,
} from '@sge/shared';
import { Input, Select, Tag } from '~/components/ui';

export type Mark = StaffAttendanceMark;

/** Pointage d'une personne : statut, durée d'un retard, justification et remarque. */
export function AttendanceRow({
  row,
  mark,
  onChange,
}: {
  row: StaffAttendanceRow;
  mark: Mark;
  onChange: (mark: Mark) => void;
}) {
  const { status } = mark;
  const pick = (next: StaffAttendanceStatus | null) =>
    onChange({
      ...mark,
      status: next,
      minutes: next && isTimed(next) ? mark.minutes : null,
      justified: !!next && canBeJustified(next) && mark.justified,
      note: next ? mark.note : '',
    });
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-divider py-2.5 last:border-b-0">
      <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
        <Link to={`/ecole/personnel/${row.staffId}`} className="text-[14.5px]">
          {row.name}
        </Link>
        <span className="tnum block text-[12px] text-neutral-600">
          {row.number} · {row.jobTitle}
        </span>
      </div>
      {row.onLeave && <Tag tone="hi">En congé</Tag>}
      <Select
        aria-label={`Présence de ${row.name}`}
        value={status ?? ''}
        onChange={(e) => pick((e.target.value || null) as StaffAttendanceStatus | null)}
        className="!w-44"
      >
        <option value="">Non pointé</option>
        {STAFF_ATTENDANCE_STATUSES.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </Select>
      {status && isTimed(status) && (
        <label className="flex items-center gap-2 text-[13px] text-neutral-700">
          <Input
            type="number"
            min={1}
            max={1440}
            required
            aria-label={`Minutes, ${row.name}`}
            value={mark.minutes ?? ''}
            onChange={(e) => onChange({ ...mark, minutes: Number(e.target.value) || null })}
            className="tnum !w-20"
          />
          min
        </label>
      )}
      {status && canBeJustified(status) && (
        <label className="flex items-center gap-2 text-[13.5px]">
          <input
            type="checkbox"
            checked={mark.justified}
            onChange={(e) => onChange({ ...mark, justified: e.target.checked })}
            className="h-4 w-4 accent-accent"
          />
          Justifié
        </label>
      )}
      {status && status !== 'Présent' && (
        <Input
          aria-label={`Remarque, ${row.name}`}
          placeholder="Remarque"
          maxLength={300}
          value={mark.note}
          onChange={(e) => onChange({ ...mark, note: e.target.value })}
          className="!w-full sm:!w-52"
        />
      )}
    </li>
  );
}
