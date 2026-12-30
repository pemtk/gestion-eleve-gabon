import { useLocalSearchParams, useRouter } from 'expo-router';
import { isParentCode, PARENT_CODE_LENGTH } from '@sge/shared';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Icon } from '@/components/icon';
import { Avatar, B, Btn, H, Header, Muted, Screen, Seg, Chips } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { C, F, R } from '@/theme';
import { QrScanner } from './components/QrScanner';

const RELATIONS = ['père', 'mère', 'tuteur', 'tutrice'] as const;

type LinkResult =
  | { kind: 'active' | 'pending'; child: { name: string; className: string }; note: string }
  | { kind: 'conflict'; child: { name: string; className: string }; note: string };

const ICONS = { active: 'circle-check', pending: 'hourglass', conflict: 'user-x' } as const;
const TITLES = {
  active: 'Rattachement actif',
  pending: 'En attente de validation',
  conflict: 'Déjà rattaché à votre compte',
} as const;

/** Rattacher un enfant avec le code d'invitation fourni par l'école. */
export function AddChildScreen() {
  const router = useRouter();
  const { code: linked } = useLocalSearchParams<{ code?: string }>();
  const [mode, setMode] = useState<'code' | 'qr'>(linked ? 'qr' : 'code');
  const [code, setCode] = useState(linked && isParentCode(linked) ? linked : '');
  const [rel, setRel] = useState<(typeof RELATIONS)[number] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<LinkResult | null>(null);
  const ready = !!rel && code.length === PARENT_CODE_LENGTH;
  const submit = async () => {
    try {
      setError(null);
      const res = await api.post<{
        status: 'active' | 'pending';
        child: { name: string; className: string };
        note: string;
      }>('/me/parent/children/link', {
        mode,
        code,
        relation: rel,
      });
      setDone({ kind: res.status, child: res.child, note: res.note });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'already_linked') {
        const d = e.details as { child?: { name: string; className: string } } | undefined;
        setDone({
          kind: 'conflict',
          child: d?.child ?? { name: 'Cet enfant', className: '' },
          note: 'Il figure déjà dans votre liste d’enfants : aucun nouveau rattachement n’est nécessaire.',
        });
      } else {
        setError(
          e instanceof ApiError ? e.message : 'Rattachement impossible. Vérifiez le réseau.',
        );
      }
    }
  };
  return (
    <Screen gap={18}>
      <Header title="Ajouter un enfant" />
      {done ? (
        <View style={{ alignItems: 'center', gap: 10, paddingTop: 20 }}>
          <Avatar
            initials={done.child.name
              .split(' ')
              .map((p) => p[0])
              .join('')}
            size={80}
          />
          <H size={26} semi>
            {done.child.name}
          </H>
          {!!done.child.className && <Muted>{done.child.className}</Muted>}
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <Icon name={ICONS[done.kind]} size={18} color={C.a[800]} />
            <B color={C.a[800]} semi>
              {TITLES[done.kind]}
            </B>
          </View>
          <Muted style={{ textAlign: 'center' }}>{done.note}</Muted>
          <Btn
            label={done.kind === 'conflict' ? 'Voir mes enfants' : 'Retour à l’accueil'}
            onPress={() => router.replace('/parent')}
            style={{ marginTop: 10 }}
          />
        </View>
      ) : (
        <>
          <B color={C.n[700]}>L’école vous a remis un code à 8 chiffres ou un QR code.</B>
          <Seg
            value={mode}
            onChange={setMode}
            options={[
              { key: 'code', label: 'Code à 8 chiffres', icon: 'hash' },
              { key: 'qr', label: 'QR code', icon: 'qr-code' },
            ]}
          />
          {mode === 'code' ? (
            <View style={{ gap: 7 }}>
              <TextInput
                accessibilityLabel="Code à 8 chiffres"
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, PARENT_CODE_LENGTH))}
                keyboardType="number-pad"
                maxLength={6}
                placeholder="········"
                placeholderTextColor={C.n[500]}
                style={{
                  minHeight: 64,
                  textAlign: 'center',
                  borderWidth: 1,
                  borderColor: error ? C.a[700] : C.divider,
                  borderRadius: R.lg,
                  fontFamily: F.heading,
                  fontSize: 36,
                  letterSpacing: 10,
                  color: C.text,
                }}
              />
              <Muted size={12.5}>Le code figure sur la fiche remise par l’école.</Muted>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <QrScanner
                onCode={(c) => {
                  setCode(c);
                  setError(null);
                }}
                onInvalid={() =>
                  setError('Ce QR code ne vient pas de l’école. Visez la fiche de rattachement.')
                }
              />
              {code.length === PARENT_CODE_LENGTH ? (
                <View
                  style={{
                    flexDirection: 'row',
                    gap: 8,
                    alignItems: 'center',
                    padding: 10,
                    borderRadius: R.lg,
                    borderWidth: 1,
                    borderColor: C.a[300],
                    backgroundColor: C.a[100],
                  }}
                >
                  <Icon name="circle-check" size={17} color={C.a[800]} />
                  <B size={13.5} color={C.a[800]}>
                    QR lu · code {code}
                  </B>
                </View>
              ) : (
                <Muted size={12.5}>
                  Visez le QR code figurant sur la fiche remise par l’école.
                </Muted>
              )}
            </View>
          )}
          <View style={{ gap: 8 }}>
            <Muted size={13}>Vous êtes</Muted>
            <Chips
              options={RELATIONS.map((r) => ({ key: r, label: r }))}
              value={rel}
              onChange={setRel}
            />
          </View>
          {error && (
            <View
              accessibilityRole="alert"
              style={{
                flexDirection: 'row',
                gap: 8,
                padding: 12,
                borderRadius: R.lg,
                backgroundColor: C.a[100],
                borderWidth: 1,
                borderColor: C.a[300],
              }}
            >
              <Icon name="circle-alert" size={17} color={C.a[800]} />
              <B size={13.5} color={C.a[800]} style={{ flex: 1 }}>
                {error}
              </B>
            </View>
          )}
          <Btn label="Rattacher mon enfant" onPress={submit} disabled={!ready} />
        </>
      )}
    </Screen>
  );
}
