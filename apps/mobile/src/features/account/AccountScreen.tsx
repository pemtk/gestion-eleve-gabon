import { useRouter } from 'expo-router';
import { Linking, Pressable, Switch, View } from 'react-native';
import { formatPhone, plural } from '@sge/shared';
import { SUPPORT } from '@/lib/support';
import { Icon } from '@/components/icon';
import { Avatar, B, Btn, H, Kicker, Muted, Screen } from '@/components/ui';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';
import { useRolePrefix } from '@/lib/use-role-prefix';
import { usePush } from './use-push';
import { useLocale } from './use-locale';
import { C, R } from '@/theme';

/* ---------------- Mon compte (§3.4) ---------------- */
export function AccountScreen() {
  const router = useRouter();
  const prefix = useRolePrefix();
  const { user, signOut, pending } = useSession();
  const { locale, setLocale } = useLocale();
  const push = usePush(user?.id);
  const teacher = useApi<{ classes: unknown[] }>(
    user?.role === 'enseignant' ? '/me/teacher/home' : null,
  );
  const student = useApi<{ className: string | null }>(
    user?.role === 'eleve' ? '/me/student/home' : null,
  );
  const kids = useApi<{ id: string; name: string; school: string }[]>(
    user?.role === 'parent' ? '/me/parent/children' : null,
  );
  if (!user) return null;
  const parent = user.role === 'parent';
  const Item = ({
    icon,
    label,
    value,
    onPress,
  }: {
    icon: string;
    label: string;
    value?: string;
    onPress?: () => void;
  }) => (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={{
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        borderTopWidth: 1,
        borderTopColor: C.divider,
      }}
    >
      <Icon name={icon} size={19} color={C.a[700]} />
      <B style={{ flex: 1 }}>{label}</B>
      {value && <Muted size={12.5}>{value}</Muted>}
      {onPress && <Icon name="chevron-right" size={17} color={C.n[500]} />}
    </Pressable>
  );
  const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <View style={{ gap: 6 }}>
      <Kicker>{title}</Kicker>
      <View
        style={{ borderWidth: 1, borderColor: C.divider, borderRadius: R.lg, overflow: 'hidden' }}
      >
        {children}
      </View>
    </View>
  );
  const go = (p: string) => () => router.push(`${prefix}/${p}` as '/');
  return (
    <Screen gap={20}>
      <View style={{ alignItems: 'center', gap: 4, paddingTop: 6 }}>
        <Avatar initials={user.initials} size={72} />
        <H size={26} semi>
          {user.name}
        </H>
        <Muted>{formatPhone(user.phone)}</Muted>
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 2,
            borderRadius: 3,
            backgroundColor: C.a[100],
          }}
        >
          <B size={12} color={C.a[800]}>
            {user.title}
          </B>
        </View>
      </View>
      <Group title="Mon profil">
        <Item icon="user-pen" label="Nom et photo" onPress={go('profil')} />
        <Item icon="lock" label="Mot de passe" onPress={go('mot-de-passe')} />
      </Group>
      <Group title="Notifications">
        {push.supported && (
          <View
            style={{
              minHeight: 52,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingHorizontal: 14,
            }}
          >
            <Icon name="bell" size={19} color={C.a[700]} />
            <B style={{ flex: 1 }}>Notifications push</B>
            <Switch
              value={push.on}
              onValueChange={(on) => void push.change(on)}
              trackColor={{ true: C.a[300], false: C.n[300] }}
              thumbColor={push.on ? C.accent : C.n[500]}
              accessibilityLabel="Notifications push"
            />
          </View>
        )}
        <View
          style={{
            minHeight: 52,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: 14,
            borderTopWidth: 1,
            borderTopColor: C.divider,
          }}
        >
          <Icon name="volume-2" size={19} color={C.a[700]} />
          <B style={{ flex: 1 }}>Langue des notifications</B>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(
              [
                ['fr', 'Français'],
                ['sg', 'Sango'],
              ] as const
            ).map(([value, label]) => (
              <Pressable
                key={value}
                onPress={() => void setLocale(value)}
                accessibilityRole="button"
                accessibilityLabel={`Notifications en ${label}`}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: locale === value ? C.accent : C.n[300],
                  backgroundColor: locale === value ? C.a[100] : 'transparent',
                }}
              >
                <B size={12.5} color={locale === value ? C.a[800] : C.n[500]}>
                  {label}
                </B>
              </Pressable>
            ))}
          </View>
        </View>
        {parent && (
          <Item icon="sliders-horizontal" label="Choisir mes alertes" onPress={go('alertes')} />
        )}
      </Group>
      <Group title="Établissements">
        {parent ? (
          (kids.data ?? []).map((k) => (
            <Item key={k.id} icon="school" label={k.school} value={k.name} />
          ))
        ) : (
          <Item
            icon="school"
            label={user.organization ?? 'Mon établissement'}
            value={
              (teacher.data && plural(teacher.data.classes.length, 'affectation')) ??
              student.data?.className ??
              undefined
            }
          />
        )}
      </Group>
      <Group title="Aide">
        <Item icon="life-buoy" label="Aide et questions fréquentes" onPress={go('aide')} />
        {(SUPPORT.email || SUPPORT.phone) && (
          <Item icon="headset" label="Contacter le support" onPress={go('aide')} />
        )}
        {SUPPORT.email && (
          <Item
            icon="shield"
            label="Confidentialité"
            onPress={() => void Linking.openURL(`mailto:${SUPPORT.email}?subject=Confidentialité`)}
          />
        )}
      </Group>
      <Btn variant="secondary" icon="log-out" label="Se déconnecter" onPress={signOut} />
      {pending > 0 && (
        <Muted size={12.5} style={{ textAlign: 'center' }}>
          {pending > 1
            ? `${pending} actions en attente partiront quand vous vous reconnecterez à ce compte sur ce téléphone.`
            : 'Une action en attente partira quand vous vous reconnecterez à ce compte sur ce téléphone.'}
        </Muted>
      )}
      <Muted size={12} style={{ textAlign: 'center' }}>
        Version 1.0
      </Muted>
    </Screen>
  );
}
