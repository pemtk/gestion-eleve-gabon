import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { JUSTIFICATIONS } from '@sge/shared';
import { Avatar, B, Btn, Chips } from '@/components/ui';
import { C, R } from '@/theme';
import type { RollEntry } from '../types';
import { UNJUSTIFIED } from '../use-roll';

const REASONS = [...JUSTIFICATIONS, UNJUSTIFIED];

/** Un élève dans l'appel : présent, absent ou en retard, avec un motif si besoin. */
export function RollRow({
  entry: r,
  onChange,
}: {
  entry: RollEntry;
  onChange: (patch: Partial<RollEntry>) => void;
}) {
  const [open, setOpen] = useState(false);
  const reason = r.justification ?? UNJUSTIFIED;
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: C.divider, paddingBottom: 8, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar initials={r.initials} size={38} />
        <B style={{ flex: 1 }} numberOfLines={1}>
          {r.name}
        </B>
        {(['P', 'A', 'R'] as const).map((k) => (
          <Pressable
            key={k}
            onPress={() => onChange({ status: k })}
            accessibilityRole="radio"
            accessibilityLabel={`${r.name} : ${{ P: 'présent', A: 'absent', R: 'en retard' }[k]}`}
            accessibilityState={{ selected: r.status === k }}
            style={{
              width: 44,
              height: 44,
              borderRadius: R.lg,
              borderWidth: 1,
              borderColor: r.status === k ? C.accent : C.divider,
              backgroundColor: r.status === k ? (k === 'P' ? C.a[100] : C.a[200]) : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <B semi color={r.status === k ? C.a[800] : C.n[600]}>
              {k}
            </B>
          </Pressable>
        ))}
      </View>
      {r.status !== 'P' && (
        <View style={{ marginLeft: 48, gap: 6 }}>
          <Btn
            variant="link"
            label={
              reason !== UNJUSTIFIED
                ? `Justifié : ${reason.toLowerCase()}`
                : 'Ajouter une justification'
            }
            onPress={() => setOpen(!open)}
          />
          {open && (
            <Chips
              options={REASONS.map((j) => ({ key: j, label: j }))}
              value={reason}
              onChange={(j) => {
                onChange({ justification: j === UNJUSTIFIED ? null : j });
                setOpen(false);
              }}
            />
          )}
        </View>
      )}
    </View>
  );
}
