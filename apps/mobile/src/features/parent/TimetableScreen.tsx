import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import type { TimetableEntry } from '@sge/shared';
import { TimetableView } from '@/components/timetable';
import { B, H, Loading, Muted, Screen } from '@/components/ui';
import { useApi } from '@/lib/use-api';
import { C, R } from '@/theme';

interface Child {
  studentId: string;
  name: string;
  className: string;
  entries: TimetableEntry[];
}

/** Emploi du temps des enfants rattachés : un onglet par enfant, grille de sa classe. */
export function TimetableScreen() {
  const { data: d, error } = useApi<{ children: Child[] }>('/me/timetable');
  const [selected, setSelected] = useState<string | null>(null);
  if (!d) return <Loading error={error} />;
  const child = d.children.find((c) => c.studentId === selected) ?? d.children[0];
  return (
    <Screen gap={16}>
      <H size={30}>Emploi du temps</H>
      {d.children.length === 0 ? (
        <Muted italic>Aucun enfant rattaché à votre compte.</Muted>
      ) : (
        <>
          {d.children.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {d.children.map((c) => (
                  <Pressable
                    key={c.studentId}
                    onPress={() => setSelected(c.studentId)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: child?.studentId === c.studentId }}
                    style={{
                      minHeight: 40,
                      justifyContent: 'center',
                      paddingHorizontal: 14,
                      borderRadius: R.lg,
                      borderWidth: 1,
                      borderColor: child?.studentId === c.studentId ? C.a[400] : C.divider,
                      backgroundColor: child?.studentId === c.studentId ? C.a[100] : 'transparent',
                    }}
                  >
                    <B size={13.5} color={child?.studentId === c.studentId ? C.a[800] : C.text}>
                      {c.name}
                    </B>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          )}
          {child && (
            <>
              <Muted size={13}>
                {child.name} · {child.className}
              </Muted>
              {child.entries.length === 0 ? (
                <Muted italic>
                  L’emploi du temps de la classe de {child.name} n’est pas encore publié.
                </Muted>
              ) : (
                <TimetableView entries={child.entries} />
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
