import { Link, useSearchParams } from 'react-router';
import { Section, Tag, cx, toneOf } from '~/components/ui';
import { dateLabel } from '~/lib/date';
import { useManualCodes } from '~/lib/manual-codes';
import type { StudentRow } from '~/lib/types';

/** Liste des élèves ; la ligne choisie (`?eleve=`) ouvre la fiche à côté. */
export function StudentTable({
  students,
  selectedId,
  left,
}: {
  students: StudentRow[];
  selectedId?: string;
  left: boolean;
}) {
  const manualCodes = useManualCodes();
  const [params] = useSearchParams();
  const to = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('eleve', id);
    return `?${next}`;
  };
  const account = (student: StudentRow) => {
    if (!student.phone) return 'Sans compte';
    if (student.activated) return 'Activé';
    if (manualCodes) return 'Premier accès';
    return student.smsSent ? 'SMS envoyé' : 'SMS non envoyé';
  };
  const heads = left
    ? ['Élève', 'Dernière classe', 'Départ', 'Motif']
    : ['Élève', 'Classe', 'Compte', 'Parents'];
  return (
    <Section className="overflow-x-auto !p-0">
      <div className="sm:min-w-[560px]">
        <div className="data-head [--cols:1.6fr_1fr_1fr_.8fr] border-b border-divider px-2 text-[11px] tracking-[.08em] text-neutral-700 uppercase">
          {heads.map((head) => (
            <div key={head} className="px-2 py-2.5">
              {head}
            </div>
          ))}
        </div>
        {students.map((student) => {
          const on = student.id === selectedId;
          return (
            <Link
              key={student.id}
              to={to(student.id)}
              preventScrollReset
              aria-current={on || undefined}
              className={cx(
                'data-row [--cols:1.6fr_1fr_1fr_.8fr] items-center border-b border-divider px-2 py-2.5 text-[13.5px] text-text no-underline hover:bg-neutral-100 hover:text-text',
                on && 'bg-accent-100 shadow-[inset_2px_0_0_var(--color-accent)]',
              )}
            >
              <div className="px-2">
                {student.firstName} {student.lastName}
              </div>
              <div data-label={heads[1]} className="px-2">
                {student.className}
              </div>
              <div data-label={heads[2]} className="tnum px-2">
                {left ? (
                  dateLabel(student.leftOn)
                ) : (
                  <Tag tone={toneOf(account(student))}>{account(student)}</Tag>
                )}
              </div>
              <div
                data-label={heads[3]}
                className={cx('tnum px-2', !left && !student.parents.length && 'text-accent-800')}
              >
                {left
                  ? student.leftReason
                  : student.parents.length
                    ? `${student.parents.length} / 2`
                    : 'aucun'}
              </div>
            </Link>
          );
        })}
        {!students.length && (
          <p className="px-5 py-8 text-center text-[14px] italic text-neutral-600">
            {left ? 'Aucun élève parti.' : 'Aucun élève pour cette recherche.'}
          </p>
        )}
      </div>
    </Section>
  );
}
