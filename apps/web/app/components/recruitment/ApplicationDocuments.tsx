import { Form, useNavigation } from 'react-router';
import { formatBytes, STAFF_DOCUMENT_CATEGORIES, type ApplicationDocument } from '@sge/shared';
import { Button, Field, FilePicker, Input, Section, Select } from '~/components/ui';

/** Pièces d'une candidature (CV, diplômes…). */
export function ApplicationDocuments({
  documents,
  editable,
}: {
  documents: ApplicationDocument[];
  editable: boolean;
}) {
  const busy = useNavigation().state !== 'idle';
  return (
    <Section title="Pièces jointes">
      {!documents.length && <p className="text-[14px] text-neutral-700">Aucune pièce jointe.</p>}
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
                {doc.category} · {formatBytes(doc.size)}
              </span>
            </div>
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
      {editable && (
        <Form
          method="post"
          encType="multipart/form-data"
          key={documents.length}
          className="mt-4 flex flex-col gap-3"
        >
          <input type="hidden" name="intent" value="document" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Catégorie">
              <Select name="category" defaultValue="Autre">
                {STAFF_DOCUMENT_CATEGORIES.map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </Select>
            </Field>
            <Field label="Intitulé (facultatif)">
              <Input name="label" placeholder="Ex. CV" maxLength={120} />
            </Field>
          </div>
          <FilePicker name="file" kind="staff" label="Fichier" />
          <Button type="submit" icon="upload" disabled={busy}>
            Ajouter
          </Button>
        </Form>
      )}
    </Section>
  );
}
