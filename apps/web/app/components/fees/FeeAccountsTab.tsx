import { useState } from 'react';
import { Form, Link, useNavigation, useSearchParams } from 'react-router';
import {
  compareClassNames,
  formatMoney,
  formatPhone,
  plural,
  toCents,
  type FeeAccountRow,
} from '@sge/shared';
import { DataGrid, Pagination } from '~/components/blocks';
import { Button, Input, Select, Tag } from '~/components/ui';

const PER_PAGE = 50;
const FILTERS = { tous: 'Tous les élèves', retard: 'En retard', reste: 'Reste à payer' };
type Filter = keyof typeof FILTERS;

/** État du compte en un mot. */
function state(row: FeeAccountRow) {
  if (toCents(row.overdue) > 0n) return <Tag tone="warn">En retard</Tag>;
  if (toCents(row.left) > 0n) return <Tag>À payer</Tag>;
  if (toCents(row.credit) > 0n) return <Tag>Trop versé</Tag>;
  return toCents(row.due) > 0n ? <Tag tone="hi">À jour</Tag> : <Tag>Aucun frais</Tag>;
}

/** Onglet « Comptes des élèves » : chercher un élève, repérer les retards, relancer les parents. */
export function FeeAccountsTab({ rows }: { rows: FeeAccountRow[] }) {
  const busy = useNavigation().state !== 'idle';
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('');
  const [filter, setFilter] = useState<Filter>('tous');
  const [params] = useSearchParams();
  const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const shown = rows.filter(
    (row) =>
      plain(`${row.name} ${row.number}`).includes(plain(search.trim())) &&
      (!group || row.className === group) &&
      (filter === 'tous' || toCents(filter === 'retard' ? row.overdue : row.left) > 0n),
  );
  const late = shown.filter((row) => toCents(row.overdue) > 0n);
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const current = Math.min(Math.max(1, Number(params.get('page')) || 1), pages);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Nom ou matricule"
          aria-label="Chercher un élève"
          className="sm:!w-56"
        />
        <Select
          value={group}
          onChange={(event) => setGroup(event.target.value)}
          aria-label="Classe"
          className="!w-auto"
        >
          <option value="">Toutes les classes</option>
          {[...new Set(rows.map((row) => row.className))].sort(compareClassNames).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </Select>
        <Select
          value={filter}
          onChange={(event) => setFilter(event.target.value as Filter)}
          aria-label="État du compte"
          className="!w-auto"
        >
          {Object.entries(FILTERS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        {late.length > 0 && (
          <Form method="post">
            <input type="hidden" name="intent" value="remind" />
            {late.map((row) => (
              <input key={row.studentId} type="hidden" name="studentIds" value={row.studentId} />
            ))}
            <Button type="submit" variant="secondary" icon="bell" disabled={busy}>
              Relancer {plural(late.length, 'retard')}
            </Button>
          </Form>
        )}
      </div>
      <DataGrid
        columns="minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) minmax(0,.8fr) minmax(0,1.3fr)"
        head={['Élève', 'Dû', 'Payé', 'Reste', 'État', 'À joindre']}
        empty="Aucun élève ne correspond."
        rows={shown.slice((current - 1) * PER_PAGE, current * PER_PAGE).map((row) => [
          <span key="name">
            <Link to={`/ecole/scolarite/${row.studentId}`}>{row.name}</Link>
            <span className="block text-[12px] text-neutral-600">
              {row.className} · {row.number}
              {row.gone && ' · parti'}
            </span>
          </span>,
          formatMoney(row.due),
          formatMoney(row.paid),
          <strong key="left" className="font-semibold">
            {formatMoney(row.left)}
          </strong>,
          <span key="state">{state(row)}</span>,
          row.contact ? (
            <span key="contact">
              {row.contact.name}
              <a href={`tel:${row.contact.phone}`} className="block text-[12.5px]">
                {formatPhone(row.contact.phone)}
              </a>
            </span>
          ) : (
            '—'
          ),
        ])}
      />
      <Pagination page={current} pages={pages} />
    </>
  );
}
