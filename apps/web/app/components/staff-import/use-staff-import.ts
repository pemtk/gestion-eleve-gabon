import { useState } from 'react';
import { useFetcher } from 'react-router';
import {
  STAFF_IMPORT_MAX_ROWS,
  decodeCsv,
  parseStaffCsv,
  type StaffImportField,
  type StaffImportResult,
  type StaffImportRow,
} from '@sge/shared';

/** Réponse de la page d'import : le résultat de l'API, ou l'erreur à afficher. */
export type StaffImportReply = ({ ok: true } & StaffImportResult) | { ok: false; error: string };

/**
 * État de l'import du personnel : lecture du fichier, contrôle par le serveur après chaque correction,
 * puis envoi des seules lignes valides.
 */
export function useStaffImport() {
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<StaffImportRow[]>([]);
  const [ignoredColumns, setIgnoredColumns] = useState<string[]>([]);
  const [onlyErrors, setOnlyErrors] = useState(true);
  const [editing, setEditing] = useState<number | null>(null);
  const [problem, setProblem] = useState('');
  const checker = useFetcher<StaffImportReply>();
  const submitter = useFetcher<StaffImportReply>();

  const send = (fetcher: typeof checker, intent: string, sent: StaffImportRow[]) =>
    fetcher.submit({ intent, rows: JSON.stringify(sent) }, { method: 'post' });
  const check = (next: StaffImportRow[]) => {
    submitter.reset();
    void send(checker, 'check', next);
  };

  const checking = checker.state !== 'idle';
  const reviewed = !checking && checker.data?.ok ? checker.data : undefined;
  const sent = submitter.data;
  // Une ligne valide au contrôle peut être refusée à l'envoi, si un collègue a créé la personne entre-temps.
  const messages = new Map(
    [...(reviewed?.errors ?? []), ...(sent?.ok ? sent.errors : [])].map((error) => [
      error.line,
      error.message,
    ]),
  );
  const rejected = rows.filter((row) => messages.has(row.line));
  const accepted = reviewed ? rows.filter((row) => !messages.has(row.line)) : [];
  const done = sent?.ok && sent.created > 0 ? sent : undefined;

  const loadFile = async (file?: File) => {
    if (!file) return;
    const parsed = parseStaffCsv(decodeCsv(await file.arrayBuffer()));
    if (/\.(xlsx?|ods)$/i.test(file.name))
      setProblem('Enregistrez d’abord le classeur au format CSV, puis déposez ce nouveau fichier.');
    else if (parsed.missingColumns.length)
      setProblem(
        `Colonnes manquantes : ${parsed.missingColumns.join(', ')}. Téléchargez le modèle.`,
      );
    else if (!parsed.rows.length) setProblem('Le fichier ne contient aucune ligne.');
    else if (parsed.rows.length > STAFF_IMPORT_MAX_ROWS)
      setProblem(`${STAFF_IMPORT_MAX_ROWS} lignes au maximum par fichier.`);
    else {
      setProblem('');
      setFileName(file.name);
      setIgnoredColumns(parsed.ignoredColumns);
      setRows(parsed.rows);
      setOnlyErrors(true);
      setEditing(null);
      check(parsed.rows);
    }
  };

  /** Enregistre la correction d'une ligne et refait contrôler l'ensemble (doublons compris). */
  const fix = (line: number, patch: Partial<Record<StaffImportField, string>>) => {
    const next = rows.map((row) => (row.line === line ? { ...row, ...patch } : row));
    setRows(next);
    setEditing(null);
    check(next);
  };

  const restart = () => {
    setRows([]);
    checker.reset();
    submitter.reset();
  };

  const failed = [checker, submitter].find(
    ({ state, data }) => state === 'idle' && data?.ok === false,
  );
  return {
    fileName,
    rows,
    ignoredColumns,
    messages,
    accepted,
    rejected,
    done,
    checking,
    reviewed: !!reviewed,
    submitting: submitter.state !== 'idle',
    refusedOnSend: sent?.ok === true && !sent.created,
    problem: problem || (failed?.data?.ok === false ? failed.data.error : ''),
    onlyErrors: onlyErrors && rejected.length > 0,
    setOnlyErrors,
    editing,
    setEditing,
    loadFile,
    fix,
    recheck: () => check(rows),
    confirm: () => void send(submitter, 'import', accepted),
    restart,
  };
}
