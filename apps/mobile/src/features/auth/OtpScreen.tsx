import { useLocalSearchParams, useRouter } from 'expo-router';
import { formatPhone } from '@sge/shared';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '@/components/icon';
import { B, Btn, H, Muted, Screen } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { C, R } from '@/theme';
import { useFinish } from './use-finish';
import type { SignInResult } from './types';
import { errorMessage } from './format';
import { CodeBoxes } from './components/CodeBoxes';
import { ErrorNote } from './components/ErrorNote';

type OtpError = { kind: 'wrong' | 'expired' | 'locked' | 'other'; text: string };

const classify = (e: unknown): OtpError => {
  if (e instanceof ApiError) {
    if (e.code === 'otp_wrong') {
      const left = (e.details as { attemptsLeft?: number } | undefined)?.attemptsLeft;
      return {
        kind: 'wrong',
        text:
          typeof left === 'number' && left > 0
            ? `Code incorrect. Encore ${left} essai${left > 1 ? 's' : ''} avant de devoir redemander un code.`
            : 'Code incorrect. Vérifiez le SMS et réessayez.',
      };
    }
    if (e.code === 'otp_expired')
      return { kind: 'expired', text: 'Ce code a expiré. Demandez-en un nouveau.' };
    if (e.code === 'otp_locked')
      return { kind: 'locked', text: 'Trop d’essais. Demandez un nouveau code.' };
    return { kind: 'other', text: e.message };
  }
  return { kind: 'other', text: errorMessage(e) };
};

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Saisie du code à 6 chiffres reçu par SMS (activation d'un compte ou connexion). */
export function OtpScreen() {
  const { phone, signupToken } = useLocalSearchParams<{ phone: string; signupToken?: string }>();
  const router = useRouter();
  const finish = useFinish();
  const [code, setCode] = useState('');
  const [error, setError] = useState<OtpError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );

  const startCooldown = (seconds: number) => {
    setCooldown(seconds);
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => setCooldown((s) => (s <= 1 ? 0 : s - 1)), 1000);
  };

  const verify = async () => {
    try {
      setError(null);
      setNotice(null);
      const problem = await finish(
        await api.post<SignInResult>('/auth/otp/verify', { phone, code, signupToken }),
      );
      if (problem) setError({ kind: 'other', text: problem });
    } catch (e) {
      const err = classify(e);
      setError(err);
      if (err.kind === 'wrong') setCode('');
    }
  };

  const resend = async () => {
    try {
      setError(null);
      setNotice(null);
      const res = await api.post<{ resendInSeconds?: number }>('/auth/otp/request', {
        phone,
      });
      startCooldown(res.resendInSeconds ?? 60);
      setCode('');
      setNotice('Nouveau code envoyé par SMS.');
    } catch (e) {
      setError(classify(e));
    }
  };

  const mustResend = error?.kind === 'expired' || error?.kind === 'locked';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Screen gap={22}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Retour"
          style={{
            width: 44,
            height: 44,
            marginLeft: -10,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="chevron-left" size={24} />
        </Pressable>
        <View>
          <H size={34}>Code de vérification</H>
          <B color={C.n[700]} style={{ marginTop: 10 }}>
            Saisissez le code reçu par SMS au <B>{formatPhone(phone)}</B>.
          </B>
        </View>
        <CodeBoxes value={code} onChange={setCode} />
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Icon name="clock" size={16} color={C.n[700]} />
          {cooldown > 0 ? (
            <B size={14} color={C.n[700]}>
              Renvoyer un code dans <B>{mmss(cooldown)}</B>
            </B>
          ) : (
            <>
              <B size={14} color={C.n[700]}>
                Pas reçu ?{' '}
              </B>
              <Btn variant="link" label="Renvoyer un code" onPress={resend} />
            </>
          )}
        </View>
        <ErrorNote text={error?.text ?? null} />
        {notice && (
          <View
            style={{
              flexDirection: 'row',
              gap: 8,
              alignItems: 'center',
              padding: 12,
              borderRadius: R.lg,
              borderWidth: 1,
              borderColor: C.a[300],
              backgroundColor: C.a[100],
            }}
          >
            <Icon name="circle-check" size={17} color={C.a[800]} />
            <B size={13.5} color={C.a[800]} style={{ flex: 1 }}>
              {notice}
            </B>
          </View>
        )}
        {mustResend ? (
          <Btn label="Recevoir un nouveau code" onPress={resend} disabled={cooldown > 0} />
        ) : (
          <Btn label="Valider" onPress={verify} disabled={code.length < 6} />
        )}
        <View
          style={{
            flexDirection: 'row',
            gap: 10,
            padding: 14,
            borderWidth: 1,
            borderColor: C.divider,
            borderRadius: R.lg,
          }}
        >
          <Icon name="info" size={17} color={C.a[700]} />
          <Muted size={13.5} style={{ flex: 1 }}>
            Pas de code ? Vérifiez que vous avez du réseau, puis attendez une minute avant d’en
            redemander un.
          </Muted>
        </View>
      </Screen>
    </SafeAreaView>
  );
}
