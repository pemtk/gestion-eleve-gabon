# Installe une nouvelle version : sauvegarde, remplacement, et retour automatique en arrière si elle ne démarre pas.
# shellcheck shell=bash
exiger_installation
archive="${1:-}"
[ -f "$archive" ] || arreter "indiquez l'archive reçue : ./scovia mettre-a-jour scovia-local-1.2.0.tar.gz"
verrouiller
export VERROU_PRIS=1

ancienne="$(reglage SCOVIA_VERSION)"
travail="$(mktemp -d "$DOSSIER/.mise-a-jour.XXXXXX")"
trap 'rm -rf "$travail"' EXIT
tar -xzf "$archive" -C "$travail" --strip-components=1
nouvelle="$(cat "$travail/VERSION")"
[ "$nouvelle" != "$ancienne" ] || arreter "la version $nouvelle est déjà installée."
docker load --quiet --input "$travail/images.tar.gz"

dire "Sauvegarde avant la mise à jour…"
# Plus personne n'écrit entre la sauvegarde et la mise à jour : un retour en arrière ne perd rien.
compose stop entree web
if ! ./scovia sauvegarder; then
  # Un second support débranché ne bloque pas ; une sauvegarde absente, si.
  if ! grep -q '"ok":true' etat/sauvegarde.json; then
    demarrer
    arreter "pas de mise à jour sans sauvegarde."
  fi
fi
sauvegarde="$(find "$SAUVEGARDES" -maxdepth 1 -name 'scovia-*.tar.gpg' | sort | tail -n 1)"

changer_reglage SCOVIA_VERSION "$nouvelle"
if demarrer; then
  # Les commandes et la configuration suivent la version ; réglages, clé et sauvegardes restent en place.
  cp "$travail/docker-compose.yml" "$travail/Caddyfile" "$travail/GUIDE.md" "$travail/VERSION" .
  cp "$travail"/commandes/*.sh commandes/
  cp "$travail/scovia" .scovia.nouveau && mv .scovia.nouveau scovia
  demarrer
  compose restart entree # relit sa configuration
  dire "Scovia est passé de la version $ancienne à la version $nouvelle."
else
  dire "La version $nouvelle ne démarre pas : retour à la version $ancienne…" >&2
  SANS_CONFIRMATION=1 ./scovia restaurer "$sauvegarde"
  arreter "mise à jour annulée ; vos données sont celles d'avant. Prévenez l'éditeur."
fi
