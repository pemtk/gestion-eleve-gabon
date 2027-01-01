# Scovia sur le serveur de l'école

Scovia tourne sur un ordinateur de l'école. Les autres ordinateurs l'ouvrent dans leur navigateur, par le réseau local.
Internet n'est pas nécessaire.

## Avant de commencer

- Un ordinateur allumé en permanence, sous Linux (Ubuntu ou Debian), avec 4 Go de mémoire et 20 Go libres, sur onduleur si possible.
- Une adresse fixe sur le réseau de l'école (réglage de la box ou du routeur), par exemple `192.168.1.10`.
- L'heure du serveur doit être juste.
- Docker, avec « docker compose », et les outils `gnupg`, `openssl` et `cron` :
  `sudo apt install gnupg openssl cron`, puis Docker selon <https://docs.docker.com/engine/install/>. C'est la seule étape qui demande Internet.
- Un disque externe ou une clé USB, branché en permanence, pour la deuxième copie des sauvegardes.

## Installer

```bash
tar -xzf scovia-local-1.0.0.tar.gz
sudo mv scovia-local-1.0.0 /opt/scovia
cd /opt/scovia
sudo ./scovia installer
```

La commande pose quelques questions : adresse du serveur, administrateur, dossier du disque externe. Ensuite :

1. **Certificat.** Sur chaque ordinateur, ouvrez `http://<adresse du serveur>/certificat.crt` et installez le fichier comme
   « autorité de certification racine de confiance ». Sans lui, le navigateur affiche un avertissement ; la connexion reste chiffrée.
2. **Licence.** Connectez-vous avec le compte administrateur, page « Installation ». Envoyez l'identifiant affiché à l'éditeur,
   puis installez le fichier reçu. Avant cela, rien ne peut être enregistré.
3. **École.** Créez l'école et sa direction dans « Organisations », puis le code de la direction dans « Codes d'activation ».
4. **Clé des sauvegardes.** Recopiez `/opt/scovia/cle-sauvegarde.txt` hors du serveur (papier, coffre). **Sans cette clé, aucune
   sauvegarde ne peut être relue**, ni par vous, ni par l'éditeur.

## Donner accès à une personne

Ce serveur n'envoie pas de SMS. La direction crée le compte, ouvre « Codes d'activation », crée un code et le remet en main propre.
La personne choisit « Code » sur la page de connexion. Le code sert une fois et expire après 48 heures. Même méthode pour un mot de
passe oublié.

L'inscription des parents par eux-mêmes et l'application mobile ne sont pas prévues sur un serveur local.

## Connexion en deux étapes

Chacun peut l'activer dans « Sécurité du compte », en bas du menu. Téléphone et codes de secours perdus : la direction débloque la
personne dans « Accès », l'administrateur dans « Utilisateurs ». Si l'unique administrateur est bloqué, depuis `/opt/scovia` :
`sudo docker compose --env-file scovia.env exec db psql -U scovia scovia -c "delete from two_step where user_id in (select id from users where role = 'admin')"`.
Gardez la même valeur `JWT_SECRET` en changeant de serveur ; sinon, il faudra débloquer chaque compte concerné.

## Sauvegardes

Chaque nuit à 1 h 30 : la base et les documents sont sauvegardés, chiffrés, relus, puis copiés sur le disque externe. Le premier du
mois, la dernière sauvegarde est restaurée à blanc pour vérifier qu'elle marche. La page « Installation » montre la dernière sauvegarde
et signale un échec, un retard ou un disque débranché ; le détail est dans `etat/journal.txt`.

| Besoin | Commande (dans `/opt/scovia`) |
| --- | --- |
| Voir l'état | `sudo ./scovia etat` |
| Sauvegarder maintenant | `sudo ./scovia sauvegarder` |
| Essayer une sauvegarde, sans rien changer | `sudo ./scovia verifier` |
| Revenir à une sauvegarde | `sudo ./scovia restaurer sauvegardes/scovia-….tar.gpg` |

Dans `scovia.env` : `CONSERVATION_JOURS` (30 par défaut ; les sept dernières sont toujours gardées) et `SECOND_SUPPORT`.

## Changer de serveur

1. Sur le nouveau serveur, installez la même version de Scovia.
2. Remplacez sa `cle-sauvegarde.txt` par celle de l'ancien serveur.
3. Copiez la sauvegarde dans `sauvegardes/`, puis `sudo ./scovia restaurer sauvegardes/scovia-….tar.gpg`.

La licence suit les données : inutile d'en demander une autre.

## Mettre à jour

```bash
sudo ./scovia mettre-a-jour /chemin/scovia-local-1.1.0.tar.gz
```

Une sauvegarde est faite d'abord. Si la nouvelle version ne démarre pas, l'ancienne et ses données sont remises en place toutes seules.
Vérifiez avant que la licence couvre cette version (page « Installation »).

## Licence

- 30 jours avant la fin, l'administrateur et la direction voient un message.
- Après la fin, tout continue pendant le délai de grâce prévu.
- Ensuite, Scovia passe en **consultation seule** : rien n'est effacé, tout reste lisible, mais rien ne s'enregistre jusqu'à la
  nouvelle licence.
- Le contrôle se fait sur le serveur. Aucune donnée de personnel ou de paie n'est envoyée à l'éditeur.
