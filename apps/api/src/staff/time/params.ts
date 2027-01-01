import { BadRequestException } from '@nestjs/common';
import type { z } from 'zod';

/** Valide un morceau d'adresse (date, mois, filtres) avec un schéma partagé : 400 avec son message si elle est mal formée. */
export function parseParam<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new BadRequestException(result.error.issues[0]?.message);
  return result.data;
}
