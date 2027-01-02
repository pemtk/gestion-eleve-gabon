# Gestion Élève — Gabon

Plateforme de suivi et de gestion des élèves pour les établissements scolaires du Gabon
(manuel utilisateur : sept profils, deux supports).

| Profil | Support | Où dans le code |
| --- | --- | --- |
| Élève, Parent, Enseignant | Mobile (Expo / React Native) | `apps/mobile/src/screens/{eleve,parent,prof}.tsx` |
| Établissement (admin école) | Web | `apps/web/app/routes/ecole/` |
| Agent | Web | `apps/web/app/routes/agent/` |
| Partenaire institutionnel | Web (lecture seule, données agrégées) | `apps/web/app/routes/partenaire/` |
| Administrateur plateforme | Web | `apps/web/app/routes/admin/` |

L'interface suit le design « plateforme multiprofile » (système **Classical** : Cormorant Garamond + Lora,
un accent doré, filets fins, contours plutôt que aplats).

## Architecture

```
apps/
  api/      NestJS 12 (ESM) — REST /api, JWT, validation zod, PostgreSQL (Drizzle ORM), Vitest
  web/      React Router 8 (mode framework, SSR) + Tailwind v4
  mobile/   Expo SDK 58 + expo-router, French UI, file d'attente hors ligne
packages/
  shared/         rôles et droits (§13.2 du manuel), schémas zod, règles métier, données de démo
  design-tokens/  jetons Classical : thème Tailwind (CSS) et équivalent React Native (TS)
```

Les règles métier vivent dans `packages/shared` et sont partagées par les trois applications :
règles du mot de passe, validation du CSV d'élèves, seuil de confidentialité (10), matrice des droits,
fonctionnalités par formule d'abonnement.

## Organisation du code

```
apps/api/src/<domaine>/      contrôleur (routes) + service (règles) + accès (droits) — un domaine par dossier
apps/web/app/routes/         une page = un fichier (chargeur, action, composition)
apps/web/app/components/     ui/ et blocks/ (briques), puis un dossier par fonctionnalité (users/, import/, config/…)
apps/mobile/src/features/    un dossier par fonctionnalité : XxxScreen.tsx, components/, use-xxx.ts, types.ts
apps/mobile/src/app/         routes expo-router : ré-exportent les écrans, rien d'autre
packages/shared/             règles métier et validation partagées (API, web, mobile)
```

Conventions détaillées (taille des fichiers, logique séparée de l'affichage, Prettier) : voir `CLAUDE.md`.

## Démarrer

Node ≥ 22.

```bash
npm install
docker compose up -d db    # PostgreSQL 16 sur localhost:5432 (ou votre propre serveur)
cp .env.example .env       # DATABASE_URL, secrets…
npm run build:packages     # compile packages/shared et packages/design-tokens
export DATABASE_URL=postgres://sge:sge@localhost:5432/sge
npm run dev:api            # applique les migrations, charge la démo, puis http://localhost:3000/api/health
npm run dev:web            # http://localhost:5173
npm run dev:mobile         # Expo (QR code / émulateur)
```

En développement, la page de connexion propose des **profils de démonstration**
(connexion directe, sans SMS). Code OTP en dehors de la production : `123456`.
Mot de passe des comptes de démo : `motdepasse1`.

Mobile : `npm run dev:mobile` détecte l'adresse IP locale au démarrage (`scripts/local-ip.mjs`) et l'injecte dans
`EXPO_PUBLIC_API_URL` — rien à configurer pour un appareil réel sur le même réseau. Cas particuliers
(émulateur Android : `http://10.0.2.2:3000/api`) : surchargez `EXPO_PUBLIC_API_URL` dans `.env`. Voir `.env.example`.

Contact du support affiché dans l'application : `EXPO_PUBLIC_SUPPORT_EMAIL` et `EXPO_PUBLIC_SUPPORT_PHONE`. Tant qu'ils ne sont
pas renseignés, l'application n'affiche aucun contact.

Tout lancer avec Docker : `docker compose up --build` (web : 5173, API : 3000). Renseignez d'abord `JWT_SECRET` et
`SESSION_SECRET` dans `.env` (`openssl rand -hex 32` pour chacune) : sans clé sûre, l'API et le site refusent de démarrer.
Les comptes de démonstration ne sont chargés qu'avec `SEED_DEMO=true`.

## Vérifications

```bash
npm run typecheck   # tous les paquets
npm run lint        # API (oxlint)
npm test            # paquet partagé + API (unitaires, puis intégration sur PostgreSQL)
```

Les tests d'intégration de l'API exigent `DATABASE_URL` vers une base **dédiée aux tests**
(elle est vidée à chaque test) : `export DATABASE_URL=postgres://sge:sge@localhost:5432/sge_test`.

## Isolation entre établissements (multi-tenant)

Plusieurs écoles partagent la même base ; chacune ne voit et ne modifie que ses données.

- **Le tenant est l'organisation de type « École »** (`organizations`). Chaque compte scolaire (direction, enseignant,
  élève, parent) a un `school_id` ; agent, partenaire et administrateur n'en ont pas (profils multi-établissements).
