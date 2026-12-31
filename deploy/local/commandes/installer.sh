# Première installation : questions, secrets tirés au hasard, démarrage et sauvegarde quotidienne.
# shellcheck shell=bash
[ "$(id -u)" = 0 ] || arreter "lancez cette commande avec sudo."
[ ! -f "$CONFIG" ] || arreter "Scovia est déjà installé ici ; pour une nouvelle version : ./scovia mettre-a-jour <archive>."
for outil in docker openssl gpg flock tar; do
  command -v "$outil" >/dev/null || arreter "il manque « $outil » sur ce serveur (voir GUIDE.md, « Avant de commencer »)."
done
docker compose version >/dev/null 2>&1 || arreter "il manque « docker compose » (voir GUIDE.md)."
[ -s VERSION ] || arreter "le fichier VERSION manque : décompressez de nouveau l'archive reçue."

demander() { # variable, question, valeur proposée
  local reponse
  [ -n "${!1:-}" ] && return
  read -r -p "$2${3:+ [$3]} : " reponse
  printf -v "$1" '%s' "${reponse:-${3:-}}"
}

dire "Installation de Scovia $(cat VERSION)"
demander SCOVIA_ADRESSE "Adresse du serveur sur le réseau de l'école" "$(hostname -I 2>/dev/null | awk '{print $1}')"
[[ "$SCOVIA_ADRESSE" =~ ^[A-Za-z0-9.-]+$ ]] || arreter "adresse invalide (exemples : 192.168.1.10, scovia.ecole.lan)."
demander ADMIN_NOM "Nom de l'administrateur" "Administrateur"
demander ADMIN_TELEPHONE "Son téléphone, avec l'indicatif (+236…)"
[[ "$ADMIN_TELEPHONE" =~ ^\+[0-9\ ]{8,20}$ ]] || arreter "téléphone invalide : commencez par + et l'indicatif du pays."
if [ -z "${ADMIN_MOT_DE_PASSE:-}" ]; then
  read -r -s -p "Son mot de passe (8 caractères au moins, avec un chiffre) : " ADMIN_MOT_DE_PASSE
  dire
fi
[[ ${#ADMIN_MOT_DE_PASSE} -ge 8 && "$ADMIN_MOT_DE_PASSE" =~ [0-9] ]] || arreter "mot de passe trop faible."
[[ "$ADMIN_MOT_DE_PASSE$ADMIN_NOM" != *[\'\"\$\\]* ]] || arreter "évitez les guillemets, les apostrophes, \$ et \\ dans le nom et le mot de passe."
demander SECOND_SUPPORT "Dossier du second support pour les sauvegardes, par exemple /media/disque (vide = aucun)"
[ -z "$SECOND_SUPPORT" ] || autre_disque "$SECOND_SUPPORT" ||
  arreter "« $SECOND_SUPPORT » n'existe pas ou se trouve sur le même disque que Scovia : branchez le second support."

dire "Chargement des images…"
[ ! -f images.tar.gz ] || docker load --quiet --input images.tar.gz

umask 077
mkdir -p "$SAUVEGARDES"
mkdir -p etat && chmod 755 etat
[ -s "$CLE" ] || openssl rand -hex 32 >"$CLE"
cat >"$CONFIG" <<FIN
# Réglages de Scovia sur ce serveur. Ce fichier contient des secrets : ne l'envoyez à personne.
SCOVIA_VERSION=$(cat VERSION)
SCOVIA_ADRESSE=$SCOVIA_ADRESSE
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 32)
SESSION_SECRET=$(openssl rand -hex 32)
# Sauvegardes : dossier du second support (vide = aucun) et durée de conservation
SECOND_SUPPORT=$SECOND_SUPPORT
CONSERVATION_JOURS=30
FIN

dire "Démarrage (une à deux minutes)…"
# Le compte administrateur ne sert qu'à ce premier démarrage : son mot de passe n'est pas gardé sur le serveur.
if ! ADMIN_NOM="$ADMIN_NOM" ADMIN_TELEPHONE="$ADMIN_TELEPHONE" ADMIN_MOT_DE_PASSE="$ADMIN_MOT_DE_PASSE" demarrer; then
  compose logs --tail 20 api >&2
  # La base vient d'être créée et ne contient rien : on l'efface pour pouvoir recommencer.
  compose down --volumes >/dev/null 2>&1
  rm -f "$CONFIG"
  arreter "le démarrage a échoué ; corrigez le problème indiqué ci-dessus, puis recommencez."
fi
unset ADMIN_NOM ADMIN_TELEPHONE ADMIN_MOT_DE_PASSE
demarrer >/dev/null

if [ -d /etc/cron.d ] && [ -z "${SANS_CRON:-}" ]; then
  cat >/etc/cron.d/scovia <<FIN
# Scovia : sauvegarde chaque nuit, essai de la dernière sauvegarde le premier du mois.
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
30 1 * * * root "$DOSSIER/scovia" sauvegarder >>"$DOSSIER/etat/journal.txt" 2>&1
30 3 1 * * root "$DOSSIER/scovia" verifier >>"$DOSSIER/etat/journal.txt" 2>&1
FIN
  chmod 644 /etc/cron.d/scovia
else
  dire "Attention : la sauvegarde automatique n'est pas programmée (cron absent). Voir GUIDE.md."
fi

cat <<FIN

Scovia est installé : https://$SCOVIA_ADRESSE

1. Sur chaque ordinateur, installez le certificat : http://$SCOVIA_ADRESSE/certificat.crt
2. Connectez-vous avec le téléphone et le mot de passe de l'administrateur.
3. Page « Installation » : envoyez l'identifiant à l'éditeur, puis installez la licence reçue.
4. Recopiez la clé des sauvegardes en lieu sûr, hors de ce serveur : $CLE
   Sans elle, aucune sauvegarde ne peut être relue.
FIN
