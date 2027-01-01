import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { backupReportSchema, type BackupReport } from '@sge/shared';

/** Compte rendu de la dernière sauvegarde, déposé par le script du serveur ; null s'il n'y en a pas encore. */
export async function readBackupReport(): Promise<BackupReport | null> {
  const dir = process.env.STATUS_DIR;
  if (!dir) return null;
  try {
    const parsed = backupReportSchema.safeParse(
      JSON.parse(await readFile(join(dir, 'sauvegarde.json'), 'utf8')),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
