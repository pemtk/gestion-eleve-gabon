import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SCHOOL_DAYS, WEEKDAY_LABELS, WEEKDAY_SHORT, type TimetableEntry } from '@sge/shared';
import { B, Card, Muted } from '@/components/ui';
import { C, R } from '@/theme';

/**
 * Emploi du temps en lecture : onglets de jour (lundi–samedi) et créneaux du jour choisi,
 * puis les créneaux exceptionnels datés. Partagé par les écrans prof, élève et parent.
 */
export function TimetableView({
  entries,
  showClass = false,
}: {
  entries: TimetableEntry[];
  /** Afficher le nom de la classe sur chaque créneau (vue enseignant, toutes classes). */
  showClass?: boolean;
}) {
  const today = new Date().getDay(); // 0 = dimanche → ISO 7
  const isoToday = today === 0 ? 7 : today;
  const [day, setDay] = useState(SCHOOL_DAYS.includes(isoToday as 1) ? isoToday : 1);
  const recurring = entries.filter((e) => e.dayOfWeek != null);
  const dated = entries
    .filter((e) => e.date != null)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  const slots = recurring
    .filter((e) => e.dayOfWeek === day)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {SCHOOL_DAYS.map((d) => (
          <Pressable
            key={d}
            onPress={() => setDay(d)}
            accessibilityRole="tab"
            accessibilityState={{ selected: day === d }}
            style={{
              flex: 1,
              minHeight: 44,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: R.lg,
              borderWidth: 1,
              borderColor: day === d ? C.a[400] : C.divider,
              backgroundColor: day === d ? C.a[100] : 'transparent',
            }}
          >
            <B size={13} color={day === d ? C.a[800] : C.text}>
              {WEEKDAY_SHORT[d]}
            </B>
          </Pressable>
        ))}
      </View>
      {slots.length === 0 ? (
        <Muted italic>Pas de cours le {WEEKDAY_LABELS[day]?.toLowerCase()}.</Muted>
      ) : (
        slots.map((e) => <SlotRow key={e.id} e={e} showClass={showClass} />)
      )}
      {dated.length > 0 && (
        <View style={{ gap: 8 }}>
          <B size={13.5} color={C.n[700]}>
            Créneaux exceptionnels
          </B>
          {dated.map((e) => (
            <SlotRow
              key={e.id}
              e={e}
              showClass={showClass}
              dateLabel={new Date(`${e.date}T12:00:00`).toLocaleDateString('fr-FR', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
            />
          ))}
        </View>
      )}
    </View>
  );
}

/** Un créneau : horaires, matière, enseignant, salle. */
function SlotRow({
  e,
  showClass,
  dateLabel,
}: {
  e: TimetableEntry;
  showClass: boolean;
  dateLabel?: string;
}) {
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 52 }}>
        <B size={13.5}>{e.startTime}</B>
        <Muted size={12}>{e.endTime}</Muted>
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <B size={15.5}>{e.subject}</B>
        {!!e.teacherName && <Muted size={12.5}>{e.teacherName}</Muted>}
        {showClass && !!e.className && <Muted size={12.5}>Classe de {e.className}</Muted>}
        {!!dateLabel && (
          <Muted size={12.5} italic>
            {dateLabel}
          </Muted>
        )}
      </View>
      {!!e.room && <Muted size={12.5}>{e.room}</Muted>}
    </Card>
  );
}
