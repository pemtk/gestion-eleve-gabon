import { useState } from 'react';
import { addDays, todayIso, type RollLesson } from '@sge/shared';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';
import { errorMessage } from './format';
import type { RollEntry, TeacherClass } from './types';

export const UNJUSTIFIED = 'Non justifié';

/** Appel d'un cours : jour, cours de l'emploi du temps, statut et motif de chaque élève, envoi (possible hors ligne). */
export function useRoll(current: TeacherClass | null) {
  const { send } = useSession();
  const [date, setDate] = useState<'today' | 'yesterday'>('today');
  const [picked, setPicked] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const day = date === 'today' ? todayIso() : addDays(todayIso(), -1);
  const query = current ? `classId=${encodeURIComponent(current.id)}&date=${day}` : null;
  const lessons = useApi<RollLesson[]>(query && `/me/teacher/attendance/lessons?${query}`);
  const lesson =
    lessons.data?.find((row) => row.lesson === picked) ??
    lessons.data?.find((row) => !row.done) ??
    lessons.data?.[0] ??
    null;
  const roll = useApi<RollEntry[]>(
    lesson && `/me/teacher/attendance?${query}&lesson=${encodeURIComponent(lesson.lesson)}`,
  );

  const change = (studentId: string, patch: Partial<RollEntry>) =>
    roll.data &&
    roll.setData(
      roll.data.map((row) => (row.studentId === studentId ? { ...row, ...patch } : row)),
    );

  const save = async () => {
    if (!current || !lesson || !roll.data) return;
    setProblem(null);
    try {
      const res = await send(
        'POST',
        '/me/teacher/attendance',
        {
          classId: current.id,
          date: day,
          lesson: lesson.lesson,
          entries: roll.data.map(({ studentId, status, justification }) => ({
            studentId,
            status,
            justification: status !== 'P' && justification ? justification : undefined,
          })),
        },
        `Appel du ${day} · ${current.name} · ${lesson.lesson}`,
      );
      setPicked(lesson.lesson);
      setSaved(
        res.queued
          ? 'Appel gardé sur le téléphone. Il partira dès le retour du réseau.'
          : 'Appel enregistré. Les parents des absents et retardataires sont prévenus.',
      );
      if (!res.queued) void lessons.reload();
    } catch (e) {
      setProblem(errorMessage(e, 'Enregistrement impossible.'));
    }
  };

  /** Changer de jour ou de cours efface la confirmation de l'appel précédent. */
  const restart = () => {
    setSaved(null);
    setProblem(null);
  };
  return {
    date,
    setDate: (next: 'today' | 'yesterday') => {
      restart();
      setPicked(null);
      setDate(next);
    },
    lessons: lessons.data,
    lesson,
    setLesson: (next: string) => {
      restart();
      setPicked(next);
    },
    rows: roll.data,
    error: lessons.error ?? roll.error,
    change,
    allPresent: () => roll.data && roll.setData(roll.data.map((row) => ({ ...row, status: 'P' }))),
    save,
    saved,
    problem,
    restart,
  };
}
