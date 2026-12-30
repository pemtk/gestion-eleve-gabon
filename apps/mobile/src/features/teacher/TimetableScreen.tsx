import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import type { TimetableEntry } from '@sge/shared';
import { TimetableView } from '@/components/timetable';
import { B, H, Loading, Muted, Screen } from '@/components/ui';
import { useApi } from '@/lib/use-api';
import { C, R } from '@/theme';

/** Emploi du temps de l'enseignant : ses créneaux (toutes classes) ou la grille complète d'une de ses classes. */
export function TimetableScreen() {
  const [classId, setClassId] = useState('');
  const { data: mine, error } = useApi<{
    entries: TimetableEntry[];
    classes: { id: string; name: string }[];
  }>('/me/timetable');
  const { data: classEntries } = useApi<TimetableEntry[]>(
    classId ? `/me/teacher/classes/${classId}/timetable` : null,
  );
  if (!mine) return <Loading error={error} />;
  const entries = classId ? (classEntries ?? []) : mine.entries;
  return (
    <Screen gap={16}>
      <H size={30}>Emploi du temps</H>
      {mine.classes.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="Mes cours" active={!classId} onPress={() => setClassId('')} />
            {mine.classes.map((c) => (
              <Chip
                key={c.id}
                label={c.name}
                active={classId === c.id}
                onPress={() => setClassId(c.id)}
              />
            ))}
          </View>
        </ScrollView>
      )}
      {entries.length === 0 ? (
        <Muted italic>
          L’administration n’a pas encore saisi{' '}
          {classId ? 'l’emploi du temps de cette classe' : 'vos cours'}.
        </Muted>
      ) : (
        <TimetableView entries={entries} showClass={!classId} />
      )}
    </Screen>
  );
}

/** Pastille de sélection de vue (mes cours / une classe). */
function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={{
        minHeight: 40,
        justifyContent: 'center',
        paddingHorizontal: 14,
        borderRadius: R.lg,
        borderWidth: 1,
        borderColor: active ? C.a[400] : C.divider,
        backgroundColor: active ? C.a[100] : 'transparent',
      }}
    >
      <B size={13.5} color={active ? C.a[800] : C.text}>
        {label}
      </B>
    </Pressable>
  );
}
