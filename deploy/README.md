# Vendre Scovia installé chez un client (côté éditeur)

Le guide remis au client est [`local/GUIDE.md`](local/GUIDE.md).

## Une fois pour toutes : la clé de signature

```bash
npm run build:packages && npm run build -w @sge/api
npm run license:keys -w @sge/api -- "$HOME/scovia-cle-privee.txt"
```

- **Clé privée** (le fichier) : à garder en deux endroits sûrs, jamais dans le dépôt. Son contenu va dans la variable secrète
  `LICENSE_PRIVATE_KEY` du serveur de l'API hébergée ; la page « Licences » de l'administrateur s'ouvre alors. Perdue, elle empêche tout
  renouvellement ; volée, elle permet à d'autres d'émettre des licences.
- **Clé publique** (affichée à l'écran) : dans GitHub, *Settings → Secrets and variables → Actions → Variables*, sous le nom
  `LICENSE_PUBLIC_KEY`. Elle n'est pas secrète.

## Pour chaque version

GitHub → *Actions* → « Édition locale » → *Run workflow*, avec le numéro de version. L'archive est à télécharger en bas de la page
d'exécution (ou `LICENSE_PUBLIC_KEY=… deploy/preparer-local.sh 1.0.0` sur un ordinateur avec Docker).

## Pour chaque client

1. Le client installe l'archive et envoie l'identifiant de sa page « Installation ».
2. Page « Licences » : émettre la licence, télécharger le fichier, l'envoyer.
3. Pour renouveler : bouton « Renouveler », même envoi.

## Ce que la licence ne fait pas

Le contrôle est local : une suspension ou une révocation n'atteint pas un serveur sans Internet avant la fin de sa licence. Et une
personne qui maîtrise le serveur et modifie le logiciel peut contourner ce contrôle, comme pour tout logiciel installé chez un client :
le contrat reste nécessaire, et le code source ne devrait pas être public.
