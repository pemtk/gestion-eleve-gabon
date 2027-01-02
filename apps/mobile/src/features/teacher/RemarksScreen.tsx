import { View } from 'react-native';
import { formatGrade, MAX_REMARK } from '@sge/shared';
import { Btn, Field, Header, Loading, Muted, Screen, Seg } from '@/components/ui';
import { ClassPicker } from './components/ClassPicker';
import { NoClassNotice } from './components/NoClassNotice';
import { ErrorNote, SuccessNote } from './components/Notices';
import { useClassPicker } from './use-class-picker';
import { useRemarks } from './use-remarks';

/** Appréciation de chaque élève pour le trimestre, reprise sur son bulletin. */
export function RemarksScreen() {
  const { classes, current, selected, select, error: classError } = useClassPicker();
  const remarks = useRemarks(current);
  if (classes && !classes.length) return <NoClassNotice />;
  if (!remarks.data || !current) return <Loading error={remarks.error ?? classError} />;
  return (
    <Screen gap={14}>
      <Header
        title={`Appréciations · ${current.name}`}
        sub={`${current.subject}, pour le bulletin`}
      />
      <ClassPicker
        withSubject
        classes={classes}
        selected={selected}
        onSelect={(id) => {
          remarks.reset();
          select(id);
        }}
      />
      <Seg
        value={remarks.data.trimester}
        onChange={remarks.pickTrimester}
        options={[
          { key: 'T1', label: '1er trim.' },
          { key: 'T2', label: '2ème' },
          { key: 'T3', label: '3ème' },
        ]}
      />
      <Muted size={13}>Facultatif : une phrase par élève.</Muted>
      {remarks.data.students.map((student) => (
        <View key={student.id}>
          <Field
            label={`${student.name} · ${student.average === null ? 'sans note' : `${formatGrade(student.average)}/20`}`}
            value={remarks.drafts[student.id] ?? student.text}
            onChangeText={(text) => remarks.write(student.id, text)}
            maxLength={MAX_REMARK}
          />
        </View>
      ))}
      {remarks.saved && <SuccessNote text={remarks.saved} />}
      <ErrorNote text={remarks.problem} />
      <Btn
        icon="check"
        label="Enregistrer les appréciations"
        onPress={remarks.save}
        disabled={!remarks.canSave}
      />
    </Screen>
  );
}
