import { useState } from 'react';
import {
  FULL_ACCESS_PROFILE,
  SCHOOL_PERMISSIONS,
  SCHOOL_PERMISSION_KEYS,
  SCHOOL_PROFILES,
  SCHOOL_PROFILE_NAMES,
  withRequired,
  type Campus,
  type SchoolAccessRow,
  type SchoolPermission,
  type SchoolProfile,
} from '@sge/shared';
import { Field, Select } from '~/components/ui';

/** Profil, droits et campus d'un accès. Choisir un profil coche ses droits habituels, que l'on peut ensuite ajuster. */
export function AccessFields({ campuses, row }: { campuses: Campus[]; row?: SchoolAccessRow }) {
  const [profile, setProfile] = useState<SchoolProfile>(
    (row?.profile as SchoolProfile | undefined) ?? 'Responsable RH',
  );
  const [permissions, setPermissions] = useState<SchoolPermission[]>(
    row?.permissions ?? SCHOOL_PROFILES['Responsable RH'],
  );
  const full = profile === FULL_ACCESS_PROFILE;
  const pickProfile = (next: SchoolProfile) => {
    setProfile(next);
    setPermissions(SCHOOL_PROFILES[next]);
  };
  const toggle = (permission: SchoolPermission) =>
    setPermissions((current) =>
      current.includes(permission)
        ? // Retirer un droit retire aussi ceux qui en dépendent.
          current.filter((other) => !withRequired([other]).includes(permission))
        : withRequired([...current, permission]),
    );
  return (
    <>
      <Field label="Profil">
        <Select
          name="profile"
          value={profile}
          onChange={(e) => pickProfile(e.target.value as SchoolProfile)}
        >
          {SCHOOL_PROFILE_NAMES.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </Select>
      </Field>
      {full ? (
        <p className="text-[13.5px] text-neutral-700">
          Accès à tout, comme la direction : signalements confidentiels, abonnement et gestion des
          accès compris.
        </p>
      ) : (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-[12.5px] text-neutral-700">Droits</legend>
            {SCHOOL_PERMISSION_KEYS.map((permission) => (
              <label key={permission} className="flex items-start gap-2.5 text-[14px]">
                <input
                  type="checkbox"
                  name="permissions"
                  value={permission}
                  checked={permissions.includes(permission)}
                  onChange={() => toggle(permission)}
                  className="mt-1 h-4 w-4 flex-none accent-accent"
                />
                {SCHOOL_PERMISSIONS[permission]}
              </label>
            ))}
          </fieldset>
          {campuses.length > 0 && (
            <Field
              label="Campus"
              hint="Limiter à un campus n’est possible que pour les droits sur le personnel."
            >
              <Select
                name="campusId"
                defaultValue={row?.campusId ?? ''}
                required={profile === 'Responsable de campus'}
              >
                <option value="">Toute l’école</option>
                {campuses.map((campus) => (
                  <option key={campus.id} value={campus.id}>
                    {campus.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {!campuses.length && profile === 'Responsable de campus' && (
            <p className="text-[13.5px] text-accent-800">
              Créez d’abord un campus dans Personnel, onglet « Campus et départements ».
            </p>
          )}
        </>
      )}
    </>
  );
}
