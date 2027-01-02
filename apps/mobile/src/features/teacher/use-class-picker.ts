import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useApi } from '@/lib/use-api';
import type { TeacherClass } from './types';

/** Une affectation = une classe et une matière : un enseignant peut avoir deux matières dans la même classe. */
export const assignmentKey = (c: TeacherClass) => `${c.id}|${c.subject}`;

/**
 * Classes de l'enseignant (ses affectations) et choix de l'affectation active.
 * `?classId=` dans l'adresse force la classe ; sinon la classe principale, ou la première, est choisie.
 */
export function useClassPicker() {
  const { classId } = useLocalSearchParams<{ classId?: string }>();
  const { data: classes, error } = useApi<TeacherClass[]>('/me/teacher/classes');
  const [picked, setPicked] = useState<string | null>(null);
  const current =
    classes?.find((c) => assignmentKey(c) === picked) ??
    classes?.find((c) => c.id === classId) ??
    classes?.find((c) => c.principal) ??
    classes?.[0] ??
    null;
  return {
    classes,
    current,
    selected: current && assignmentKey(current),
    select: setPicked,
    error,
  };
}
