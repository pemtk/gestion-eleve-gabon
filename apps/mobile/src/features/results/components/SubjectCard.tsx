import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatGrade, plural } from '@sge/shared';
import { Icon } from '@/components/icon';
import { B, H, Muted, Num } from '@/components/ui';
import { C, R } from '@/theme';
import type { SubjectResult } from '../types';

/** Une matière : sa moyenne et, une fois ouverte, chaque note avec son commentaire. */
export function SubjectCard({ subject }: { subject: SubjectResult }) {
  const [open, setOpen] = useState(false);
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: C.divider,
        borderRadius: R.lg,
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          padding: 14,
          minHeight: 60,
        }}
      >
        <View style={{ flex: 1 }}>
          <H size={19} semi>
            {subject.subject}
          </H>
          <Muted size={12}>
            {plural(subject.notes.length, 'note')} · coef. {subject.coefficient}
          </Muted>
        </View>
        <Num size={26}>{formatGrade(subject.average)}</Num>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.n[600]} />
      </Pressable>
      {open &&
        subject.notes.map((n) => (
          <View
            key={n.label}
            style={{
              padding: 14,
              borderTopWidth: 1,
              borderTopColor: C.divider,
              gap: 2,
              backgroundColor: C.n[100],
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <B size={14}>{n.label}</B>
              <Num size={22}>
                {formatGrade(n.value)}
                <Text style={{ fontSize: 13, color: C.n[600] }}>/20</Text>
              </Num>
            </View>
            <Muted size={12}>{n.meta}</Muted>
            {!!n.comment && (
              <B size={13} italic color={C.n[800]}>
                « {n.comment} »
              </B>
            )}
          </View>
        ))}
    </View>
  );
}
