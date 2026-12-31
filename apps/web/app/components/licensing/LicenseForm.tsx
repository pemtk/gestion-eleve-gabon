import { useState } from 'react';
import { Form, useNavigation } from 'react-router';
import {
  LICENSE_MODULES,
  LICENSE_MODULE_KEYS,
  type LicenseModule,
  type LicensePayload,
} from '@sge/shared';
import { Button, Field, Input, Section, Toggle } from '~/components/ui';

/** Émission d'une licence, ou renouvellement à partir des conditions d'une licence existante. */
export function LicenseForm({
  renewed,
  startsAt,
  expiresAt,
}: {
  renewed: LicensePayload | null;
  startsAt: string;
  expiresAt: string;
}) {
  const busy = useNavigation().state !== 'idle';
  const [modules, setModules] = useState<LicenseModule[]>(
    renewed?.modules ?? [...LICENSE_MODULE_KEYS],
  );
  // Sans le module Personnel, la paie et le recrutement n'ont pas de dossiers sur lesquels travailler.
  const toggle = (module: LicenseModule, on: boolean) =>
    setModules((current) => {
      if (!on) return module === 'personnel' ? [] : current.filter((key) => key !== module);
      return LICENSE_MODULE_KEYS.filter(
        (key) => key === module || key === 'personnel' || current.includes(key),
      );
    });
  return (
    <Section title={renewed ? 'Renouveler une licence' : 'Nouvelle licence'}>
      <Form method="post" className="flex flex-col gap-3.5">
        <input type="hidden" name="intent" value="issue" />
        <Field label="Client">
          <Input name="client" defaultValue={renewed?.client} required />
        </Field>
        <Field
          label="Identifiant de l’installation"
          hint="Le client le lit dans son espace administrateur, page « Installation »."
        >
          <Input
            name="installationId"
            defaultValue={renewed?.installationId}
            autoComplete="off"
            required
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Début">
            <Input name="startsAt" type="date" defaultValue={startsAt} required />
          </Field>
          <Field label="Fin">
            <Input name="expiresAt" type="date" defaultValue={expiresAt} required />
          </Field>
          <Field label="Délai de grâce (jours)" hint="Tout marche encore après la fin.">
            <Input
              name="graceDays"
              type="number"
              min={0}
              max={180}
              defaultValue={renewed?.graceDays ?? 30}
              required
            />
          </Field>
          <Field label="Utilisateurs" hint="Hors élèves et parents. Vide : sans limite.">
            <Input
              name="maxUsers"
              type="number"
              min={1}
              defaultValue={renewed?.maxUsers ?? undefined}
            />
          </Field>
          <Field label="Dernière version autorisée" hint="1 = versions 1.x. Vide : toutes.">
            <Input
              name="maxVersion"
              type="number"
              min={0}
              defaultValue={renewed?.maxVersion ?? undefined}
            />
          </Field>
        </div>
        <div className="flex flex-col gap-2">
          {LICENSE_MODULE_KEYS.map((module) => (
            <Toggle
              key={module}
              label={LICENSE_MODULES[module]}
              checked={modules.includes(module)}
              onChange={(on) => toggle(module, on)}
            />
          ))}
          {modules.map((module) => (
            <input key={module} type="hidden" name="modules" value={module} />
          ))}
          <p className="text-[12px] text-neutral-600">
            Les classes, élèves, notes et absences sont toujours compris.
          </p>
        </div>
        <Button type="submit" icon="check" disabled={busy}>
          {renewed ? 'Émettre la nouvelle licence' : 'Émettre la licence'}
        </Button>
      </Form>
    </Section>
  );
}
