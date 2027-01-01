import { useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { COUNTRIES, countryByCode, countryOfPhone, LAUNCH_COUNTRY } from '@sge/shared';
import { B, Muted } from '@/components/ui';
import { Icon } from '@/components/icon';
import { C, F, R } from '@/theme';

/** Champ de numéro de téléphone : sélecteur du pays (drapeau + indicatif) puis saisie nationale. */
export const PhoneField = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) => {
  const [open, setOpen] = useState(false);
  const country = countryOfPhone(value) ?? countryByCode(LAUNCH_COUNTRY);
  const national = countryOfPhone(value) ? value.slice(country.dialCode.length + 1) : value;
  const emit = (code: string, nat: string) => onChange(`+${code}${nat.replace(/\D/g, '')}`);
  return (
    <View style={{ gap: 7 }}>
      <Muted size={13}>Numéro de téléphone</Muted>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Choisir le pays"
          onPress={() => setOpen(true)}
          style={{
            minHeight: 52,
            paddingHorizontal: 12,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            borderWidth: 1,
            borderColor: C.divider,
            borderRadius: R.lg,
          }}
        >
          <B size={17}>{country.flag}</B>
          <B size={15} color={C.text}>
            +{country.dialCode}
          </B>
          <Icon name="chevron-down" size={14} color={C.n[500]} />
        </Pressable>
        <TextInput
          accessibilityLabel="Numéro de téléphone"
          value={national}
          onChangeText={(t) => emit(country.dialCode, t)}
          keyboardType="phone-pad"
          placeholder={country.example}
          placeholderTextColor={C.n[500]}
          autoComplete="tel"
          style={{
            flex: 1,
            minWidth: 0,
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
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          accessibilityLabel="Fermer"
          onPress={() => setOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center' }}
        >
          <View
            style={{
              marginHorizontal: 32,
              backgroundColor: C.bg,
              borderRadius: R.lg,
              borderWidth: 1,
              borderColor: C.divider,
              maxHeight: 420,
            }}
          >
            <ScrollView>
              {COUNTRIES.map((c) => {
                const active = c.code === country.code;
                return (
                  <Pressable
                    key={c.code}
                    accessibilityRole="button"
                    onPress={() => {
                      emit(c.dialCode, national);
                      setOpen(false);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      paddingVertical: 13,
                      paddingHorizontal: 16,
                      borderBottomWidth: 1,
                      borderBottomColor: C.divider,
                      backgroundColor: active ? C.a[100] : 'transparent',
                    }}
                  >
                    <B size={20}>{c.flag}</B>
                    <B size={15} color={C.text} style={{ flex: 1 }}>
                      {c.name}
                    </B>
                    <Muted size={14}>+{c.dialCode}</Muted>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
};
