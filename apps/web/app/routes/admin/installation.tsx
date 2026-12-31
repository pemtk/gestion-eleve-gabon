import { Form } from 'react-router';
import type { InstallationView } from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { BackupCard } from '~/components/licensing/BackupCard';
import { LicenseSummary } from '~/components/licensing/LicenseSummary';
import {
  ActionNotice,
  Button,
  Field,
  Input,
  Section,
  Tag,
  Textarea,
  toneOf,
} from '~/components/ui';
import { run, spaceApi } from '~/lib/api.server';
import { str } from '~/lib/form';
import type { Route } from './+types/installation';

const LATE_MS = 48 * 3_600_000;
const MAX_FILE = 20_000;

export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'admin');
  const view = await api.get<InstallationView>('/admin/installation');
  const { backup } = view;
  return { ...view, backupLate: !!backup && Date.now() - Date.parse(backup.at) > LATE_MS };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'admin');
  const fd = await request.formData();
  const file = fd.get('file');
  const code =
    file instanceof File && file.size && file.size < MAX_FILE ? await file.text() : str(fd, 'code');
  return run(() => api.post('/admin/installation/license', { code }), 'Licence installée.');
}

/** Serveur de l'école : licence en place, places utilisées, version et sauvegardes. */
export default function Installation({ loaderData: d, actionData }: Route.ComponentProps) {
  return (
    <>
      <PageHeader kicker="Installation" title="Licence et serveur" />
      <ActionNotice result={actionData ?? undefined} />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          <Section>
            <div className="mb-3 flex flex-wrap items-start gap-2">
              <h2 className="min-w-0 flex-1 text-[21px]">{d.license?.client ?? 'Licence'}</h2>
              <Tag tone={toneOf(d.state.status)}>{d.state.status}</Tag>
            </div>
            {d.license ? (
              <LicenseSummary license={d.license} usedSeats={d.usedSeats} />
            ) : (
              <p className="text-[13.5px] text-neutral-700">
                Envoyez l’identifiant ci-dessous à l’éditeur : il vous remet un fichier de licence.
              </p>
            )}
            <div className="mt-4 border-t border-divider pt-3 text-[13.5px]">
              <div className="text-neutral-600">Identifiant de cette installation</div>
              <div className="tnum break-all select-all">{d.installationId}</div>
              {d.version && (
                <div className="mt-2 text-neutral-600">Scovia, version {d.version}</div>
              )}
            </div>
          </Section>
          <BackupCard backup={d.backup} late={d.backupLate} />
        </div>
        <Section title={d.license ? 'Remplacer la licence' : 'Installer la licence'}>
          <Form
            method="post"
            encType="multipart/form-data"
            key={d.license?.id}
            className="flex flex-col gap-3.5"
          >
            <Field label="Fichier de licence">
              <Input name="file" type="file" accept=".txt,text/plain" className="py-2" />
            </Field>
            <Field label="Ou son contenu, copié-collé">
              <Textarea name="code" placeholder="SCOVIA1.…" autoComplete="off" />
            </Field>
            <Button type="submit" icon="check">
              Installer
            </Button>
            <p className="text-[12px] text-neutral-600">
              Le contrôle se fait sur ce serveur, sans Internet. Aucune donnée n’est envoyée à
              l’éditeur.
            </p>
          </Form>
        </Section>
      </div>
    </>
  );
}
