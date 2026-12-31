import { useRouteLoaderData } from 'react-router';

/** Vrai sur un serveur sans SMS : les codes d'activation se remettent en main propre. */
export function useManualCodes(): boolean {
  const data = useRouteLoaderData('root') as { manualCodes?: boolean } | undefined;
  return !!data?.manualCodes;
}
