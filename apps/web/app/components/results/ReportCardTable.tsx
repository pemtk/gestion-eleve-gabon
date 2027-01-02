import {
  formatAverage,
  MAX_APPRECIATION,
  rankLabel,
  type ReportCardRow,
  type ReportCardStatus,
} from '@sge/shared';
import { Icon } from '~/components/icon';
import { DialogForm, Field, Section, Tag, Textarea, type Tone } from '~/components/ui';

const TONES: Record<ReportCardStatus, Tone> = {
  Publié: 'hi',
  'À republier': 'warn',
  'À publier': 'n',
  'Sans note': 'n',
};
const HEADERS = ['Élève', 'Moyenne', 'Rang', 'Matières', 'État', 'Appréciation', ''];

/** Bulletins d'une classe : moyenne, rang, état, appréciation générale et PDF de chaque élève. */
export function ReportCardTable({
  rows,
  year,
  trimester,
  pdfLink,
}: {
  rows: ReportCardRow[];
  year: string;
  trimester: string;
  /** Adresse du PDF de la classe ; l'élève s'y ajoute. */
  pdfLink: string;
}) {
  return (
    <Section className="overflow-x-auto !p-0">
      <div className="sm:min-w-[820px]">
        <div className="data-head [--cols:1.5fr_.6fr_.6fr_.6fr_.8fr_1.8fr_.4fr] border-b border-divider px-2 text-[11px] tracking-[.08em] text-neutral-700 uppercase">
          {HEADERS.map((header) => (
            <div key={header} className="px-2 py-2.5">
              {header}
            </div>
          ))}
        </div>
        {rows.map((row) => (
          <div
            key={row.studentId}
            className="data-row [--cols:1.5fr_.6fr_.6fr_.6fr_.8fr_1.8fr_.4fr] items-center border-b border-divider px-2 py-1.5 text-[13.5px]"
          >
            <div className="px-2">
              {row.name}
              <span className="tnum block text-[12px] text-neutral-600">{row.number}</span>
            </div>
            <div data-label="Moyenne" className="tnum px-2 font-heading text-[20px]">
              {formatAverage(row.average)}
            </div>
            <div data-label="Rang" className="tnum px-2">
              {row.rank === null ? '–' : rankLabel(row.rank)}
            </div>
            <div data-label="Matières" className="tnum px-2">
              {row.subjects}
            </div>
            <div data-label="État" className="px-2">
              <Tag tone={TONES[row.status]}>{row.status}</Tag>
            </div>
            <div data-label="Appréciation" className="flex items-center gap-1 px-2">
              <span className="line-clamp-2 text-neutral-700">{row.appreciation}</span>
              <DialogForm
                variant="ghost"
                label={row.appreciation ? <Icon name="pencil" size={15} /> : 'Écrire'}
                ariaLabel={`Appréciation de ${row.name}`}
                title={`Appréciation générale de ${row.name}`}
                submit="Enregistrer"
                fields={{ intent: 'appreciate', studentId: row.studentId, year, trimester }}
              >
                <Field
                  label="Texte du bulletin"
                  hint={`${MAX_APPRECIATION} caractères au maximum.`}
                >
                  <Textarea
                    name="text"
                    defaultValue={row.appreciation}
                    maxLength={MAX_APPRECIATION}
                    autoFocus
                  />
                </Field>
              </DialogForm>
            </div>
            <div className="px-2">
              {row.average !== null && (
                <a
                  href={`${pdfLink}&eleve=${encodeURIComponent(row.studentId)}`}
                  aria-label={`Bulletin de ${row.name} en PDF`}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center"
                >
                  <Icon name="download" size={16} />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}
