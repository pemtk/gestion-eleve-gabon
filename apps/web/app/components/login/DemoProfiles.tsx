import { Form } from 'react-router';
import { ROLE_LABELS, WEB_ROLES, WEB_SPACE_OF, type Role } from '@sge/shared';
import { Icon } from '~/components/icon';
import { Kicker } from '~/components/ui';

const WEB_DEMO_ROLES: Role[] = WEB_ROLES.filter((r) => WEB_SPACE_OF[r]);

/** Profils de démonstration : connexion directe, jamais en production. */
export function DemoProfiles({ busy }: { busy: boolean }) {
  return (
    <div className="flex flex-col gap-2.5 border-t border-divider pt-5">
      <Kicker>Démo — choisir un profil</Kicker>
      <Form method="post" className="grid grid-cols-2 gap-2">
        <input type="hidden" name="intent" value="demo" />
        {WEB_DEMO_ROLES.map((r) => (
          <button
            key={r}
            name="role"
            value={r}
            type="submit"
            disabled={busy}
            className={
              'flex min-h-11 items-center justify-center gap-2 rounded-md border border-divider text-[13.5px] hover:bg-accent-100'
            }
          >
            <Icon
              name={
                r === 'etablissement'
                  ? 'school'
                  : r === 'agent'
                    ? 'building-2'
                    : r === 'partenaire'
                      ? 'chart-no-axes-column'
                      : 'user-cog'
              }
              size={15}
            />
            {ROLE_LABELS[r].replace(' institutionnel', '').replace(' plateforme', '')}
          </button>
        ))}
      </Form>
    </div>
  );
}
