import { useState } from 'react';
import { Form } from 'react-router';
import { PageHeader } from '~/components/blocks';
import {
  ActionNotice,
  Button,
  Field,
  FilePicker,
  Input,
  Section,
  Select,
  Textarea,
  Toggle,
} from '~/components/ui';
import { Icon } from '~/components/icon';
import { run, spaceApi } from '~/lib/api.server';
import { todayIso } from '@sge/shared';
import { flag, str } from '~/lib/form';
import type { Route } from './+types/reports';

type Report = {
  id: string;
  school: string;
  date: string;
  text: string;
  attachment: { id: string; name: string } | null;
};

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'agent');
  const [reports, schools] = await Promise.all([
    api.get<Report[]>('/agent/reports'),
    api.get<{ id: string; name: string }[]>('/agent/schools'),
  ]);
  return {
    reports,
    schools,
    asked: new URL(request.url).searchParams.get('ecole') ?? undefined,
    today: todayIso(),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'agent');
  const fd = await request.formData();
  return run(
    async () =>
      api.post('/agent/reports', {
        schoolId: str(fd, 'school'),
        date: str(fd, 'date'),
        observations: str(fd, 'observations'),
        attachmentFileId: await api.uploadIfAny(fd, 'file', 'report'),
        visibleToSchool: flag(fd, 'visible'),
      }),
    'Compte-rendu enregistré. Il est visible par l’administrateur plateforme.',
  );
}

/** Comptes-rendus de visite de l'agent : saisie et historique. */
export default function Reports({ loaderData: d, actionData }: Route.ComponentProps) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <PageHeader kicker="Comptes-rendus de visite" title="Nouveau compte-rendu" />
      <ActionNotice result={actionData ?? undefined} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Section title="Observations de la visite">
          <Form method="post" encType="multipart/form-data" className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="École">
                <Select name="school" defaultValue={d.asked} required>
                  {d.schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Date de la visite">
                <Input name="date" type="date" defaultValue={d.today} max={d.today} required />
              </Field>
            </div>
            <Field label="Observations">
              <Textarea
                name="observations"
                rows={7}
                required
                placeholder="Ce que vous avez constaté, les décisions prises, les points à suivre."
              />
            </Field>
            <FilePicker name="file" kind="report" label="Joindre une photo ou un document" />
            <Toggle
              name="visible"
              label="Visible par l’école"
              sub="L’administrateur plateforme le voit toujours"
              checked={visible}
              onChange={setVisible}
            />
            <div className="flex justify-end">
              <Button type="submit" icon="save">
                Enregistrer
              </Button>
            </div>
          </Form>
        </Section>
        <Section title="Comptes-rendus précédents">
          {!d.reports.length && (
            <p className="text-[13.5px] italic text-neutral-600">
              Aucun compte-rendu pour l’instant.
            </p>
          )}
          {d.reports.map((r) => (
            <div key={r.id} className="border-t border-divider py-3 text-[13.5px]">
              <div className="font-semibold">
                {r.school} · {r.date}
              </div>
              <div className="text-neutral-700">{r.text}</div>
              {r.attachment && (
                <a
                  href={`/fichiers/${r.attachment.id}`}
                  download
                  className="mt-1 inline-flex items-center gap-1.5 text-[13px] text-accent-800"
                >
                  <Icon name="paperclip" size={13} />
                  {r.attachment.name}
                </a>
              )}
            </div>
          ))}
        </Section>
      </div>
    </>
  );
}
