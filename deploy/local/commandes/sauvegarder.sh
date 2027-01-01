# Sauvegarde chiffrée de la base et des documents, copiée sur le second support, avec un compte rendu pour l'application.
# shellcheck shell=bash
exiger_installation
[ "${VERROU_PRIS:-}" = 1 ] || verrouiller

faite=false
second="non configurée"
message=""
travail="$(mktemp -d "$DOSSIER/.sauvegarde.XXXXXX")"

compte_rendu() {
  local suivant="$DOSSIER/etat/.sauvegarde.json"
  printf '{"at":"%s","ok":%s,"second":"%s","message":"%s"}\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$faite" "$second" "$message" >"$suivant"
  chmod 644 "$suivant"
  mv "$suivant" "$DOSSIER/etat/sauvegarde.json"
}
terminer() {
  local code=$?
  rm -rf "$travail"
  if [ "$faite" = false ]; then
    message="La sauvegarde n'a pas abouti : espace disque ou services à vérifier sur le serveur."
    dire "Échec de la sauvegarde." >&2
  fi
  compte_rendu
  exit "$code"
}
trap terminer EXIT

umask 077
nom="scovia-$(date +%Y%m%d-%H%M%S).tar.gpg"
mkdir -m 700 "$travail/gpg" "$travail/contenu"
# La base d'abord : un document ajouté entre-temps est en trop, jamais en moins.
base pg_dump -U scovia -d scovia --format=custom >"$travail/contenu/base.dump"
compose exec -T api tar -C /data/files -cf - . >"$travail/contenu/fichiers.tar"
reglage SCOVIA_VERSION >"$travail/contenu/version.txt"
tar -C "$travail/contenu" -cf - base.dump fichiers.tar version.txt | chiffrer "$travail/gpg" "$travail/$nom"
# Relue avant d'être gardée : une sauvegarde illisible n'en est pas une.
dechiffrer "$travail/gpg" "$travail/$nom" | tar -tf - >/dev/null
mv "$travail/$nom" "$SAUVEGARDES/$nom"
faite=true
dire "$(date '+%Y-%m-%d %H:%M') Sauvegarde faite : $SAUVEGARDES/$nom"

# Efface les sauvegardes trop anciennes, en gardant toujours les sept dernières.
nettoyer() {
  local jours
  jours="$(reglage CONSERVATION_JOURS)"
  find "$1" -maxdepth 1 -name 'scovia-*.tar.gpg' -printf '%f\n' | sort -r | tail -n +8 |
    while read -r ancienne; do
      find "$1/$ancienne" -mtime "+${jours:-30}" -delete
    done
}
nettoyer "$SAUVEGARDES"

copie="$(reglage SECOND_SUPPORT)"
if [ -n "$copie" ]; then
  second="échec"
  if autre_disque "$copie" && cp "$SAUVEGARDES/$nom" "$copie/.$nom" && cmp -s "$SAUVEGARDES/$nom" "$copie/.$nom" &&
    mv "$copie/.$nom" "$copie/$nom"; then
    second="faite"
    nettoyer "$copie"
    dire "Copie faite sur le second support : $copie"
  else
    dire "Attention : la copie sur le second support a échoué ($copie) : est-il branché ?" >&2
    exit 1
  fi
fi
