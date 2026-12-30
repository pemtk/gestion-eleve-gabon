import { useRouteLoaderData } from 'react-router';
import { FULL_SCHOOL_ACCESS, type SchoolAccess, type SchoolPermission } from '@sge/shared';

/**
 * Droits de la personne connectée à l'espace établissement (chargés par la coque de l'espace). Ils décident de ce qui s'affiche ;
 * l'API vérifie de toute façon chaque action.
 */
export function useSchoolAccess() {
  const data = useRouteLoaderData('routes/ecole/layout') as { access?: SchoolAccess } | undefined;
  const access = data?.access ?? { ...FULL_SCHOOL_ACCESS, full: false, permissions: [] };
  return {
    ...access,
    can: (permission: SchoolPermission) => access.permissions.includes(permission),
  };
}
