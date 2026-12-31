import { useFetcher } from 'react-router';
import { formatPhone, type ActivationAccount, type ActivationCode } from '@sge/shared';
import { Button, Notice, Tag } from '~/components/ui';

type CodeResult = ActivationCode | { error: string };

/** Un compte et son code : affiché une seule fois, à noter ou à dicter à la personne. */
export function AccountCodeRow({ account }: { account: ActivationAccount }) {
  const fetcher = useFetcher<CodeResult>();
  const result = fetcher.data;
  return (
    <li className="flex flex-col gap-3 border-b border-divider py-3 last:border-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-[200px] flex-1">
          <div className="text-[15px]">{account.name}</div>
          <div className="tnum text-[12.5px] text-neutral-600">
            {[account.title, formatPhone(account.phone)].filter(Boolean).join(' · ')}
          </div>
        </div>
        <Tag tone={account.activated ? 'hi' : 'warn'}>
          {account.activated ? 'Activé' : 'Premier accès'}
        </Tag>
        <fetcher.Form method="post">
          <input type="hidden" name="id" value={account.id} />
          <Button type="submit" variant="secondary" disabled={fetcher.state !== 'idle'}>
            {result && 'code' in result ? 'Nouveau code' : 'Créer un code'}
          </Button>
        </fetcher.Form>
      </div>
      {result && 'error' in result && <Notice tone="error">{result.error}</Notice>}
      {result && 'code' in result && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-md border border-accent-300 bg-accent-100 px-4 py-3"
        >
          <span className="tnum font-heading text-[30px] tracking-[.2em] text-accent-900">
            {result.code}
          </span>
          <span className="flex-1 text-[13px] text-accent-900">
            Valable 48 heures, une seule fois. À remettre à {account.name} en personne.
          </span>
        </div>
      )}
    </li>
  );
}
