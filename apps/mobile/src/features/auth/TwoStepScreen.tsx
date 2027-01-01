import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '@/components/icon';
import { B, Btn, Field, H, Screen } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { C } from '@/theme';
import { CodeBoxes } from './components/CodeBoxes';
import { ErrorNote } from './components/ErrorNote';
import { errorMessage } from './format';
import type { Session } from './types';
import { useFinish } from './use-finish';

/** Seconde étape d'un compte protégé : code de l'application d'authentification, ou code de secours. */
export function TwoStepScreen() {
  const { challenge } = useLocalSearchParams<{ challenge: string }>();
  const router = useRouter();
  const finish = useFinish();
  const [recovery, setRecovery] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);

  const verify = async () => {
    setBusy(true);
    setError(null);
    try {
      setError(await finish(await api.post<Session>('/auth/two-step', { challenge, code })));
    } catch (e) {
      setError(errorMessage(e));
      setExpired(e instanceof ApiError && e.code === 'two_step_expired');
      if (!recovery) setCode('');
    } finally {
      setBusy(false);
    }
  };
  const swap = () => {
    setRecovery(!recovery);
    setCode('');
    setError(null);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <Screen gap={22}>
        <Pressable
          onPress={() => router.replace('/login')}
          accessibilityRole="button"
          accessibilityLabel="Retour à la connexion"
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
          <H size={34}>Deuxième étape</H>
          <B color={C.n[700]} style={{ marginTop: 10 }}>
            {recovery
              ? 'Saisissez l’un de vos codes de secours. Chacun sert une seule fois.'
              : 'Votre compte est protégé : saisissez le code de votre application d’authentification.'}
          </B>
        </View>
        {recovery ? (
          <Field
            label="Code de secours"
            value={code}
            onChangeText={setCode}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="ABCDE-FGH23"
          />
        ) : (
          <CodeBoxes value={code} onChange={setCode} />
        )}
        <ErrorNote text={error} />
        {expired ? (
          <Btn label="Revenir à la connexion" onPress={() => router.replace('/login')} />
        ) : (
          <>
            <Btn
              label="Valider"
              onPress={verify}
              disabled={busy || code.length < (recovery ? 10 : 6)}
            />
            <Btn
              variant="link"
              label={recovery ? 'Utiliser mon application' : 'Téléphone perdu ? Code de secours'}
              onPress={swap}
            />
          </>
        )}
      </Screen>
    </SafeAreaView>
  );
}
