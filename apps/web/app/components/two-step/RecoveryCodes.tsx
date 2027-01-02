import { formatRecoveryCode } from '@sge/shared';
import { Notice, Section } from '~/components/ui';

/** Codes de secours, montrés une seule fois : à imprimer, à copier ou à enregistrer. */
export function RecoveryCodes({ codes }: { codes: string[] }) {
  const shown = codes.map(formatRecoveryCode);
  const file = `Codes de secours Scovia\r\nChaque code sert une seule fois.\r\n\r\n${shown.join('\r\n')}\r\n`;
  return (
    <Section title="Vos codes de secours">
      <div className="flex flex-col gap-4">
        <Notice tone="info">
          Notez-les maintenant : ils ne seront plus affichés. Gardez-les ailleurs que sur votre
          téléphone.
        </Notice>
        <ul className="tnum grid grid-cols-2 gap-x-6 gap-y-2 text-[17px] tracking-[.06em]">
          {shown.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
        <a
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(file)}`}
          download="codes-de-secours-scovia.txt"
          className="w-fit text-[14px] text-accent-700 underline underline-offset-4 hover:text-accent-800"
        >
          Enregistrer dans un fichier
        </a>
      </div>
    </Section>
  );
}
