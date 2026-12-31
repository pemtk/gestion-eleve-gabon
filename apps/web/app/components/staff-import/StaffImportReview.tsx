import type { StaffImportField, StaffImportRow, StaffStructure } from '@sge/shared';
import { Icon } from '~/components/icon';
import { ReviewFilter } from '~/components/import/ReviewFilter';
import { Button, Section, Tag, cx } from '~/components/ui';
import { StaffImportRowEditor } from './StaffImportRowEditor';

const PAGE_SIZE = 50;

interface Props {
  rows: StaffImportRow[];
  /** Ce qui ne va pas, par numéro de ligne. */
  messages: Map<number, string>;
  structure: StaffStructure;
  onlyErrors: boolean;
  onOnlyErrorsChange: (onlyErrors: boolean) => void;
  editing: number | null;
  onEditing: (line: number | null) => void;
  onFix: (line: number, patch: Partial<Record<StaffImportField, string>>) => void;
}

/** Vérification : une ligne par personne, avec son statut et la correction sur place. */
export function StaffImportReview({
  rows,
  messages,
  structure,
  onlyErrors,
  onOnlyErrorsChange,
  editing,
  onEditing,
  onFix,
}: Props) {
  const shown = onlyErrors ? rows.filter((row) => messages.has(row.line)) : rows;
  return (
    <Section className="!p-0">
      <ReviewFilter errors={messages.size} onlyErrors={onlyErrors} onChange={onOnlyErrorsChange} />
      <ul>
        {shown.slice(0, PAGE_SIZE).map((row) => {
          const message = messages.get(row.line);
          const details = [row.jobTitle, row.category, row.campus].filter((text) => text.trim());
          return (
            <li
              key={row.line}
              className={cx('border-t border-divider px-5 py-3', message && 'bg-accent-100/60')}
            >
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="tnum w-14 text-[12.5px] text-neutral-600">Ligne {row.line}</span>
                <div className="min-w-[180px] flex-1 text-[14px] break-words">
                  {`${row.lastName} ${row.firstName}`.trim() || 'Sans nom'}
                  <div className="text-[12.5px] text-neutral-700">{details.join(' · ')}</div>
                </div>
                <Tag tone={message ? 'warn' : 'hi'}>
                  <Icon
                    name={message ? 'circle-alert' : 'check'}
                    size={12}
                    className="mr-1 flex-none"
                  />
                  {message ?? 'Valide'}
                </Tag>
                {message && editing !== row.line && (
                  <Button variant="ghost" onClick={() => onEditing(row.line)}>
                    Corriger
                  </Button>
                )}
              </div>
              {editing === row.line && (
                <StaffImportRowEditor
                  row={row}
                  structure={structure}
                  onCancel={() => onEditing(null)}
                  onSave={(patch) => onFix(row.line, patch)}
                />
              )}
            </li>
          );
        })}
      </ul>
      {shown.length > PAGE_SIZE && (
        <div className="border-t border-divider px-5 py-3 text-[12.5px] text-neutral-600">
          … et {shown.length - PAGE_SIZE} autres lignes
        </div>
      )}
    </Section>
  );
}
