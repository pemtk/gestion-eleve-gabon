import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { addDays, dayFromIso, longDate, todayIso } from '@sge/shared';
import { C, R } from '@/theme';
import { Icon } from './icon';
import { B, Chips, Muted } from './ui';

const WEEK = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** Choix d'un jour : aujourd'hui, demain, ou n'importe quel jour suivant dans un calendrier. */
export function DayPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  /** Jour choisi (AAAA-MM-JJ). */
  value: string;
  onChange: (day: string) => void;
}) {
  const today = todayIso();
  const tomorrow = addDays(today, 1);
  const quick = value === today ? 'today' : value === tomorrow ? 'tomorrow' : 'other';
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Muted size={13}>{label}</Muted>
      <Chips
        options={[
          { key: 'today', label: 'Aujourd’hui' },
          { key: 'tomorrow', label: 'Demain' },
          { key: 'other', label: quick === 'other' ? longDate(dayFromIso(value)) : 'Autre jour' },
        ]}
        value={open ? 'other' : quick}
        onChange={(key) => {
          setOpen(key === 'other' && !open);
          if (key !== 'other') onChange(key === 'today' ? today : tomorrow);
        }}
      />
      {open && (
        <MonthGrid
          value={value}
          min={today}
          onPick={(day) => {
            onChange(day);
            setOpen(false);
          }}
        />
      )}
    </View>
  );
}

/** Un mois en grille, du lundi au dimanche ; les jours avant `min` ne se choisissent pas. */
function MonthGrid({
  value,
  min,
  onPick,
}: {
  value: string;
  min: string;
  onPick: (day: string) => void;
}) {
  const [month, setMonth] = useState((value < min ? min : value).slice(0, 7));
  const first = `${month}-01`;
  const next = addDays(first, 31).slice(0, 7);
  const previous = addDays(first, -1).slice(0, 7);
  const blanks = (dayFromIso(first).getDay() + 6) % 7;
  const length = dayFromIso(addDays(`${next}-01`, -1)).getDate();
  const title = dayFromIso(first).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return (
    <View style={{ borderWidth: 1, borderColor: C.divider, borderRadius: R.lg, padding: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <MonthArrow
          icon="chevron-left"
          label="Mois précédent"
          disabled={previous < min.slice(0, 7)}
          onPress={() => setMonth(previous)}
        />
        <B semi style={{ flex: 1, textAlign: 'center' }}>
          {title}
        </B>
        <MonthArrow icon="chevron-right" label="Mois suivant" onPress={() => setMonth(next)} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {WEEK.map((letter, index) => (
          <Muted key={index} size={12} style={{ width: `${100 / 7}%`, textAlign: 'center' }}>
            {letter}
          </Muted>
        ))}
        {Array.from({ length: blanks }, (_, index) => (
          <View key={`blank-${index}`} style={{ width: `${100 / 7}%`, height: 44 }} />
        ))}
        {Array.from({ length }, (_, index) => {
          const day = addDays(first, index);
          const on = day === value;
          const disabled = day < min;
          return (
            <Pressable
              key={day}
              onPress={() => onPick(day)}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={longDate(dayFromIso(day))}
              accessibilityState={{ selected: on, disabled }}
              style={{
                width: `${100 / 7}%`,
                height: 44,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: R.lg,
                borderWidth: on ? 1.5 : 0,
                borderColor: C.accent,
                backgroundColor: on ? C.a[100] : 'transparent',
              }}
            >
              <B size={15} color={disabled ? C.n[400] : on ? C.a[800] : C.text}>
                {index + 1}
              </B>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function MonthArrow({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: string;
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name={icon} size={20} color={disabled ? C.n[400] : C.text} />
    </Pressable>
  );
}
