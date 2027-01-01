import { useState } from 'react';
import { Form } from 'react-router';
import { countryByCode, LAUNCH_COUNTRY, type CountryCode, type Organization } from '@sge/shared';
import { Button, Chips, Field, Input, Section } from '~/components/ui';
import { useManualCodes } from '~/lib/manual-codes';
import { OrganizationPlace } from './OrganizationPlace';

/** Création d'une école (avec l'invitation de sa direction), d'un diocèse ou d'un réseau. */
export function OrganizationForm({ networks }: { networks: Organization[] }) {
  const manualCodes = useManualCodes();
  const [type, setType] = useState('École');
  const [country, setCountry] = useState<CountryCode>(LAUNCH_COUNTRY);
  return (
    <Section title="Nouvelle organisation">
      <Form method="post" className="flex flex-col gap-3.5">
        <input type="hidden" name="type" value={type} />
        <Field label="Type">
          <Chips
            name="type-ui"
            options={['École', 'Diocèse', 'Réseau']}
            value={type}
            onChange={setType}
          />
        </Field>
        <Field label="Nom">
          <Input name="name" required />
        </Field>
        <Field label="Adresse">
          <Input name="address" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Téléphone">
            <Input name="phone" inputMode="tel" />
          </Field>
          <Field label="Email">
            <Input name="email" type="email" />
          </Field>
        </div>
        <OrganizationPlace
          school={type === 'École'}
          networks={networks}
          country={country}
          onCountry={setCountry}
        />
        {type === 'École' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Direction — nom"
              hint={manualCodes ? 'Son code se remet en main propre' : 'Reçoit un SMS d’invitation'}
            >
              <Input name="directorName" />
            </Field>
            <Field label="Direction — téléphone">
              <Input
                name="directorPhone"
                inputMode="tel"
                placeholder={`+${countryByCode(country).dialCode} …`}
              />
            </Field>
          </div>
        )}
        <Button type="submit" icon="plus">
          Enregistrer
        </Button>
      </Form>
    </Section>
  );
}
