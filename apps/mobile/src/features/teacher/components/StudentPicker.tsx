import { useState } from 'react';
import { Avatar, B, Field, ListRow, Loading, Muted } from '@/components/ui';
import { useApi } from '@/lib/use-api';
import { useClassPicker } from '../use-class-picker';
import { ClassPicker } from './ClassPicker';

/** Choisir un élève dans une de ses classes. */
export function StudentPicker({
  onPick,
}: {
  onPick: (student: { id: string; name: string }) => void;
}) {
  const { classes, current, selected, select, error: classError } = useClassPicker();
  const [search, setSearch] = useState('');
  const { data, error } = useApi<{ id: string; name: string; initials: string }[]>(
    current ? `/me/teacher/classes/${current.id}/students` : null,
  );
  if (classes && !classes.length) return <Muted>Aucune classe ne vous est encore affectée.</Muted>;
  if (!data) return <Loading error={error ?? classError} />;
  const wanted = search.trim().toLowerCase();
  return (
    <>
      <ClassPicker classes={classes} selected={selected} onSelect={select} />
      <Field label="Chercher un élève" value={search} onChangeText={setSearch} />
      {data
        .filter((student) => student.name.toLowerCase().includes(wanted))
        .map((student) => (
          <ListRow
            key={student.id}
            onPress={() => onPick(student)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <Avatar initials={student.initials} size={38} />
            <B style={{ flex: 1 }}>{student.name}</B>
          </ListRow>
        ))}
    </>
  );
}
