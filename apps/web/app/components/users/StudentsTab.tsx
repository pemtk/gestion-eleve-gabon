import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { Pagination } from '~/components/blocks';
import { DialogForm, LinkButton, Section } from '~/components/ui';
import { dateLabel } from '~/lib/date';
import { useManualCodes } from '~/lib/manual-codes';
import { StudentDetail } from './StudentDetail';
import { StudentFields } from './StudentFields';
import { StudentFilters } from './StudentFilters';
import { StudentReturn } from './StudentMoves';
import { StudentTable } from './StudentTable';
import type { UsersData } from './types';

/** Onglet « Élèves » : créer, chercher, corriger, transférer, enregistrer un départ ou un retour. */
export function StudentsTab({ d }: { d: UsersData }) {
  const manualCodes = useManualCodes();
  const selected = d.selected;
  // Sur téléphone la fiche est sous la liste : on y amène la personne qui vient de choisir un élève.
  const chosen = useSearchParams()[0].get('eleve');
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chosen) card.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [chosen]);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <DialogForm
          label="Nouvel élève"
          icon="user-plus"
          variant="primary"
          title="Nouvel élève"
          submit={manualCodes || !d.sms ? 'Créer l’élève' : 'Créer et envoyer le SMS'}
          fields={{ intent: 'student' }}
        >
          <StudentFields classes={d.classes} />
        </DialogForm>
        <LinkButton variant="secondary" to="/ecole/utilisateurs/import" icon="upload">
          Importer un fichier CSV
        </LinkButton>
      </div>
      <StudentFilters key={`${d.search}-${d.classId}-${d.left}`} d={d} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <StudentTable students={d.students} selectedId={selected?.id} left={d.left} />
          <Pagination page={d.page} pages={d.pages} />
        </div>
        <div ref={card} className="scroll-mt-20">
          {selected && !d.left && (
            <StudentDetail key={selected.id} s={selected} sms={d.sms} classes={d.classes} />
          )}
          {selected && d.left && (
            <Section
              key={selected.id}
              title={`${selected.firstName} ${selected.lastName}`}
              className="flex flex-col gap-3"
            >
              <p className="text-[14px] text-neutral-700">
                Parti le {dateLabel(selected.leftOn)}
                {selected.className && `, dernière classe : ${selected.className}`}. Son compte est
                fermé, ses notes et ses absences sont conservées.
              </p>
              <div>
                <StudentReturn student={selected} classes={d.classes} />
              </div>
            </Section>
          )}
        </div>
      </div>
    </>
  );
}
