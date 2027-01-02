import { SEXES, formatPhone } from '@sge/shared';
import { dateLabel } from '~/lib/date';
import type { StudentRow } from '~/lib/types';

const Line = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex justify-between gap-4 border-t border-divider py-2 text-[14px]">
    <dt className="text-neutral-700">{label}</dt>
    <dd className="tnum text-right">{children}</dd>
  </div>
);

/** Identité et personnes à joindre ; seuls les renseignements saisis sont affichés. */
export function StudentIdentity({ student }: { student: StudentRow }) {
  const born = [student.birthDate && dateLabel(student.birthDate), student.birthPlace]
    .filter(Boolean)
    .join(', ');
  return (
    <dl>
      {student.sex && <Line label="Sexe">{SEXES[student.sex]}</Line>}
      {born && <Line label="Naissance">{born}</Line>}
      {student.address && <Line label="Adresse">{student.address}</Line>}
      <Line label="Téléphone de l’élève">
        {student.phone ? formatPhone(student.phone) : 'aucun, sans compte'}
      </Line>
      {student.contacts.map((contact) => (
        <Line key={`${contact.name}-${contact.phone}`} label={`${contact.relation} à joindre`}>
          {contact.name}
          <a href={`tel:${contact.phone}`} className="block">
            {formatPhone(contact.phone)}
          </a>
        </Line>
      ))}
    </dl>
  );
}
