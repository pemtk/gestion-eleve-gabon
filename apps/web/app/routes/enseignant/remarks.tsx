import { Form, useNavigation, useSearchParams } from 'react-router';
import { formatGrade, MAX_REMARK, plural, TRIMESTER_LABELS } from '@sge/shared';
import { PageHeader } from '~/components/blocks';
import { ClassPicker } from '~/components/teacher/ClassPicker';
import { GradeTabs } from '~/components/teacher/GradeTabs';
import { NoClass } from '~/components/teacher/NoClass';
import { ActionNotice, Button, Input, Section, Select } from '~/components/ui';
import { run } from '~/lib/api.server';
import { str } from '~/lib/form';
import { classContext } from '~/lib/teacher.server';
import type { Route } from './+types/remarks';

interface Remarks {
  trimester: string;
  students: { id: string; name: string; average: number | null; text: string }[];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { api, classes, selected } = await classContext(request);
  if (!selected) return { classes, selected, remarks: null };
  const query = new URLSearchParams({
    classId: selected.id,
    subject: selected.subject,
    trimester: new URL(request.url).searchParams.get('trimestre') ?? '',
  });
  return { classes, selected, remarks: await api.get<Remarks>(`/me/teacher/remarks?${query}`) };
}

export async function action({ request }: Route.ActionArgs) {
  const { api, selected } = await classContext(request);
  if (!selected) return { ok: false as const, error: 'Choisissez une de vos classes.' };
  const fd = await request.formData();
  return run(
    () =>
      api.put('/me/teacher/remarks', {
        classId: selected.id,
        subject: selected.subject,
        trimester: str(fd, 'trimester'),
        remarks: [...fd.keys()]
          .filter((key) => key.startsWith('remark-'))
          .map((key) => ({ studentId: key.slice('remark-'.length), text: str(fd, key) })),
      }),
    'Appréciations enregistrées : elles figureront sur les bulletins.',
  );
}

/** Appréciation de chaque élève pour le trimestre, dans la matière de l'enseignant ; reprise sur le bulletin. */
export default function RemarksPage({
  loaderData: { classes, selected, remarks },
  actionData,
}: Route.ComponentProps) {
  const [params, setParams] = useSearchParams();
  const navigation = useNavigation();
  return (
    <>
      <PageHeader kicker="Enseignant" title="Notes" />
      <GradeTabs active="appreciations" />
      {!selected || !remarks ? (
        <NoClass />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <ClassPicker classes={classes} selected={selected} />
            <label className="flex items-center gap-2 text-[13px] text-neutral-700">
              Trimestre
              <Select
                value={remarks.trimester}
                onChange={(event) => {
                  const next = new URLSearchParams(params);
                  next.set('trimestre', event.target.value);
                  setParams(next);
                }}
                className="!w-auto"
              >
                {Object.entries(TRIMESTER_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </label>
          </div>
          <ActionNotice result={actionData ?? undefined} />
          <Form
            method="post"
            key={`${selected.id}${selected.subject}${remarks.trimester}`}
            className="flex flex-col gap-5"
          >
            <input type="hidden" name="trimester" value={remarks.trimester} />
            <Section
              title={plural(remarks.students.length, 'élève')}
              note="Facultatif, une phrase par élève"
              className="!px-0 !pb-0"
            >
              <ul>
                {remarks.students.map((student) => (
                  <li
                    key={student.id}
                    className="grid grid-cols-[minmax(0,1fr)_4rem] items-center gap-3 border-t border-divider px-5 py-2.5 text-[14px] sm:grid-cols-[minmax(0,1fr)_4rem_minmax(0,2fr)]"
                  >
                    {student.name}
                    <span className="tnum text-right font-heading text-[20px]">
                      {student.average === null ? '–' : formatGrade(student.average)}
                    </span>
                    <Input
                      name={`remark-${student.id}`}
                      defaultValue={student.text}
                      maxLength={MAX_REMARK}
                      aria-label={`Appréciation de ${student.name}`}
                      placeholder="Ex. Travail sérieux, à poursuivre"
                      className="col-span-2 sm:col-span-1"
                    />
                  </li>
                ))}
              </ul>
            </Section>
            <div className="flex justify-end">
              <Button type="submit" icon="check" disabled={navigation.state !== 'idle'}>
                Enregistrer les appréciations
              </Button>
            </div>
          </Form>
        </>
      )}
    </>
  );
}
