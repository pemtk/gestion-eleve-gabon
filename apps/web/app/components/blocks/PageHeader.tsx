import { Icon } from '../icon';
import { Kicker } from '../ui';

/** En-tête de page : rubrique, titre, période couverte et action principale. */
export function PageHeader({
  kicker,
  title,
  period,
  action,
}: {
  kicker: string;
  title: string;
  /** Période ou précision affichée en simple texte. */
  period?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 border-b border-divider pb-4.5 sm:flex-row sm:flex-wrap sm:items-end sm:gap-5">
      <div className="min-w-0 flex-1">
        <Kicker>{kicker}</Kicker>
        <h1 className="mt-1 text-[30px] leading-[1.05] sm:text-[40px]">{title}</h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {period && (
          <span className="flex items-center gap-2 px-1 text-[13px] text-neutral-700">
            <Icon name="calendar" size={15} className="text-neutral-600" />
            {period}
          </span>
        )}
        {action}
      </div>
    </header>
  );
}
