import type { BackupReport } from '@sge/shared';
import { Section, Tag } from '~/components/ui';
import { dateLabel } from '~/lib/date';

const SECOND: Record<BackupReport['second'], string> = {
  faite: 'La copie sur le second support est faite.',
  échec: 'La copie sur le second support a échoué : vérifiez que le disque est branché.',
  'non configurée':
    'Aucun second support n’est réglé : si le serveur tombe en panne, les sauvegardes sont perdues avec lui.',
};

/** Dernière sauvegarde faite par le serveur ; au-delà de deux jours, elle est signalée comme en retard. */
export function BackupCard({ backup, late }: { backup: BackupReport | null; late: boolean }) {
  const fine = backup?.ok && !late && backup.second !== 'échec';
  return (
    <Section title="Sauvegarde">
      {backup ? (
        <div className="flex flex-col gap-2 text-[13.5px]">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="tnum">Dernière tentative : {dateLabel(backup.at.slice(0, 10))}</span>
            <Tag tone={fine ? 'hi' : 'warn'}>
              {!backup.ok ? 'Échec' : late ? 'En retard' : fine ? 'Réussie' : 'À vérifier'}
            </Tag>
          </div>
          {backup.message && <p>{backup.message}</p>}
          {backup.ok && <p className="text-neutral-700">{SECOND[backup.second]}</p>}
        </div>
      ) : (
        <p className="text-[13.5px] text-neutral-700">
          Aucune sauvegarde n’a encore été faite sur ce serveur.
        </p>
      )}
    </Section>
  );
}
