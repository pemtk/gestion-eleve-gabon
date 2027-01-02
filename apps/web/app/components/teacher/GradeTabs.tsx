import { useSearchParams } from 'react-router';
import { Tabs } from '~/components/ui';

/** Onglets de la page « Notes » ; la classe choisie suit d'un onglet à l'autre. */
export function GradeTabs({ active }: { active: 'notes' | 'appreciations' }) {
  const [params] = useSearchParams();
  const group = params.get('classe');
  const query = group ? `?classe=${encodeURIComponent(group)}` : '';
  return (
    <Tabs
      items={[
        { to: `/enseignant/notes${query}`, label: 'Saisir des notes', active: active === 'notes' },
        {
          to: `/enseignant/appreciations${query}`,
          label: 'Appréciations du bulletin',
          active: active === 'appreciations',
        },
      ]}
    />
  );
}
