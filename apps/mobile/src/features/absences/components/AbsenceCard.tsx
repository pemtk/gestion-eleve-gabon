import { useState } from 'react';
import { View } from 'react-native';
import { dayFromIso, JUSTIFICATIONS, longDate, type ChildAbsence } from '@sge/shared';
import { B, Btn, Card, Chips, Field, Muted } from '@/components/ui';
import { C } from '@/theme';

type Reason = (typeof JUSTIFICATIONS)[number];

interface Props {
  day: ChildAbsence;
  onExplain: (date: string, reason: string, note: string) => Promise<void>;
}

/** Une journée d'absence ou de retard : ce que l'école a noté, et le motif du parent. */
export function AbsenceCard({ day, onExplain }: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason | null>(day.reason as Reason | null);
  const [note, setNote] = useState(day.note);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setError(null);
    try {
      await onExplain(day.date, reason!, note.trim());
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Envoi impossible.');
    }
  };
  const state = day.justification
    ? `Justifiée par l’école : ${day.justification.toLowerCase()}.`
    : day.reason
      ? `Motif envoyé : ${[day.reason, day.note].filter(Boolean).join(', ')}. En attente de l’école.`
      : 'Pas encore de motif.';
  return (
    <Card style={{ gap: 10 }}>
      <View>
        <B semi>{longDate(dayFromIso(day.date))}</B>
        <Muted size={12.5}>
          {[day.status === 'A' ? 'Absence' : 'Retard', ...day.lessons].join(' · ')}
        </Muted>
      </View>
      <B size={13.5} color={day.justification ? C.n[700] : C.a[800]}>
        {state}
      </B>
      {!day.justification && !open && (
        <Btn
          variant="secondary"
          size="md"
          label={day.reason ? 'Modifier le motif' : 'Donner le motif'}
          onPress={() => setOpen(true)}
        />
      )}
      {open && (
        <>
          <Chips
            options={JUSTIFICATIONS.map((label) => ({ key: label, label }))}
            value={reason}
            onChange={setReason}
          />
          <Field
            label={reason === 'Autre' ? 'Précisez le motif' : 'Précision (facultatif)'}
            value={note}
            onChangeText={setNote}
            multiline
          />
          {error && (
            <B size={13.5} color={C.a[800]}>
              {error}
            </B>
          )}
          <Btn
            size="md"
            label="Envoyer à l’école"
            onPress={submit}
            disabled={!reason || (reason === 'Autre' && !note.trim())}
          />
        </>
      )}
    </Card>
  );
}
