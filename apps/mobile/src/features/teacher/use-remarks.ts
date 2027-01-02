import { useState } from 'react';
import { plural, type Trimester } from '@sge/shared';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';
import { errorMessage } from './format';
import type { TeacherClass } from './types';

interface Remarks {
  trimester: Trimester;
  students: { id: string; name: string; average: number | null; text: string }[];
}

/** Appréciations du bulletin pour une classe et un trimestre ; seules celles qui ont changé sont envoyées, même hors ligne. */
export function useRemarks(current: TeacherClass | null) {
  const { send } = useSession();
  const [chosen, setChosen] = useState<Trimester | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { data, error } = useApi<Remarks>(
    current
      ? `/me/teacher/remarks?classId=${current.id}&subject=${encodeURIComponent(current.subject)}&trimester=${chosen ?? ''}`
      : null,
  );
  const reset = () => {
    setDrafts({});
    setSaved(null);
    setProblem(null);
  };
  const changed = (data?.students ?? []).filter(
    (student) => drafts[student.id] !== undefined && drafts[student.id] !== student.text,
  );
  const save = async () => {
    if (!current || !data) return;
    setProblem(null);
    try {
      const { queued } = await send(
        'PUT',
        '/me/teacher/remarks',
        {
          classId: current.id,
          subject: current.subject,
          trimester: data.trimester,
          remarks: changed.map(({ id }) => ({ studentId: id, text: drafts[id]! })),
        },
        `Appréciations · ${current.name}`,
      );
      setSaved(
        queued
          ? 'Appréciations gardées sur le téléphone ; elles partiront au retour du réseau.'
          : `${plural(changed.length, 'appréciation enregistrée', 'appréciations enregistrées')} : elles figureront sur les bulletins.`,
      );
    } catch (e) {
      setProblem(errorMessage(e, 'Enregistrement impossible.'));
    }
  };
  return {
    data,
    error,
    drafts,
    saved,
    problem,
    canSave: changed.length > 0,
    write: (id: string, text: string) => {
      setSaved(null);
      setDrafts((all) => ({ ...all, [id]: text }));
    },
    pickTrimester: (trimester: Trimester) => {
      reset();
      setChosen(trimester);
    },
    reset,
    save,
  };
}