- **L'identifiant d'école vient du jeton signé** (`schoolId`), jamais de l'URL ni du corps de la requête.
  Les contrôleurs le lisent avec `schoolOf(user)` et filtrent chaque requête dessus.
- **Une ressource d'une autre école est introuvable (404)**, en lecture comme en écriture : on ne révèle pas son existence.
- **La base l'impose aussi** : `school_id` obligatoire avec clé étrangère sur toutes les tables scolaires, et clé étrangère
  composite `students (class_id, school_id) → classes (id, school_id)` (un élève ne peut pas être rattaché à la classe d'une autre école).
- Par école : abonnement et formule (`org_subscriptions`), référent vie scolaire (`settings`), année scolaire, classes
  (nom unique **par école**), élèves, enseignants, absences, notes, annonces, signalements, tâches, conversations.
- **Parents et enfants** : un parent voit les enfants rattachés à son compte (`student_parents.parent_user_id`), même dans
  plusieurs écoles. Un code valide rattache tout de suite ; un code déjà utilisé deux fois crée une demande que l'école
  valide (la validation crée le rattachement). Le temps de travail vient des séances chronométrées enregistrées à chaque
  tâche terminée (`work_sessions`).
- **Espace enseignant** : tout part de ses **affectations** (enseignant × classe × matière). Une classe qui n'y figure pas est
  introuvable (404), même dans la même école. Les **tâches** sont publiées pour une classe et leur **avancement est propre à
  chaque élève** (`task_completions` : en cours, terminée, à refaire, avec temps, auto-évaluation, preuve et points).
  L'**appel** (`attendance_records`) est l'unique source des absences : la page « Absences » de l'école en est une vue.
  Les **notes** sont des évaluations (classe × matière × trimestre × libellé) publiées par l'enseignant, visibles aussitôt
  de l'élève et du parent ; une note publiée n'est jamais écrasée (la correction passe par l'école, avec motif, historisée).
  Les **signalements** créent un dossier : « confidentiel » pour le référent, « conduite » visible de l'école.
- Par utilisateur : points et série, préférences d'alerte, récompenses, notifications lues, visibilité de la photo.
- **L'agent** ne voit que les écoles de son périmètre (`user_scopes`). Les codes parents sont uniques sur toute la plateforme.
- Le jeu de démonstration contient **deux écoles** : Lycée Léon Mba (profils de démo) et Collège Bessieux
  (direction : `07 00 00 05` / `motdepasse1`, formule Essentiel). Les tests `apps/api/test/isolation.e2e-spec.ts` vérifient le cloisonnement.

## Personnel de l'établissement

Espace web « Personnel » de l'école (`apps/api/src/staff`, `apps/web/app/components/staff`), premier lot des fonctionnalités de ressources humaines :

- **Dossiers** : matricule automatique, poste, campus, département, responsable ; un départ archive le dossier, rien ne se supprime.
- **Contrats** : l'état (à signer, en cours, expire bientôt, expiré, rompu) est calculé d'après les dates ; les montants sont des décimaux
  exacts (`numeric`), jamais des flottants. Le délai d'alerte se règle par école.
- **Confidentialité** : la liste, la fiche, l'export et les alertes ne contiennent aucune rémunération. Seule la lecture des contrats d'une
  personne la donne, et chaque lecture est inscrite au journal d'audit, comme celle des documents. Chaque action demande le droit
  correspondant (voir « Accès de l'établissement »).
- **Historique** : chaque changement garde l'ancienne et la nouvelle valeur, l'auteur et le motif.

## Présences, congés et heures de cours

Code dans `apps/api/src/staff/time` ; règles dans `packages/shared/src/{attendance,leave,teaching-hours}.ts`.

- **Présences** (`/ecole/presences`) : feuille par jour et bilan du mois. Une personne sans ligne est « non pointée », jamais présumée présente.
- **Congés** (`/ecole/conges`) : demande, vérification, approbation ou refus. Le solde est toujours recalculé (droits ajoutés moins congés approuvés) ;
  annuler un congé approuvé rend ses jours. Types, jours décomptés et vérification obligatoire se règlent par école. **Aucune durée légale n'est
  fournie** : les droits sont saisis par l'école. Le type de congé n'apparaît pas sur la feuille de présence.
- **Heures de cours** (`/ecole/heures`) : les cours prévus viennent des emplois du temps ; `teaching_sessions` garde ce qui s'est passé (dispensé,
  annulé, reporté, remplacé) avec une copie de l'horaire. Les heures d'un remplacement reviennent au remplaçant. Des heures validées ne changent
  plus sans réouverture motivée, inscrite au journal d'audit ; elles servent de base à la paie.
- Pas encore fait : import ou pointeuse, jours fériés, demande de congé par l'employé lui-même (portail du personnel).

## Paie

Code dans `apps/api/src/payroll` et `apps/web/app/components/payroll` ; calcul pur et exact (centimes entiers) dans `packages/shared/src/payroll-calc.ts`.

- **Aucun taux fourni** : cotisations (taux, plafond, part employeur) et impôts (montant, taux ou barème par tranches) sont saisis par l'école
  (`/ecole/paie?tab=rubriques`) et doivent être validés par un comptable. Sans rubrique, le bulletin ne contient que le salaire du contrat.
- **Ordre du calcul** : gains, cotisations sur le salaire soumis, impôts sur le salaire soumis moins les cotisations, puis retenues.
  Chaque ligne calculée est arrondie au franc.
- **Repris automatiquement** : contrat signé du mois (le plus récent), heures de cours validées, congés sans solde approuvés et absences non
  justifiées. Le salaire d'un mois incomplet n'est pas réduit : le bulletin le signale et l'école l'ajuste.
- **Étapes** : Brouillon (recalculable), Validée (montants figés), Clôturée (bulletins PDF, dessinés dans `payroll/pdf`). Rouvrir exige un motif et garde une copie des
  bulletins dans `payroll_revisions`. Droits : `payroll.prepare` pour préparer, `payroll.validate` pour valider, clôturer et rouvrir.
- Pas encore fait : déclarations, envoi du bulletin à l'employé.

### Paiements, avances et prêts

Code dans `apps/api/src/payroll/{payments,loans}` ; règles dans `packages/shared/src/{salary-payments,loans}.ts`.

- **Paiements** : total, partiel ou groupé, sur une paie clôturée, sans jamais dépasser le net. Un versement ne s'efface pas, il s'annule avec un
  motif. Une paie dont des salaires sont versés ne se rouvre plus : l'écart se corrige sur la paie suivante.
- **Avances et prêts** (`/ecole/avances`) : demande, accord, versement, puis retenue automatique sur la paie ou remboursement direct. Une retenue
  compte dans le solde quand sa paie est clôturée. Reporter un mois allonge la durée. L'intérêt (0 par défaut) est un pourcentage du montant total.
- Soldes et échéanciers sont recalculés à chaque lecture, jamais stockés.
- Droits : `payments.write`, `loans.manage`, `loans.approve`.

## Portail du personnel, alertes et rapports

- **« Mon dossier »** (`/personnel`, `/enseignant/dossier`, `/ecole/mon-dossier`) : informations, contrats signés, bulletins clôturés et versements, congés,
  présences, heures de cours et documents partagés. Tout part du dossier relié au compte (`staff.user_id`), jamais d'un identifiant reçu.
- **Ouverture** : depuis la fiche d'une personne, avec le droit de consulter les salaires. Un enseignant garde son compte ; une autre personne reçoit
  un compte `personnel` (web uniquement) et un SMS d'invitation. Un numéro ne porte qu'un compte : celui d'un parent ne peut pas servir ici.
- **Coordonnées** : la personne demande, l'école accepte ou refuse (`staff_change_requests`). Rien ne change avant.
- **Alertes** : notifications internes, sans aucun montant (`staff-notices.service.ts` pour les actions, `staff-alerts.scheduler.ts` chaque matin pour
  les contrats, les heures à valider et les échéances de prêt). Pas encore de SMS ni d'e-mail pour ces alertes.
- **Rapports** (`/ecole/rapports`) : neuf rapports, chacun avec son droit, à l'écran et en PDF, Excel ou CSV. Les filtres de campus, de département et de
  catégorie portent sur l'affectation actuelle de la personne.

## Recrutement

`/ecole/recrutement` (droit `recruitment.manage`) : postes à pourvoir, candidatures, entretiens évalués et décision.
Une candidature **retenue** s'embauche : elle devient un dossier du personnel avec ses pièces (il faut aussi `staff.write`), puis
le contrat s'ajoute dans ce dossier. Une candidature non retenue peut être effacée, fichiers compris. Les accès « Responsable RH »
créés avant cette version n'ont pas ce droit : la direction le coche dans « Accès ».

## Identité de l'école

`/ecole/identite` (direction seule) : nom officiel, logo, couleur, coordonnées, signature et mention de bas de page. Elle s'applique
au menu des espaces établissement, enseignant et personnel, aux bulletins et aux rapports PDF. Les couleurs proposées sont dans
`accentPalettes` (`packages/design-tokens`), à la même clarté que le doré pour garder les contrastes.

Une école qui choisit une adresse obtient `/connexion/<adresse>`, à son nom. Cette page publique montre son nom, sa couleur, son
logo et sa bannière, jamais ses coordonnées ni sa signature. `WEB_URL` donne l'adresse affichée dans la page de réglage.

## Accès de l'établissement

La direction donne à chaque collaborateur son propre accès (page « Accès », `apps/api/src/school/access`, règles dans `packages/shared/src/school-access.ts`) :

- **Profils** : directeur général, responsable RH, comptable, censeur, responsable de campus. Chaque profil propose des droits, ajustables un par un ;
  seul le directeur général a tous les droits et peut gérer les accès. Un accès peut être limité à un campus pour les droits sur le personnel.
- **Refus par défaut** : pour un accès limité, `SchoolAccessGuard` refuse toute route sans `@Allow('<droit>')` (ou `@AllowAnyAccess()`).
  Toute nouvelle route de l'espace établissement doit donc déclarer son droit.
- **Effet immédiat** : les droits sont relus en base à chaque requête ; un accès retiré est déconnecté aussitôt et ne peut plus se reconnecter.
- Un compte « établissement » sans ligne dans `school_access` est la direction d'origine : il garde tous les droits.
- Création, modification, retrait et rétablissement sont inscrits au journal d'audit.

## Notes, coefficients et bulletins

- Une moyenne de matière pondère chaque note par le coefficient de son évaluation ; la moyenne générale pondère chaque matière
  par son coefficient : celui de la classe, sinon celui de l'école, sinon 1 (Configuration, onglet « Coefficients »). Arrondi au centième.
- Les calculs sont dans `packages/shared/src/report-cards.ts` ; l'application, le web et le PDF donnent donc la même moyenne.
- Bulletin : l'enseignant écrit une appréciation par matière, l'école une appréciation générale, puis publie classe par classe.
  Le contenu est **figé** à la publication ; si une note ou un coefficient change, le bulletin passe à « À republier ».
  Les bulletins d'une année passée ne changent plus. La moyenne annuelle paraît au 3ème trimestre.
- Ex æquo : même rang, le suivant est sauté (1, 2, 2, 4). Un élève sans note n'est pas classé.

## Frais de scolarité

- **Tarifs** : fixés pour l'année active, pour toute l'école ou certaines classes (`fees`, `fee_classes`). Chaque élève inscrit reçoit sa ligne dans
  `student_fees` (`syncStudentFees`) ; un élève parti garde les frais échus avant son départ ; les années passées ne bougent plus.
- **Encaissements** (`/ecole/scolarite`) : versement total ou partiel, réparti du frais le plus ancien au plus récent (`settleCharges`). Chaque versement
  crée un reçu PDF numéroté par école (R-000001). Un encaissement ne s'efface pas : il s'annule avec un motif et son reçu reste dans l'historique.
- **Impayés** : filtre « En retard », téléphone de la personne à joindre, relance des parents dans l'application (aucun SMS).
- **Droits** : `fees.collect` pour encaisser et relancer, `fees.manage` pour les tarifs, les réductions et les annulations.
- **Parents** (application, `/parent/scolarite`) : reste à payer, échéances et reçus. Le paiement se fait auprès de l'école.

## Essai, emplois du temps et absences

- **Essai** : une école en essai dispose des fonctions de la formule Standard (`openFeatures`). Un enseignant peut être ajouté dans toutes les formules ;
  sans SMS inclus, il active son compte avec « Code SMS » et son numéro.
- **Conflits d'horaire** (`TimetableConflictsService`) : classe, enseignant ou salle déjà pris. L'API répond 409 `TIMETABLE_CONFLICT` ; `force: true` garde
  le créneau (classes regroupées, demi-groupes).
- **Motif d'absence** : le parent le donne dans l'application (`/parent/absences`), l'école l'accepte ou non sur la page des absences.
- **Notes** : chaque évaluation porte sa date ; un trimestre qui n'a pas commencé est refusé.

## Vie courante de l'école

- **Départ et retour** : un élève ou un enseignant parti n'est jamais effacé. Son compte est fermé (le numéro redevient libre), ses notes,
  absences et tâches restent ; un élève peut être réinscrit. Un changement de classe se fait depuis la fiche de l'élève.
- **Années scolaires** : chaque année garde ses trimestres et ses notes (`evaluations.year`) ; une seule est active. L'activer reconduit
  les affectations ; les notes des autres années se relisent dans « Résultats ». Le trimestre proposé est celui en cours.
- **Appel par cours** : les cours viennent de l'emploi du temps ; sans emploi du temps, un appel par matière. Jamais pour un jour à venir.
  Corriger une absence prévient les parents.
- **Abonnement** : essai de 30 jours, puis consultation seule (`isSuspended` dans `packages/shared/src/subscriptions.ts`) ; une période
  payée dépassée s'affiche « À renouveler » sans couper l'école. Dans une école suspendue, les enseignants consultent mais ne publient
  plus (les signalements restent possibles). Les paiements reçus se saisissent dans « Abonnements › Paiements ».
- **Incidents** : ouverts par la plateforme elle-même (SMS refusés, rappels automatiques en panne), fermés au retour à la normale.
  `GET /api/health` vérifie la base et répond 503 si elle est injoignable.
- **Heure** : l'API travaille à l'heure de Bangui et de Libreville (UTC+1, `apps/api/src/common/timezone.ts`) ; les rappels partent entre 7 h et 19 h.

## Indicateurs

Les tableaux de bord (école, agent, partenaire, administrateur, vue réseau) sont **calculés à partir des données** et changent avec elles
(`apps/api/src/indicators`, `apps/api/src/dashboard`). Définitions :

| Indicateur | Calcul |
| --- | --- |
| Élèves actifs | comptes élèves activés (code SMS saisi) / élèves qui ont un téléphone ; les autres, sans compte, sont comptés à part |
| Parents rattachés | élèves ayant au moins un parent rattaché / élèves |
| Complétion des tâches | tâches terminées et non invalidées / (tâches publiées sur la période × élèves de la classe) — 7 jours (école, agent, réseau), 30 jours (partenaire) |
| Notes saisies | notes enregistrées / (évaluations × élèves de la classe) |
| Présence | présents et retards / appels saisis sur la période |
| Appel | « À jour » si la dernière saisie date de 3 jours ou moins, sinon « En retard · N j » |
| Statut d'une école (agent) | faible activation (< 50 %), puis saisie des notes en retard (< 60 %), puis engagement faible (complétion < 45 %) |
| Revenu récurrent (admin) | abonnements actifs hors essais et suspensions ; l'annuel compte 10 mois |

Sans mesure possible (aucune tâche, aucun appel), l'interface affiche « — » et non 0 %. Les pastilles de navigation comptent les vraies
demandes de rattachement, absences non justifiées, signalements à accuser et incidents ouverts.
Le **partenaire** ne reçoit que des agrégats par province : un taux n'est publié que s'il repose sur **au moins 10 élèves**, un nombre de
signalements que s'il est **d'au moins 10** ; les cellules masquées restent vides dans les CSV (`/partner/export.csv`, `?dataset=provinces`).
Province et niveau se renseignent à la création de l'école (administrateur) ou après coup (`PATCH /admin/organizations/:id`) ; une école sans
province n'apparaît pas dans le tableau par région. La vue réseau regroupe les écoles rattachées au même diocèse ou réseau que l'école.

## Sécurité

- **Limitation des tentatives** (stockée en base, donc valable avec plusieurs instances) : 5 mots de passe faux par numéro en
  15 min → blocage 15 min ; 30 échecs par adresse IP ; 10 mauvais codes SMS par numéro ; 5 demandes de SMS par numéro et par heure,
  300 par adresse IP, 1 000 pour toute la plateforme, et uniquement vers les pays couverts (anti « SMS pumping ») ; 5 essais de mot de passe actuel. La réponse est un `429` avec `code: RATE_LIMITED` et `retryAfterSeconds`.
  Derrière un proxy, définir `TRUST_PROXY` (nombre de proxys, ex. `1`) pour que l'adresse IP lue soit celle du client.
- **Sessions** : jeton d'accès de **15 minutes** (`ACCESS_TOKEN_TTL_SECONDS`) + jeton de renouvellement opaque (haché en base, rotation à
  chaque usage, 14 jours, session limitée à 30 jours). Rejouer un jeton déjà remplacé révoque toute la session. Déconnexion
  (`/auth/logout`, `/auth/logout-all`), changement et réinitialisation du mot de passe révoquent les jetons de renouvellement ;
  une session révoquée cesse au plus tard à l'expiration du jeton d'accès. Le web renouvelle en silence (cookie httpOnly), le mobile
  aussi (stockage sécurisé).
- **En-têtes** : `helmet` (nosniff, HSTS, CSP `default-src 'none'`, pas de `X-Powered-By`…).
- **Journal d'audit** (`audit_log`, ajout seul) : chaque lecture et chaque action sur un signalement confidentiel, y compris les
  tentatives refusées (dossier d'une autre école, étape invalide), ainsi que les blocages de connexion et les changements de mot de
  passe. Lecture : `GET /school/audit-log` (direction, son école) et `GET /admin/audit-log` (administrateur).
- **Chiffrement des champs sensibles — évaluation** : non retenu pour l'instant. Les signalements confidentiels sont protégés par le
  cloisonnement par école, les droits et le journal d'audit ; un chiffrement applicatif des colonnes (`cases.text`, `summary`…)
  apporterait surtout une protection contre une fuite de la base ou des sauvegardes, au prix de la gestion des clés (rotation,
  perte) et de l'impossibilité de rechercher dans ces champs. À faire d'abord : chiffrement du disque et des sauvegardes chez
  l'hébergeur (voir #14). Si une exigence réglementaire l'impose ensuite : chiffrement AES-256-GCM par colonne avec clé en variable
  d'environnement (ou KMS) et identifiant de clé stocké avec la valeur, pour permettre la rotation.

## Fichiers (photos de preuve, photos de profil, pièces jointes)

Les fichiers passent tous par `POST /files` (`multipart/form-data` : `kind` + `file`), puis sont **rattachés** à l'objet qui les porte
(validation d'une tâche, photo de profil, annonce, compte-rendu de visite). Un fichier envoyé mais jamais utilisé est supprimé au bout de 24 h.

| Usage (`kind`) | Qui l'envoie | Formats | Taille max. | Qui le lit |
| --- | --- | --- | --- | --- |
| `proof` — photo du cahier ou du devoir | l'élève | JPEG, PNG, WebP | 5 Mo | l'élève, **les enseignants de la classe** ; le parent de l'élève **seulement si l'école l'autorise** (Configuration → Photos, §11.3). Pas la direction. |
| `avatar` — photo de profil | élève, parent, enseignant | JPEG, PNG, WebP | 2 Mo | selon le choix de l'utilisateur : école, enseignants seulement, ou privée |
| `attachment` — pièce jointe d'annonce | la direction | JPEG, PNG, WebP, PDF | 5 Mo | selon l'audience de l'annonce (élèves, parents, enseignants de l'école concernés) |
| `report` — compte-rendu de visite | l'agent | JPEG, PNG, WebP, PDF | 10 Mo | l'agent, l'administrateur, et la direction de l'école si le compte-rendu lui est partagé |
| `message` — image de message | élève, parent, enseignant | JPEG, PNG, WebP | 3 Mo | participants du fil (messagerie) |

- **Contrôles** : le type réel est lu dans les octets (jamais dans l'extension ni l'en-tête annoncé), la taille est limitée par usage, le nom est
  nettoyé, 30 envois par heure et par utilisateur. SVG, HTML, GIF, exécutables… sont refusés. Les métadonnées des JPEG (position GPS, appareil,
  date) sont retirées avant stockage ; seule l'orientation est conservée. Les PNG et WebP ne sont pas nettoyés.
- **Lecture** : `GET /files/:id` (session, droits ci-dessus, sinon `404`) ; `GET /files/:id/url` donne un **lien signé de 5 minutes**
  (présigné S3 si le stockage est S3, sinon signature HMAC de l'API). Les PDF se téléchargent, les images s'affichent. Les consultations d'une
  photo de preuve par un tiers (enseignant, parent) et les refus sont inscrits au journal d'audit. Le web relaie les fichiers avec la session
  (`/fichiers/:id`) : le navigateur n'a ni jeton ni lien direct vers le stockage.
- **Stockage** : disque (`FILES_DIR`, volume Docker `files`) par défaut ; `FILES_DRIVER=s3` + `FILES_S3_*` pour un stockage objet compatible S3.
  Le pilote S3 est testé contre un faux serveur S3 local (requêtes signées, liens présignés), pas encore contre un service réel.
- **Limites connues** : pas d'antivirus ; photo hors ligne non gardée (l'élève valide sans photo ou attend le réseau).

## Messagerie

Trois types de conversations, créées à la demande et jamais lues d'après l'URL : les **droits se déduisent de l'appartenance** de l'utilisateur.

| Conversation | Qui y est | Qui écrit |
| --- | --- | --- |
| Privée (deux personnes) | les deux participants | les deux |
| Privée « Administration » (un parent) | le parent et **toute la direction** de l'école | les deux |
| Classe — élèves | les enseignants de la classe et ses élèves | les deux |
| Classe — parents | les enseignants de la classe, les parents de ses élèves, la direction | enseignants et direction ; **les parents lisent seulement** |
| École (équipe) | les enseignants et la direction de l'école | les deux |

- **Qui peut écrire à qui** (`GET /threads/contacts`, `POST /threads`) : un parent écrit à l'administration et aux enseignants de la classe de ses enfants ;
  un élève à ses enseignants ; un enseignant aux parents et élèves de ses classes et à la direction ; la direction aux parents et enseignants de l'école.
  Un contact hors de cette liste répond `404`. Une seule conversation privée par couple (création idempotente).
- **Non-lus** : un curseur de lecture par participant ; écrire dans un fil marque comme lu ce qui précède. `GET /threads/unread` alimente la pastille de l'onglet.
- **Actualisation** par interrogation (pas de WebSocket) : la liste toutes les 10 s, une conversation ouverte toutes les 4 s avec `?after=<rang>`
  (seuls les nouveaux messages), uniquement écran affiché et application au premier plan. L'envoi est idempotent (`clientId`) et gardé hors ligne.
- **Images** : une image par message (usage `message` du module de fichiers), lisible des seuls participants du fil.
- **Web** : la direction dispose d'une page « Messages » (liste, conversation, réponse, nouvelle conversation) ; mobile : onglet Messages des élèves, parents et enseignants.
- **Limites** : pas de notification poussée (voir #19) ; les messages de l'ancienne messagerie (fils figés par profil, sans participants) ne sont pas repris par la migration `0007`.

## Base de données

PostgreSQL via [Drizzle ORM](https://orm.drizzle.team) : schéma dans `apps/api/src/db/schema.ts`,
migrations SQL versionnées dans `apps/api/drizzle/`.

```bash
npm run db:generate -w @sge/api   # après une modification du schéma : crée la migration (à commiter)
npm run db:migrate  -w @sge/api   # applique les migrations (l'API le fait aussi au démarrage)
npm run db:seed     -w @sge/api   # REMET À ZÉRO puis charge le jeu de démonstration
```

- Au démarrage, l'API applique les migrations (`RUN_MIGRATIONS=false` pour les jouer à part).
- Le jeu de démonstration (Lycée Léon Mba) n'est chargé que dans une **base vide** et jamais par défaut en production
  (`SEED_DEMO=true` pour le forcer, par exemple pour une préproduction).
- Garanties assurées par la base : codes parents uniques, un message hors ligne n'est enregistré qu'une fois
  (index unique sur `client_id`), une tâche n'est validée qu'une fois, les transitions d'un signalement
  confidentiel sont atomiques, les corrections de notes sont historisées.

## Comptes et mise en service d'une école

Un **numéro de téléphone = un compte** sur toute la plateforme. Les comptes créés par quelqu'un d'autre n'ont pas de
mot de passe : leur titulaire les active avec le **code SMS** (« Code SMS » + son numéro), puis peut choisir un mot de passe.

| Compte | Créé par | Comment |
| --- | --- | --- |
| Administrateur de la plateforme | l'exploitant | `ADMIN_PASSWORD=… npm run admin:create -w @sge/api -- --name "Équipe" --phone "07 00 00 00"` (ou, au démarrage, `BOOTSTRAP_ADMIN_PHONE` + `BOOTSTRAP_ADMIN_PASSWORD`, sans effet si un administrateur existe déjà) |
| Direction d'une école | l'administrateur | lors de la création de l'école (champs « Direction »), SMS d'invitation |
| Agent, partenaire | l'administrateur | « Utilisateurs institutionnels » ; l'agent n'accède qu'aux écoles de son périmètre |
| Enseignant | la direction | « Inviter un enseignant » (formule Standard et plus), renvoi possible |
| Élève | la direction | création manuelle ou import CSV : fiche avec matricule et personnes à joindre ; un compte seulement si l'élève a son propre téléphone (ajouté plus tard, il ouvre le compte ; retiré, il le ferme et libère le numéro) ; code parent à 8 chiffres, valable 180 jours |
| Parent | lui-même | inscription, puis rattachement à ses enfants avec le code parent |

Une école neuve se met donc en service **sans base de démonstration** : `SEED_DEMO=false`, création de l'administrateur,
création de l'école et de sa direction, puis classes, enseignants et élèves. Le parcours complet est testé dans
`apps/api/test/accounts.e2e-spec.ts`.

## Licences et installation chez un client

Deux éditions, une seule base de code. La **plateforme hébergée** n'a pas de licence. L'**édition locale** est la même image d'API avec la
clé publique de l'éditeur écrite à la construction (`LICENSE_PUBLIC_KEY`) : sa présence rend la licence obligatoire.

- Licence : texte signé Ed25519 (`apps/api/src/licensing/license-code.ts`), lié à l'identifiant de l'installation. Règles (états, délai de
  grâce, modules, message du bandeau) dans `packages/shared/src/licensing.ts`. Émission et registre : `/admin/licences` (hébergé, avec
  `LICENSE_PRIVATE_KEY`) ; mise en place : `/admin/installation` (local).
- `LicenseGuard` refuse toute écriture sans licence valable ou dans un module non compris ; la lecture reste toujours ouverte. Une route
  utilisable sans licence porte `@WithoutLicense()`. Une route du personnel, de la paie ou du recrutement est rattachée à son module par son
  droit (`@Allow`), sinon par `@LicensedModule(…)`.
- Places : `LicenseSeatsService`, vérifié à chaque création de compte (hors élèves et parents).
- `SMS_DELIVERY=manual` (API et web) : aucun SMS ; la direction ou l'administrateur crée les codes dans « Codes d'activation ».
- Serveur : [`deploy/local`](deploy/local/GUIDE.md) (installation, sauvegardes chiffrées, restauration, mise à jour) ;
  côté éditeur : [`deploy/README.md`](deploy/README.md).

## CI/CD (GitHub Actions)

| Workflow | Déclencheur | Rôle |
| --- | --- | --- |
| `ci.yml` | push `main`, pull request | typecheck, lint, tests, builds API/web, bundle Android, icônes à jour, construction et démarrage des images Docker |
| `release.yml` | push `main`, tag `vX.Y.Z` | publie `ghcr.io/<owner>/<repo>-api` et `-web` (GitHub Container Registry, sans secret) |
| `local.yml` | manuel | archive de l'édition locale à remettre à un client. Variable : `LICENSE_PUBLIC_KEY` |
| `mobile.yml` | push `main` (mobile), tag `mobile-vX.Y.Z`, manuel | EAS Update (canal `preview`) et EAS Build. Secret : `EXPO_TOKEN` |

Dependabot met à jour npm (hebdo) et les actions (mensuel).
Production : `JWT_SECRET` (API) et `SESSION_SECRET` (web) sont **obligatoires** ; la connexion de démonstration est coupée.

## Limites connues (à traiter avant une mise en production)

- **Défense en profondeur** : le cloisonnement est appliqué par l'application et par des contraintes ; PostgreSQL
  *Row Level Security* (politiques sur `school_id`) pourrait s'y ajouter pour qu'un oubli de filtre soit sans effet.
- **SMS** : l'opérateur se choisit avec `SMS_PROVIDER` (`brevo`, `d7`, `budgetsms`) et ses clés (`.env.example`). Sans lui, la production
  démarre mais refuse les demandes de code (503). « Envoyé » signifie accepté par l'opérateur : les accusés de réception ne sont pas encore suivis.
- **À vérifier sur de vrais téléphones** : le scanner de QR code du parent (caméra) et les notifications poussées (Expo Push) sont
  programmés mais n'ont été essayés que dans un navigateur et par des tests automatiques.
- **Dépendances** : `npm audit` signale encore `css-select`/`domutils`, tirés par `react-native-svg` pour lire du SVG avec feuille de
  style (`react-native-svg/css`), une fonction que l'application n'utilise pas ; à revoir à la prochaine version de `react-native-svg`.

