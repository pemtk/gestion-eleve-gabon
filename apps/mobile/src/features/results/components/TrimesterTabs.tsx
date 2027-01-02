import { Pressable, View } from 'react-native';
import { B } from '@/components/ui';
import { C, R } from '@/theme';

/** Choix du trimestre affiché. */
export function TrimesterTabs({
  value: trim,
  onChange: setAsked,
}: {
  value: string | undefined;
  onChange: (trimester: string) => void;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        borderWidth: 1,
        borderColor: C.divider,
        borderRadius: R.lg,
        overflow: 'hidden',
      }}
    >
      {TRIMS.map((o, i) => (
        <Pressable
          key={o.k}
          onPress={() => setAsked(o.k)}
          accessibilityRole="tab"
          accessibilityState={{ selected: trim === o.k }}
          style={{
            flex: 1,
            minHeight: 44,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: trim === o.k ? C.a[100] : 'transparent',
            borderLeftWidth: i ? 1 : 0,
            borderLeftColor: C.divider,
          }}
        >
          <B size={13.5} color={trim === o.k ? C.a[800] : C.text}>
            {o.l}
          </B>
        </Pressable>
      ))}
    </View>
  );
}

const TRIMS = [
  { k: 'T1', l: '1er trimestre' },
  { k: 'T2', l: '2ème' },
  { k: 'T3', l: '3ème' },
];
