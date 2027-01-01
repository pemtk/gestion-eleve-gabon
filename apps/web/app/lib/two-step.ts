import type { TwoStepSetup } from '@sge/shared';

/** Réponse de la page « Sécurité du compte » à l'une de ses actions. */
export type SecurityResult =
  { setup: TwoStepSetup } | { codes: string[] } | { disabled: true } | { error: string };
