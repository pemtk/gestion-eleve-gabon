import type { WebSpace } from '@sge/shared';

/** Adresse de « Mon dossier » dans chaque espace qui le propose. */
const HOMES = {
  personnel: '/personnel',
  enseignant: '/enseignant/dossier',
  ecole: '/ecole/mon-dossier',
} as const satisfies Partial<Record<WebSpace, string>>;
export type FileSpace = keyof typeof HOMES;

/** Espace de la page ouverte, d'après son adresse : les mêmes pages servent dans les trois espaces. */
export function fileSpaceOf(pathname: string): { space: FileSpace; home: string } {
  const space = (Object.keys(HOMES) as FileSpace[]).find((name) => name === pathname.split('/')[1]);
  if (!space) throw new Response('Page introuvable.', { status: 404 });
  return { space, home: HOMES[space] };
}
