import { formatBytes, type StaffDocument } from '@sge/shared';
import { EmptyState } from '~/components/blocks';
import { Section } from '~/components/ui';
import { dayLabel } from '~/lib/date';

/** Documents que l'école a choisi de partager avec la personne. */
export function MyDocumentsTab({ documents }: { documents: StaffDocument[] }) {
  if (!documents.length)
    return (
      <EmptyState
        icon="file-text"
        title="Aucun document partagé"
        text="Les documents que l’école partage avec vous apparaissent ici."
      />
    );
  return (
    <Section title="Mes documents">
      <ul>
        {documents.map((doc) => (
          <li key={doc.id} className="border-b border-divider py-2.5 text-[14px] last:border-b-0">
            <a href={`/fichiers/${doc.fileId}`} target="_blank" rel="noreferrer">
              {doc.label}
            </a>
            <span className="tnum block text-[12px] text-neutral-600">
              {doc.category} · {formatBytes(doc.size)} · ajouté le {dayLabel(doc.createdAt)}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
