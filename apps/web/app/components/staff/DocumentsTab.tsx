import { Form, useNavigation } from 'react-router';
import { useSchoolAccess } from '~/lib/school-access';
import {
  SALARY_DOCUMENT,
  STAFF_DOCUMENT_CATEGORIES,
  formatBytes,
  type StaffDocument,
} from '@sge/shared';
import { EmptyState } from '~/components/blocks';
import { Button, Field, FilePicker, Input, Section, Select } from '~/components/ui';
import { dayLabel } from '~/lib/date';

/** Documents administratifs d'une personne : consultation, ajout et retrait. */
export function DocumentsTab({
  documents,
  editable,
}: {
  documents: StaffDocument[];
  editable: boolean;
}) {
  const { can } = useSchoolAccess();
  const categories = STAFF_DOCUMENT_CATEGORIES.filter(
    (category) => category !== SALARY_DOCUMENT || can('salary.read'),
  );
  const busy = useNavigation().state !== 'idle';
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Section title="Documents">
        {!documents.length && <EmptyState icon="file-text" title="Aucun document" />}
        <ul>
          {documents.map((doc) => (
            <li
              key={doc.id}
              className="flex items-center gap-3 border-b border-divider py-2.5 text-[14px]"
            >
              <div className="min-w-0 flex-1">
                <a href={`/fichiers/${doc.fileId}`} target="_blank" rel="noreferrer">
                  {doc.label}
                </a>
                <span className="tnum block text-[12px] text-neutral-600">
                  {doc.category} · {formatBytes(doc.size)} · ajouté le {dayLabel(doc.createdAt)}
                  {doc.visibleToStaff && ' · visible par la personne'}
                </span>
              </div>
              {editable && (
                <Form method="post">
                  <input type="hidden" name="intent" value="shareDocument" />
                  <input type="hidden" name="id" value={doc.id} />
                  <input type="hidden" name="visible" value={doc.visibleToStaff ? '' : 'on'} />
                  <Button type="submit" variant="ghost">
                    {doc.visibleToStaff ? 'Ne plus partager' : 'Partager'}
                  </Button>
                </Form>
              )}
              {editable && (
                <Form method="post">
                  <input type="hidden" name="intent" value="removeDocument" />
                  <input type="hidden" name="id" value={doc.id} />
                  <Button type="submit" variant="ghost" aria-label={`Retirer ${doc.label}`}>
                    Retirer
                  </Button>
                </Form>
              )}
            </li>
          ))}
        </ul>
      </Section>
      {editable && (
        <Section title="Ajouter un document">
          <Form
            method="post"
            encType="multipart/form-data"
            key={documents.length}
            className="flex flex-col gap-3"
          >
            <input type="hidden" name="intent" value="document" />
            <Field label="Catégorie">
              <Select name="category">
                {categories.map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </Select>
            </Field>
            <Field label="Intitulé (facultatif)">
              <Input name="label" placeholder="Ex. Licence de mathématiques" maxLength={120} />
            </Field>
            <FilePicker name="file" kind="staff" label="Fichier" />
            <label className="flex items-center gap-2 text-[14px]">
              <input type="checkbox" name="visible" className="accent-accent" />
              Visible par la personne dans « Mon dossier »
            </label>
            <Button type="submit" icon="upload" disabled={busy}>
              Ajouter
            </Button>
          </Form>
        </Section>
      )}
    </div>
  );
}
