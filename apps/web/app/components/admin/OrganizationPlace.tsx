import {
  COUNTRIES,
  countryByCode,
  SCHOOL_LEVELS,
  type CountryCode,
  type Organization,
} from '@sge/shared';
import { Field, Select } from '~/components/ui';

/** Pays d'une organisation et, pour une école, son rattachement, sa région et son niveau. */
export function OrganizationPlace({
  school,
  networks,
  country,
  onCountry,
  initial,
}: {
  school: boolean;
  networks: Organization[];
  country: CountryCode;
  onCountry: (country: CountryCode) => void;
  /** Organisation à modifier ; absente à la création. */
  initial?: Organization;
}) {
  return (
    <>
      {school && (
        <Field label="Rattachée à" hint="Facultatif : un diocèse ou un réseau existant">
          <Select name="parentId" defaultValue={initial?.parentId ?? ''}>
            <option value="">Aucune</option>
            {networks.map((network) => (
              <option key={network.id} value={network.id}>
                {network.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Pays" hint="Détermine l’indicatif téléphonique et les régions">
        <Select
          name="country"
          value={country}
          onChange={(event) => onCountry(event.target.value as CountryCode)}
        >
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.flag} {c.name} (+{c.dialCode})
            </option>
          ))}
        </Select>
      </Field>
      {school && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Région" hint="Sert aux indicateurs par région">
            <Select key={country} name="province" defaultValue={initial?.province ?? ''}>
              <option value="">Non renseignée</option>
              {countryByCode(country).regions.map((region) => (
                <option key={region}>{region}</option>
              ))}
            </Select>
          </Field>
          <Field label="Niveau">
            <Select name="level" defaultValue={initial?.level ?? ''}>
              <option value="">Non renseigné</option>
              {SCHOOL_LEVELS.map((level) => (
                <option key={level}>{level}</option>
              ))}
            </Select>
          </Field>
        </div>
      )}
    </>
  );
}
