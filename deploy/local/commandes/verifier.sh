# Essaie une sauvegarde : restaurée dans une base à part, comptée, puis effacée. Les données en service ne bougent pas.
# shellcheck shell=bash
exiger_installation
verrouiller
fichier="${1:-$(find "$SAUVEGARDES" -maxdepth 1 -name 'scovia-*.tar.gpg' | sort | tail -n 1)}"
[ -n "$fichier" ] || arreter "aucune sauvegarde à vérifier."

travail="$(mktemp -d "$DOSSIER/.essai.XXXXXX")"
nettoyage() {
  base dropdb -U scovia --if-exists --force scovia_essai >/dev/null 2>&1 || true
  rm -rf "$travail"
}
trap nettoyage EXIT

ouvrir_sauvegarde "$fichier" "$travail"
base dropdb -U scovia --if-exists --force scovia_essai
base createdb -U scovia scovia_essai
base pg_restore -U scovia -d scovia_essai --no-owner --exit-on-error <"$travail/contenu/base.dump"
compter() { base psql -U scovia -d scovia_essai -tAc "select count(*) from $1"; }
documents="$(tar -tf "$travail/contenu/fichiers.tar" | grep -cv '/$' || true)"
dire "$(date '+%Y-%m-%d %H:%M') Sauvegarde valable : $(basename "$fichier") (version $(cat "$travail/contenu/version.txt"))"
dire "  $(compter organizations) organisations, $(compter users) comptes, $(compter staff) dossiers du personnel, $documents documents."
