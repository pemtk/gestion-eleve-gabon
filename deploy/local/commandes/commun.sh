# Fonctions partagées par les commandes de ./scovia.
# shellcheck shell=bash
CONFIG="$DOSSIER/scovia.env"
export SAUVEGARDES="$DOSSIER/sauvegardes"
CLE="$DOSSIER/cle-sauvegarde.txt"

dire() { printf '%s\n' "$*"; }
arreter() {
  printf 'Erreur : %s\n' "$*" >&2
  exit 1
}

compose() { docker compose --env-file "$CONFIG" "$@"; }

# Valeur d'un réglage de scovia.env ; vide s'il n'y est pas.
reglage() { sed -n "s/^$1=//p" "$CONFIG" | tail -n 1; }

changer_reglage() {
  local suivant
  suivant="$(mktemp "$DOSSIER/.scovia.env.XXXXXX")"
  grep -v "^$1=" "$CONFIG" >"$suivant" || true
  printf '%s=%s\n' "$1" "$2" >>"$suivant"
  chmod 600 "$suivant"
  mv "$suivant" "$CONFIG"
}

exiger_installation() {
  [ -f "$CONFIG" ] || arreter "Scovia n'est pas encore installé ici : lancez « sudo ./scovia installer »."
}

# Une seule sauvegarde, restauration ou mise à jour à la fois.
verrouiller() {
  exec 9>"$DOSSIER/.verrou"
  flock -n 9 || arreter "une autre commande est déjà en cours (sauvegarde ou mise à jour)."
}

demarrer() {
  compose up -d --wait --wait-timeout 240
}

base() { compose exec -T -e PGOPTIONS=--client-min-messages=warning db "$@"; }

# Vrai si le dossier est sur un autre disque que Scovia. Un disque débranché laisse souvent un dossier vide à sa place.
autre_disque() { [ -d "$1" ] && [ "$(stat -c %d "$1")" != "$(stat -c %d "$DOSSIER")" ]; }

# Chiffre ou déchiffre l'entrée standard avec la clé des sauvegardes (AES-256, altération détectée).
chiffrer() {
  gpg --batch --yes --quiet --homedir "$1" --pinentry-mode loopback --passphrase-file "$CLE" \
    --symmetric --cipher-algo AES256 --output "$2"
}
dechiffrer() {
  gpg --batch --quiet --homedir "$1" --pinentry-mode loopback --passphrase-file "$CLE" --decrypt "$2"
}

# Ouvre une sauvegarde dans un dossier temporaire, après contrôle de son intégrité.
ouvrir_sauvegarde() {
  local fichier="$1" cible="$2"
  [ -f "$fichier" ] || arreter "sauvegarde introuvable : $fichier"
  [ -s "$CLE" ] || arreter "la clé des sauvegardes manque ($CLE)."
  mkdir -m 700 "$cible/gpg" "$cible/contenu"
  dechiffrer "$cible/gpg" "$fichier" >"$cible/sauvegarde.tar" 2>/dev/null ||
    arreter "cette sauvegarde est abîmée, ou n'a pas été faite avec cette clé."
  tar -xf "$cible/sauvegarde.tar" -C "$cible/contenu" base.dump fichiers.tar version.txt
  rm -f "$cible/sauvegarde.tar"
}
