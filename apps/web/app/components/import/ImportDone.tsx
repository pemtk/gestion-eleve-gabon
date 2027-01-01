import { Icon } from '~/components/icon';
import { Button, LinkButton, Section } from '~/components/ui';

interface Props {
  title: string;
  back: { to: string; label: string };
  onRestart: () => void;
  children: React.ReactNode;
}

/** Écran de fin d'import : combien de personnes ont été créées, et que faire ensuite. */
export function ImportDone({ title, back, onRestart, children }: Props) {
  return (
    <Section className="flex flex-col items-center gap-3 py-10 text-center">
      <div className="grid h-16 w-16 place-items-center rounded-full border-[1.5px] border-accent bg-accent-100 text-accent-800">
        <Icon name="check" size={28} />
      </div>
      <h2 className="text-[34px] font-normal">{title}</h2>
      <div className="flex max-w-md flex-col items-center gap-3 text-[14px] text-neutral-700">
        {children}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <LinkButton variant="secondary" to={back.to}>
          {back.label}
        </LinkButton>
        <Button onClick={onRestart}>Nouvel import</Button>
      </div>
    </Section>
  );
}
