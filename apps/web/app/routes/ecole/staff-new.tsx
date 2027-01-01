import type { StaffStructure } from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { StaffForm } from '~/components/staff/StaffForm';
import { staffBody } from '~/components/staff/form-data';
import { ActionNotice } from '~/components/ui';
import { redirect, run, spaceApi } from '~/lib/api.server';
import { useSchoolName } from '~/lib/school';
import type { Route } from './+types/staff-new';

/** Création d'un dossier du personnel ; il s'ouvre ensuite sur ses contrats. */
export async function loader({ request }: Route.LoaderArgs) {
  const api = await spaceApi(request, 'ecole');
  return { structure: await api.get<StaffStructure>('/school/staff-structure') };
}

export async function action({ request }: Route.ActionArgs) {
  const api = await spaceApi(request, 'ecole');
  const body = staffBody(await request.formData());
  return run(async () => {
    const { id } = await api.post<{ id: string }>('/school/staff', body);
    // Sans le droit de voir les salaires, la fiche s'ouvre sur l'onglet « Dossier ».
    throw redirect(`/ecole/personnel/${id}?tab=contrats`);
  }, '');
}

export default function NewStaff({ loaderData, actionData }: Route.ComponentProps) {
  const school = useSchoolName();
  return (
    <>
      <PageHeader kicker={`Personnel · ${school}`} title="Nouveau dossier" />
      <ActionNotice result={actionData ?? undefined} />
      <StaffForm structure={loaderData.structure} />
    </>
  );
}
