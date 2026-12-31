import { LICENSE_MODULES, type LicensePayload } from '@sge/shared';
import { dateLabel } from '~/lib/date';

/** Conditions d'une licence : période, places, modules et version. */
export function LicenseSummary({
  license,
  usedSeats,
}: {
  license: LicensePayload;
  usedSeats?: number;
}) {
  const max = license.maxUsers;
  const seats =
    max === null
      ? ['sans limite', usedSeats !== undefined && `${usedSeats} aujourd’hui`]
      : [usedSeats === undefined ? `${max} au plus` : `${usedSeats} sur ${max}`];
  const rows = [
    ['Période', `du ${dateLabel(license.startsAt)} au ${dateLabel(license.expiresAt)}`],
    ['Délai de grâce', `${license.graceDays} jour${license.graceDays > 1 ? 's' : ''}`],
    ['Utilisateurs', seats.filter(Boolean).join(', ')],
    [
      'Modules',
      ['Vie scolaire', ...license.modules.map((module) => LICENSE_MODULES[module])].join(' ; '),
    ],
    [
      'Versions',
      license.maxVersion === null ? 'toutes' : `jusqu’à la version ${license.maxVersion}`,
    ],
  ];
  return (
    <dl className="grid gap-x-5 gap-y-1.5 text-[13.5px] sm:grid-cols-[130px_1fr]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-neutral-600">{label}</dt>
          <dd className="tnum">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
