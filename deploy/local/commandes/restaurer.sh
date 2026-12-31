# Remplace toutes les données par celles d'une sauvegarde.
# shellcheck shell=bash
exiger_installation
[ -n "${1:-}" ] || arreter "indiquez la sauvegarde : ./scovia restaurer sauvegardes/scovia-….tar.gpg"
[ "${VERROU_PRIS:-}" = 1 ] || verrouiller

travail="$(mktemp -d "$DOSSIER/.restauration.XXXXXX")"
trap 'rm -rf "$travail"' EXIT
# Tout est lu et contrôlé avant de toucher aux données en service.
ouvrir_sauvegarde "$1" "$travail"
version="$(cat "$travail/contenu/version.txt")"
docker image inspect "scovia-api:$version" "scovia-web:$version" >/dev/null 2>&1 ||
  arreter "cette sauvegarde vient de la version $version, absente de ce serveur : chargez d'abord son archive (docker load --input images.tar.gz)."

if [ "${SANS_CONFIRMATION:-}" != 1 ]; then
  dire "Toutes les données actuelles vont être remplacées par : $(basename "$1") (version $version)."
  read -r -p "Écrivez REMPLACER pour continuer : " reponse
  [ "$reponse" = REMPLACER ] || arreter "restauration annulée, rien n'a changé."
fi

changer_reglage SCOVIA_VERSION "$version"
compose stop entree web api
compose up -d --wait db
# La nouvelle base est complète avant que l'ancienne ne disparaisse.
base dropdb -U scovia --if-exists --force scovia_nouvelle
base createdb -U scovia scovia_nouvelle
base pg_restore -U scovia -d scovia_nouvelle --no-owner --exit-on-error <"$travail/contenu/base.dump"
compose run --rm -T --no-deps --entrypoint sh api -c \
  'rm -rf /data/files/.restauration && mkdir /data/files/.restauration && tar -xf - -C /data/files/.restauration' \
  <"$travail/contenu/fichiers.tar"
base dropdb -U scovia --if-exists --force scovia
base psql -U scovia -d postgres -qc 'alter database scovia_nouvelle rename to scovia'
compose run --rm -T --no-deps --entrypoint sh api -c '
  cd /data/files &&
  find . -mindepth 1 -maxdepth 1 ! -name .restauration -exec rm -rf {} + &&
  find .restauration -mindepth 1 -maxdepth 1 -exec mv {} . \; &&
  rmdir .restauration' </dev/null
demarrer
dire "Restauration terminée : version $version, données de $(basename "$1")."
