import { randomInt } from 'node:crypto';
import { PARENT_CODE_LENGTH } from '@sge/shared';

/** Code parent à 8 chiffres, unique sur toute la plateforme : on retente en cas de collision (contrainte UNIQUE). */
export const code = () =>
  String(randomInt(10 ** (PARENT_CODE_LENGTH - 1), 10 ** PARENT_CODE_LENGTH));

/** Durée de validité d'un code parent ; « Régénérer le code » la fait repartir. */
const CODE_TTL_DAYS = 180;
export const codeExpiry = () =>
  new Date(Date.now() + CODE_TTL_DAYS * 86_400_000);
