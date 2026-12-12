import { Pressable, TextInput, View } from 'react-native';
import { COUNTRIES } from '@sge/shared';
import { B, Muted } from '@/components/ui';
import { C, F, R } from '@/theme';

/** Champ de numéro de téléphone : sélecteur du pays (indicatif) puis saisie nationale. */
export const PhoneField = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) => {
  const dial = COUNTRIES.map((c) => c.dialCode).find((d) => value.startsWith(`+${d}`));
  const national = dial ? value.slice(dial.length + 1) : value;
  const emit = (code: string, nat: string) => onChange(`+${code}${nat.replace(/\D/g, '')}`);
  return (
    <View style={{ gap: 7 }}>
      <Muted size={13}>Numéro de téléphone</Muted>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {COUNTRIES.map((c) => {
          const active = (dial ?? COUNTRIES[0].dialCode) === c.dialCode;
          return (
            <Pressable
              key={c.code}
              accessibilityRole="button"
              onPress={() => emit(c.dialCode, national)}
              style={{
                minHeight: 52,
                paddingHorizontal: 12,
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: active ? C.a[600] : C.divider,
                borderRadius: R.lg,
                backgroundColor: active ? C.a[100] : 'transparent',
              }}
            >
              <B size={15} color={active ? C.a[800] : C.text}>
                {c.code} +{c.dialCode}
              </B>
            </Pressable>
          );
        })}
        <TextInput
          accessibilityLabel="Numéro de téléphone"
          value={national}
          onChangeText={(t) => emit(dial ?? COUNTRIES[0].dialCode, t)}
          keyboardType="phone-pad"
          placeholder="07 00 00 00"
          placeholderTextColor={C.n[500]}
          autoComplete="tel"
          style={{
            flex: 1,
            minHeight: 52,
            paddingHorizontal: 14,
            borderWidth: 1,
            borderColor: C.divider,
            borderRadius: R.lg,
            fontFamily: F.body,
            fontSize: 17,
            letterSpacing: 0.7,
            color: C.text,
          }}
        />
      </View>
    </View>
  );
};
