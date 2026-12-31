import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import type {
  PayItem,
  PayItemInput,
  PayItemKind,
  PayItemMethod,
} from '@sge/shared';
import { randomUUID } from 'node:crypto';
import type { Executor } from '../accounts/accounts.service.js';
import { DB, type Db } from '../db/db.module.js';
import { isForeignKeyViolation, isUniqueViolation } from '../db/errors.js';
import { payItemPeople, payItems } from '../db/schema.js';

/** « 3.5000 » → « 3.5 » : la base complète les décimales, l'école les a saisies sans. */
const trimmed = (value: string | null) =>
  value?.includes('.') ? value.replace(/\.?0+$/, '') : value;

/** Rubriques de paie de l'école : primes, cotisations, impôts et retenues qu'elle a saisis. */
@Injectable()
export class PayItemsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async list(schoolId: string, ex: Executor = this.db): Promise<PayItem[]> {
    const rows = await ex
      .select()
      .from(payItems)
      .where(eq(payItems.schoolId, schoolId))
      .orderBy(asc(payItems.createdAt), asc(payItems.id));
    const people = await ex
      .select()
      .from(payItemPeople)
      .where(eq(payItemPeople.schoolId, schoolId));
    return rows.map(({ schoolId: _school, createdAt: _created, ...row }) => ({
      ...row,
      kind: row.kind as PayItemKind,
      method: row.method as PayItemMethod,
      amount: trimmed(row.amount),
      rate: trimmed(row.rate),
      employerRate: trimmed(row.employerRate),
      ceiling: trimmed(row.ceiling),
      people: people
        .filter((person) => person.itemId === row.id)
        .map(({ staffId, amount }) => ({ staffId, amount: trimmed(amount) })),
    }));
  }

  async create(schoolId: string, input: PayItemInput): Promise<{ id: string }> {
    const id = randomUUID();
    const { people, ...values } = input;
    await this.guarded(() =>
      this.db.transaction(async (tx) => {
        await tx.insert(payItems).values({ ...values, id, schoolId });
        await this.setPeople(tx, schoolId, id, people);
      }),
    );
    return { id };
  }

  async update(
    schoolId: string,
    id: string,
    input: PayItemInput,
  ): Promise<void> {
    const { people, ...values } = input;
    await this.guarded(() =>
      this.db.transaction(async (tx) => {
        const rows = await tx
          .update(payItems)
          .set(values)
          .where(this.is(schoolId, id))
          .returning({ id: payItems.id });
        if (!rows.length) throw new NotFoundException('Rubrique introuvable.');
        await tx.delete(payItemPeople).where(eq(payItemPeople.itemId, id));
        await this.setPeople(tx, schoolId, id, people);
      }),
    );
  }

  /** Retire une rubrique : les bulletins déjà calculés gardent leurs lignes. */
  async remove(schoolId: string, id: string): Promise<void> {
    const rows = await this.db
      .delete(payItems)
      .where(this.is(schoolId, id))
      .returning({ id: payItems.id });
    if (!rows.length) throw new NotFoundException('Rubrique introuvable.');
  }

  private is(schoolId: string, id: string) {
    return and(eq(payItems.id, id), eq(payItems.schoolId, schoolId));
  }

  private async setPeople(
    tx: Executor,
    schoolId: string,
    itemId: string,
    people: PayItemInput['people'],
  ) {
    if (people.length)
      await tx
        .insert(payItemPeople)
        .values(people.map((person) => ({ ...person, itemId, schoolId })));
  }

  private async guarded<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException(
          'Ce nom de rubrique existe déjà, ou une personne figure deux fois.',
        );
      if (isForeignKeyViolation(e))
        throw new NotFoundException('Dossier introuvable.');
      throw e;
    }
  }
}
