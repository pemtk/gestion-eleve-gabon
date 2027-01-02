import { useState } from 'react';
import { LAUNCH_COUNTRY, type CountryCode, type Organization } from '@sge/shared';
import { Icon } from '~/components/icon';
import { DialogForm, Field, Input } from '~/components/ui';
import { OrganizationPlace } from './OrganizationPlace';

/** Modifier le nom, le pays et, pour une école, son rattachement, sa région et son niveau. */
export function OrganizationEdit({
  organization,
  networks,
}: {
  organization: Organization;
  networks: Organization[];
}) {
  const [country, setCountry] = useState<CountryCode>(organization.country ?? LAUNCH_COUNTRY);
  return (
    <DialogForm
      variant="ghost"
      label={<Icon name="pencil" size={15} />}
      ariaLabel={`Modifier ${organization.name}`}
      title={organization.name}
      submit="Enregistrer"
      fields={{ intent: 'update', id: organization.id }}
    >
      <Field label="Nom">
        <Input name="name" defaultValue={organization.name} required />
      </Field>
      <OrganizationPlace
        school={organization.type === 'École'}
        networks={networks}
        country={country}
        onCountry={setCountry}
        initial={organization}
      />
    </DialogForm>
  );
}
