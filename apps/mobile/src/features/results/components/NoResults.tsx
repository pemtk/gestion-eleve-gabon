import { View } from 'react-native';
import { Icon } from '@/components/icon';
import { H, Muted } from '@/components/ui';
import { C } from '@/theme';

/** Trimestre sans aucune note publiée. */
export function NoResults() {
  return (
    <View style={{ alignItems: 'center', gap: 8, padding: 30 }}>
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: 28,
          borderWidth: 1,
          borderColor: C.a[400],
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="hourglass" size={24} color={C.a[700]} />
      </View>
      <H size={22} semi>
        Pas encore de notes
      </H>
      <Muted style={{ textAlign: 'center' }}>
        Les notes apparaissent ici dès qu’un enseignant ou l’école les publie.
      </Muted>
    </View>
  );
}
