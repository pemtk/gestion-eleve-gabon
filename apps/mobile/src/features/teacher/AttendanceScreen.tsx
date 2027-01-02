import { View } from 'react-native';
import { Btn, Card, Chips, Header, Loading, Muted, Num, Screen, Seg } from '@/components/ui';
import { ClassPicker } from './components/ClassPicker';
import { NoClassNotice } from './components/NoClassNotice';
import { ErrorNote, SuccessNote } from './components/Notices';
import { RollRow } from './components/RollRow';
import { useClassPicker } from './use-class-picker';
import { useRoll } from './use-roll';

const COUNTERS = [
  ['P', 'présent'],
  ['A', 'absent'],
  ['R', 'en retard'],
] as const;

/** Appel d'un cours : présent, absent ou en retard, avec justification (§6.5). */
export function AttendanceScreen() {
  const { classes, current, selected, select, error: classError } = useClassPicker();
  const roll = useRoll(current);
  if (classes && !classes.length) return <NoClassNotice />;
  if (!current) return <Loading error={classError} />;
  const { rows, lesson } = roll;
  return (
    <Screen gap={14}>
      <Header
        title={`Appel · ${current.name}`}
        sub={`${roll.date === 'today' ? 'Aujourd’hui' : 'Hier'} · ${lesson?.subject ?? current.subject}`}
      />
      <ClassPicker
        classes={classes}
        selected={selected}
        onSelect={(id) => {
          roll.restart();
          select(id);
        }}
      />
      <Seg
        value={roll.date}
        onChange={roll.setDate}
        options={[
          { key: 'today', label: 'Aujourd’hui', icon: 'calendar' },
          { key: 'yesterday', label: 'Hier', icon: 'calendar-days' },
        ]}
      />
      {roll.lessons && roll.lessons.length > 1 && (
        <View style={{ gap: 8 }}>
          <Muted size={13}>Cours</Muted>
          <Chips
            options={roll.lessons.map((row) => ({
              key: row.lesson,
              label: row.done ? `${row.lesson} · fait` : row.lesson,
            }))}
            value={lesson?.lesson ?? null}
            onChange={roll.setLesson}
          />
        </View>
      )}
      {!rows ? (
        <Loading error={roll.error} />
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {COUNTERS.map(([status, label]) => {
              const count = rows.filter((row) => row.status === status).length;
              return (
                <Card key={status} style={{ flex: 1, alignItems: 'center', padding: 10 }}>
                  <Num size={28}>{count}</Num>
                  <Muted size={12}>{status !== 'R' && count > 1 ? `${label}s` : label}</Muted>
                </Card>
              );
            })}
          </View>
          <Btn
            variant="secondary"
            size="md"
            icon="check-check"
            label="Tout le monde est présent"
            onPress={roll.allPresent}
          />
          {rows.map((row) => (
            <RollRow
              key={row.studentId}
              entry={row}
              onChange={(patch) => roll.change(row.studentId, patch)}
            />
          ))}
          {roll.saved && <SuccessNote text={roll.saved} />}
          <ErrorNote text={roll.problem} />
          <Btn label="Enregistrer l’appel" onPress={roll.save} />
          <Muted size={12.5} style={{ textAlign: 'center' }}>
            Les parents des élèves absents ou en retard seront prévenus.
          </Muted>
        </>
      )}
    </Screen>
  );
}
