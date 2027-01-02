import { View } from 'react-native';
import { Chips, Muted } from '@/components/ui';
import type { TeacherClass } from '../types';
import { assignmentKey } from '../use-class-picker';

interface Props {
  classes: TeacherClass[] | null | undefined;
  /** Affectation choisie (classe et matière). */
  selected: string | null;
  onSelect: (key: string) => void;
  /** Distinguer deux matières dans la même classe (notes, tâches) ; sinon chaque classe paraît une fois. */
  withSubject?: boolean;
}

/** Sélecteur de classe, affiché seulement quand l'enseignant a plusieurs choix. */
export function ClassPicker({ classes, selected, onSelect, withSubject = false }: Props) {
  const twice = (c: TeacherClass) => classes!.filter((other) => other.id === c.id).length > 1;
  const options = (classes ?? []).filter(
    (c, index, all) => withSubject || all.findIndex((other) => other.id === c.id) === index,
  );
  if (options.length < 2) return null;
  return (
    <View style={{ gap: 8 }}>
      <Muted size={13}>Classe</Muted>
      <Chips
        options={options.map((c) => ({
          key: assignmentKey(c),
          label: withSubject && twice(c) ? `${c.name} · ${c.subject}` : c.name,
        }))}
        value={selected}
        onChange={onSelect}
      />
    </View>
  );
}
