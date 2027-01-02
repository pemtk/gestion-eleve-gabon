import type { CsvStudentRow } from '@sge/shared';
import { Icon } from '~/components/icon';
import { Button, Section, Tag, cx } from '~/components/ui';
import { ReviewRowEditor } from './ReviewRowEditor';
import { ReviewFilter } from './ReviewFilter';

const COLUMNS = '[--cols:.45fr_1fr_1fr_1.5fr_.9fr_2.2fr]';
const PAGE_SIZE = 50;

interface Props {
  rows: CsvStudentRow[];
  errors: number;
  onlyErrors: boolean;
  onOnlyErrorsChange: (onlyErrors: boolean) => void;
  fixing: number | null;
  onFixing: (line: number | null) => void;
  onFix: (line: number, patch: Partial<CsvStudentRow>) => void;
}

/** Tableau de vérification : une ligne par élève, avec son statut et la correction sur place. */
export function ReviewTable({
  rows,
  errors,
  onlyErrors,
  onOnlyErrorsChange,
  fixing,
  onFixing,
  onFix,
}: Props) {
  return (
    <Section className="overflow-x-auto !p-0">
      <ReviewFilter errors={errors} onlyErrors={onlyErrors} onChange={onOnlyErrorsChange} />
      <div className="sm:min-w-[760px]">
        <div
          className={cx(
            'data-head border-y border-divider px-2 text-[11px] tracking-[.08em] text-neutral-700 uppercase',
            COLUMNS,
          )}
        >
          {['Ligne', 'Nom', 'Prénom', 'Téléphone', 'Classe', 'Statut'].map((heading) => (
            <div key={heading} className="px-2 py-2">
              {heading}
            </div>
          ))}
        </div>
        {rows.slice(0, PAGE_SIZE).map((row) =>
          fixing === row.line ? (
            <ReviewRowEditor key={row.line} row={row} onFix={onFix} onDone={() => onFixing(null)} />
          ) : (
            <div
              key={row.line}
              className={cx(
                'data-row items-center border-b border-divider px-2 py-2 text-[13.5px]',
                COLUMNS,
                row.error && 'bg-accent-100/60',
              )}
            >
              <div className="tnum px-2 text-neutral-600">
                <span className="sm:hidden">Ligne </span>
                {row.line}
              </div>
              <ReadOnlyRow row={row} onEdit={() => onFixing(row.line)} />
            </div>
          ),
        )}
        {rows.length > PAGE_SIZE && (
          <div className="px-5 py-3 text-[12.5px] text-neutral-600">
            … et {rows.length - PAGE_SIZE} autres lignes
          </div>
        )}
        {!rows.length && (
          <div className="px-5 py-8 text-center italic text-neutral-600">
            Toutes les lignes sont valides.
          </div>
        )}
      </div>
    </Section>
  );
}

function ReadOnlyRow({ row, onEdit }: { row: CsvStudentRow; onEdit: () => void }) {
  return (
    <>
      <div data-label="Nom" className="px-2">
        {row.nom || '—'}
      </div>
      <div data-label="Prénom" className="px-2">
        {row.prenom || '—'}
      </div>
      <div data-label="Téléphone" className="tnum px-2 whitespace-nowrap">
        {row.phone || '—'}
      </div>
      <div data-label="Classe" className="px-2">
        {row.classe}
      </div>
      <div className="flex items-center gap-2 px-2">
        {row.error ? (
          <>
            <Tag tone="warn" className="whitespace-nowrap">
              <Icon name="circle-alert" size={12} className="mr-1" />
              {row.error}
            </Tag>
            <Button variant="ghost" onClick={onEdit}>
              Corriger
            </Button>
          </>
        ) : (
          <Tag tone="hi" className="whitespace-nowrap">
            <Icon name="check" size={12} className="mr-1" />
            Valide
          </Tag>
        )}
      </div>
    </>
  );
}
