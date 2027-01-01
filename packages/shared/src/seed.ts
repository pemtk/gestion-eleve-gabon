import type {
  BarRow,
  ConfidentialCase,
  DashboardData,
  GradeNote,
  NavItem,
  Organization,
  Reward,
  SchoolClass,
  Student,
  SubjectGrades,
  Task,
  Teacher,
  TechIncident,
  ThreadSummary,
  Message,
  NotificationItem,
  SessionUser,
  AttendanceStatus,
} from './types.js';
import type { Role, WebSpace } from './roles.js';

/* ----------------------------------------------------------------------------
   Données de démonstration issues du design « plateforme multiprofile ».
   Elles alimentent l'API en mémoire (apps/api) et servent de repli hors ligne.
---------------------------------------------------------------------------- */

export const SCHOOL_NAME = 'Lycée Léon Mba';
/** Établissements de démonstration (identifiants d'organisation). Chaque donnée scolaire appartient à l'un d'eux. */
export const DEMO_SCHOOL_ID = 'o2';
export const SECOND_SCHOOL_ID = 'o6';
export const SECOND_SCHOOL_NAME = 'Collège Émile Gentil';
/** École Saint-Michel : celle de Junior, le second enfant du parent de démonstration. */
export const THIRD_SCHOOL_ID = 'o7';
export const JUNIOR = {
  klass: {
    id: 'sm-cm2',
    name: 'CM2',
    level: 'Primaire' as const,
    capacity: 35,
    students: 30,
    completion: 70,
  },
  student: {
    id: 'sm-junior',
    firstName: 'Junior',
    lastName: 'Ondo',
    classId: 'sm-cm2',
    code: '34026726',
  },
};
export const DEMO_PASSWORD = 'motdepasse1';

export const DEMO_USERS: Record<Role, SessionUser> = {
  eleve: {
    id: 'u-eleve',
    name: 'Aïcha Ondo',
    initials: 'AO',
    phone: '+24107123456',
    role: 'eleve',
    title: 'Élève · 3ème B',
    organization: SCHOOL_NAME,
  },
  parent: {
    id: 'u-parent',
    name: 'Christelle Ondo',
    initials: 'CO',
    phone: '+24106442187',
    role: 'parent',
    title: 'Parent · 2 enfants',
  },
  enseignant: {
    id: 'u-prof',
    name: 'Serge Ndong',
    initials: 'SN',
    phone: '+24107801245',
    role: 'enseignant',
    title: 'Enseignant · Mathématiques',
    organization: SCHOOL_NAME,
  },
  personnel: {
    id: 'u-personnel',
    name: 'Alain Boukandou',
    initials: 'AB',
    phone: '+24107000005',
    role: 'personnel',
    title: 'Surveillant général',
    organization: SCHOOL_NAME,
  },
  etablissement: {
    id: 'u-ecole',
    name: 'Pauline Essono',
    initials: 'PE',
    phone: '+24107000001',
    role: 'etablissement',
    title: `Direction · ${SCHOOL_NAME}`,
    organization: SCHOOL_NAME,
  },
  agent: {
    id: 'u-agent',
    name: 'Jean-Paul Mouélé',
    initials: 'JM',
    phone: '+24107000002',
    role: 'agent',
    title: 'Agent · Estuaire',
  },
  partenaire: {
    id: 'u-part',
    name: 'Ministère — Direction régionale',
    initials: 'MR',
    phone: '+24107000003',
    role: 'partenaire',
    title: 'Partenaire · lecture seule',
  },
  admin: {
    id: 'u-admin',
    name: 'Équipe plateforme',
    initials: 'AD',
    phone: '+24107000004',
    role: 'admin',
    title: 'Administrateur',
  },
};

/* ---- Élèves, classes, enseignants (espace établissement) ---- */
const S = (
  id: string,
  first: string,
  last: string,
  classId: string,
  phone: string | null,
  code: string,
  parents: [string, string][],
): Student => ({
  id,
  firstName: first,
  lastName: last,
  classId,
  phone,
  code,
  parents: parents.map(([name, relation]) => ({ name, relation })),
  activated: phone !== null,
});
export const STUDENTS: Student[] = [
  S('s1', 'Aïcha', 'Ondo', '3b', '07123456', '48291726', [
    ['Christelle Ondo', 'mère'],
    ['Paul Ondo', 'père'],
  ]),
  S('s2', 'Brice', 'Nzé', '4a', '07123000', '30566226', [['Martine Nzé', 'mère']]),
  S('s3', 'Cyrielle', 'Mba', '3b', '07324570', '77104826', [
    ['Jean Mba', 'père'],
    ['Odile Mba', 'mère'],
  ]),
  S('s4', 'Daniel', 'Obiang', '3b', '07883102', '21953026', []),
  S('s5', 'Emmanuella', 'Moussavou', '1c', '07324567', '66410226', [['Rose Moussavou', 'tutrice']]),
  S('s6', 'Fabrice', 'Mintsa', '6c', '07110954', '53847126', []),
  S('s7', 'Grâce', 'Nguema', '4a', '06214490', '19082626', [['Alain Nguema', 'père']]),
  S('s8', 'Hervé', 'Mabika', '5b', null, '84733526', []),
  // Autres élèves de la 3ème B (la classe de démonstration compte ainsi huit élèves en base).
  S('s9', 'Lionel', 'Bekale', '3b', '07334455', '41012826', []),
  S('s10', 'Mariam', 'Ondimba', '3b', '06223344', '52023926', []),
  S('s11', 'Nathan', 'Ekomi', '3b', '07112299', '63034026', []),
  S('s12', 'Océane', 'Ndzengue', '3b', '06998811', '74045126', []),
  S('s13', 'Patrick', 'Obame', '3b', '07445500', '85056226', []),
];

export const CLASSES: SchoolClass[] = [
  { id: 'ta', name: 'Terminale A', level: 'Lycée', capacity: 40, students: 36, completion: 82 },
  { id: '1c', name: 'Première C', level: 'Lycée', capacity: 40, students: 38, completion: 79 },
  { id: '3b', name: '3ème B', level: 'Collège', capacity: 40, students: 38, completion: 74 },
  { id: '4a', name: '4ème A', level: 'Collège', capacity: 45, students: 42, completion: 61 },
  {
    id: '5b',
    name: '5ème B',
    level: 'Collège',
    capacity: 45,
    students: 44,
    completion: 38,
    alert: 'Engagement faible',
  },
  {
    id: '6c',
    name: '6ème C',
    level: 'Collège',
    capacity: 45,
    students: 45,
    completion: 41,
    alert: 'Engagement faible',
  },
];

export const TEACHERS: Teacher[] = [
  {
    id: 't1',
    name: 'Serge Ndong',
    phone: '+24107801245',
    assignments: 'Maths · 3ème B, 4ème A, 6ème C',
    status: 'Activé',
  },
  {
    id: 't2',
    name: 'Marie Ayo',
    phone: '+24106157730',
    assignments: 'Français · 4ème A',
    status: 'Activé',
  },
  {
    id: 't3',
    name: 'Rachel Nziengui',
    phone: '+24107410266',
    assignments: 'Anglais · 3ème B',
    status: 'Invitation envoyée',
  },
  {
    id: 't4',
    name: 'Luc Ella',
    phone: '+24107903318',
    assignments: 'Physique · Seconde A',
    status: 'Activé',
  },
  {
    id: 't5',
    name: 'Joël Ekomi',
    phone: '+24106528711',
    assignments: '',
    status: 'Invitation expirée',
  },
];

export interface LinkRequest {
  id: string;
  parent: string;
  relation: string;
  child: string;
  meta: string;
}
export const LINK_REQUESTS: LinkRequest[] = [
  {
    id: 'r1',
    parent: 'Pierre Nzé',
    relation: 'père',
    child: 'Brice Nzé',
    meta: 'Numéro différent de celui enregistré par l’école · demandé il y a 3 h',
  },
  {
    id: 'r2',
    parent: 'Albert Obiang',
    relation: 'père',
    child: 'Daniel Obiang',
    meta: 'QR code scanné · numéro inconnu de l’école · hier',
  },
  {
    id: 'r3',
    parent: 'Félicité Mintsa',
    relation: 'tutrice',
    child: 'Fabrice Mintsa',
    meta: 'Code expiré · 8 nov.',
  },
];

export const SCHOOL_YEAR = {
  label: '2026–2027',
  start: '2026-09-07',
  end: '2027-06-30',
  active: true,
  terms: [
    { name: '1er trimestre', start: '2026-09-07', end: '2026-12-18', coefficient: 1 },
    { name: '2ème trimestre', start: '2027-01-05', end: '2027-03-26', coefficient: 1 },
    { name: '3ème trimestre', start: '2027-04-12', end: '2027-06-30', coefficient: 1 },
  ],
};

/** Affectations des enseignants (enseignant, classe, matière). Serge Ndong (t1) est le compte enseignant de démonstration. */
export const ASSIGNMENTS = [
  {
    id: 'a1',
    teacherId: 't1',
    classId: '3b',
    subject: 'Mathématiques',
    year: '2026–2027',
    principal: true,
  },
  {
    id: 'a2',
    teacherId: 't1',
    classId: '4a',
    subject: 'Mathématiques',
    year: '2026–2027',
    principal: false,
  },
  {
    id: 'a5',
    teacherId: 't1',
    classId: '6c',
    subject: 'Mathématiques',
    year: '2026–2027',
    principal: false,
  },
  {
    id: 'a3',
    teacherId: 't2',
    classId: '4a',
    subject: 'Français',
    year: '2026–2027',
    principal: true,
  },
  {
    id: 'a4',
    teacherId: 't3',
    classId: '3b',
    subject: 'Anglais',
    year: '2026–2027',
    principal: false,
  },
];

/* ---- Vie scolaire : absences et signalements ---- */
/** Appels de démonstration (ISO) : élèves absents ou en retard les 9 et 10 novembre. */
export const ATTENDANCE_SEED: {
  classId: string;
  studentId: string;
  date: string;
  status: AttendanceStatus;
  justification: string | null;
}[] = [
  {
    classId: 'sm-cm2',
    studentId: 'sm-junior',
    date: '2026-11-10',
    status: 'A',
    justification: null,
  },
  { classId: '3b', studentId: 's4', date: '2026-11-10', status: 'R', justification: 'Transport' },
  { classId: '4a', studentId: 's2', date: '2026-11-09', status: 'A', justification: 'Maladie' },
  { classId: '5b', studentId: 's8', date: '2026-11-09', status: 'A', justification: null },
];

export const CONFIDENTIAL_CASES: ConfidentialCase[] = [
  {
    id: 'SC-0142',
    reporter: 'Enseignant · S. Ndong',
    className: '3ème B',
    type: 'Harcèlement',
    received: 'aujourd’hui, 09:12',
    student: 'Brice Nzé',
    text: 'Brice semble isolé à la récréation ; plusieurs élèves se moquent de lui depuis une semaine et il ne veut plus venir en cours de sport.',
  },
  {
    id: 'SC-0139',
    reporter: 'Parent',
    className: '5ème B',
    type: 'Mal-être',
    received: 'hier, 14:20',
    student: 'Hervé Mabika',
    text: 'Mon fils dort mal et refuse de parler de l’école depuis la rentrée des vacances.',
  },
  {
    id: 'SC-0131',
    reporter: 'Enseignant · L. Ella',
    className: 'Seconde A',
    type: 'Difficulté personnelle',
    received: '28 oct., 11:05',
    student: 'Élève de Seconde A',
    text: 'L’élève a confié des difficultés familiales importantes qui l’empêchent de travailler le soir.',
  },
];

/* ---- Élève : tâches, résultats, trophées ---- */
export const TASKS: Task[] = [
  {
    id: 'k1',
    title: 'Fractions : exercices 4 à 9, p. 52',
    subject: 'Mathématiques',
    type: 'Exercice',
    due: 'Aujourd’hui, 18 h',
    status: 'todo',
    estimate: '30 min',
  },
  {
    id: 'k2',
    title: 'Lecture du chapitre 3 et résumé',
    subject: 'Français',
    type: 'Cours',
    due: 'Aujourd’hui, 20 h',
    status: 'doing',
    estimate: '20 min',
  },
  {
    id: 'k3',
    title: 'Les neuf provinces du Gabon',
    subject: 'Histoire-Géo',
    type: 'Cours',
    due: 'Aujourd’hui',
    status: 'done',
    estimate: '15 min',
  },
  {
    id: 'k4',
    title: 'Photosynthèse : fiche de synthèse',
    subject: 'SVT',
    type: 'Devoir',
    due: 'Jeudi 12 nov.',
    status: 'todo',
    estimate: '45 min',
  },
  {
    id: 'k5',
    title: 'Present perfect : exercices 1 à 3',
    subject: 'Anglais',
    type: 'Exercice',
    due: 'Vendredi 13 nov.',
    status: 'todo',
    estimate: '25 min',
  },
  {
    id: 'k6',
    title: 'Le théorème de Thalès',
    subject: 'Mathématiques',
    type: 'Cours',
    due: 'Lundi 9 nov.',
    status: 'done',
    estimate: '20 min',
  },
];

const N = (label: string, value: number, meta: string, comment: string): GradeNote => ({
  label,
  value,
  meta,
  comment,
});
export const SUBJECT_GRADES: SubjectGrades[] = [
  {
    subject: 'Mathématiques',
    average: 15.2,
    coefficient: 4,
    notes: [
      N('Interrogation n°1', 14, '10 oct. · coef. 1', 'Bon raisonnement, attention aux signes.'),
      N('Devoir surveillé', 15.5, '24 oct. · coef. 2', 'Très bon travail, continue.'),
    ],
  },
  {
    subject: 'Français',
    average: 12.5,
    coefficient: 4,
    notes: [
      N('Dissertation', 12.5, '18 oct. · coef. 2', 'Plan clair, développe davantage tes exemples.'),
    ],
  },
  {
    subject: 'Anglais',
    average: 12,
    coefficient: 2,
    notes: [N('Interrogation n°1', 12, '21 oct. · coef. 1', 'Revois les verbes irréguliers.')],
  },
  {
    subject: 'SVT',
    average: 14.5,
    coefficient: 2,
    notes: [N('TP photosynthèse', 14.5, '15 oct. · coef. 1', 'Schéma soigné.')],
  },
  {
    subject: 'Histoire-Géo',
    average: 13,
    coefficient: 3,
    notes: [N('Carte du Gabon', 13, '8 oct. · coef. 1', 'Légende incomplète.')],
  },
  {
    subject: 'Physique-Chimie',
    average: 11.5,
    coefficient: 3,
    notes: [
      N(
        'Interrogation n°1',
        11.5,
        '22 oct. · coef. 1',
        'Bien pour les unités, revois les conversions.',
      ),
    ],
  },
];
export const OVERALL_AVERAGE = 13.8;

/* ---- Parent ---- */
export const WEEK_MINUTES = [
  { day: 'L', minutes: 55 },
  { day: 'M', minutes: 70 },
  { day: 'M', minutes: 40 },
  { day: 'J', minutes: 65 },
  { day: 'V', minutes: 30 },
  { day: 'S', minutes: 80 },
  { day: 'D', minutes: 0 },
];
export const REWARDS: Reward[] = [
  { id: 'rw1', label: 'Sortie au parc', threshold: 1500 },
  { id: 'rw2', label: 'Un nouveau livre', threshold: 1000 },
  { id: 'rw3', label: 'Soirée cinéma en famille', threshold: 2500 },
];
export const ALERT_PREFS = [
  { id: 'a1', label: 'Une tâche non faite 24 h avant l’échéance', on: true },
  { id: 'a2', label: 'Aucune activité pendant 3 jours', on: true },
  { id: 'a3', label: 'Une absence ou un retard', on: true },
  { id: 'a4', label: 'Une nouvelle note publiée', on: false },
];

/* ---- Enseignant ---- */
/** Suivi d'une tâche : [statut, temps, auto-évaluation, preuve]. */
export const FOLLOW_UP: [string, string, 'ok' | 'doubt' | '', boolean][] = [
  ['done', '24 min', 'ok', true],
  ['done', '3 min', 'ok', false],
  ['done', '31 min', 'doubt', true],
  ['none', '—', '', false],
  ['doing', '12 min', '', false],
  ['done', '27 min', 'doubt', false],
  ['none', '—', '', false],
  ['done', '19 min', 'ok', true],
];
export const ANNOUNCE_TEMPLATES: Record<string, string> = {
  Évaluation:
    'Bonjour, une évaluation de [matière] aura lieu le [date] sur [chapitre]. Pensez à réviser.',
  Réunion: 'Bonjour, une réunion parents-professeurs aura lieu le [date] à [heure].',
  Sortie: 'Bonjour, une sortie à [lieu] est prévue le [date]. Merci de signer l’autorisation.',
  Fermeture: 'Bonjour, l’établissement sera fermé le [date]. Les cours reprendront le [date].',
};

/* ---- Messagerie et notifications (mobile) ---- */
export const CONVERSATION: Message[] = [
  {
    id: 'm1',
    mine: false,
    text: 'Bonjour, Aïcha a très bien travaillé sur les fractions cette semaine.',
    time: '09:12',
  },
  {
    id: 'm2',
    mine: true,
    text: 'Merci ! Elle avait des doutes sur l’exercice 7. Pouvez-vous l’aider demain ?',
    time: '09:40',
  },
  { id: 'm3', mine: true, text: null, image: true, time: '09:41' },
  {
    id: 'm4',
    mine: false,
    text: 'Bien sûr, nous le reprendrons demain en début de cours.',
    time: '09:52',
  },
];
export const NOTIFICATIONS: Record<
  'eleve' | 'parent' | 'enseignant',
  Omit<NotificationItem, 'read'>[]
> = {
  eleve: [
    {
      id: 'n1',
      icon: 'award',
      text: 'Nouvelle note en Mathématiques : 15,5/20.',
      when: 'Il y a 20 min',
      target: '/resultats',
    },
    {
      id: 'n2',
      icon: 'clipboard-list',
      text: 'Nouvelle tâche : Photosynthèse, fiche de synthèse (SVT).',
      when: 'Il y a 2 h',
      target: '/taches',
    },
    {
      id: 'n3',
      icon: 'megaphone',
      text: 'M. Ndong : évaluation demain sur le chapitre 3.',
      when: 'Il y a 2 h',
      target: '/messages',
    },
    {
      id: 'n4',
      icon: 'flame',
      text: 'Série de 5 jours, bravo !',
      when: 'Hier',
      target: '/trophees',
    },
    {
      id: 'n5',
      icon: 'clock',
      text: '« Fractions » est à rendre aujourd’hui à 18 h.',
      when: 'Hier',
      target: '/taches/k1',
    },
  ],
  parent: [
    {
      id: 'n1',
      icon: 'user-x',
      text: 'Junior a été signalé absent ce matin.',
      when: '10:05',
      target: '/alertes',
    },
    {
      id: 'n2',
      icon: 'award',
      text: 'Nouvelle note pour Aïcha : 15,5/20.',
      when: 'Hier',
      target: '/activite',
    },
    {
      id: 'n3',
      icon: 'message-circle',
      text: 'M. Ndong vous a répondu.',
      when: 'Hier',
      target: '/messages',
    },
  ],
  enseignant: [
    {
      id: 'n1',
      icon: 'message-circle',
      text: 'Mme Ondo vous a écrit.',
      when: '09:40',
      target: '/messages',
    },
    {
      id: 'n2',
      icon: 'circle-help',
      text: '5 élèves ont des doutes sur « Fractions ».',
      when: '09:12',
      target: '/suivi',
    },
    {
      id: 'n3',
      icon: 'shield',
      text: 'Direction : notes du 1er trimestre à saisir avant vendredi.',
      when: 'Hier',
      target: '/notes',
    },
  ],
};
export const FAQ = [
  {
    icon: 'key-round',
    q: 'Je ne reçois pas le code SMS',
    a: [
      'Vérifiez que le numéro commence par l’indicatif de votre pays (+241, +236, +237…).',
      'Attendez 60 secondes puis demandez un nouveau code.',
      'Vérifiez que vous avez du réseau mobile.',
      'Contactez le support si le problème persiste.',
    ],
  },
  {
    icon: 'wifi-off',
    q: 'L’application fonctionne-t-elle hors ligne ?',
    a: [
      'Oui : tâches, complétions et notes peuvent être créées sans connexion.',
      'Tout est synchronisé dès que le réseau revient.',
      'Une icône indique les actions en attente.',
    ],
  },
  {
    icon: 'file-question',
    q: 'Je ne vois pas les notes de mon enfant',
    a: [
      'Vérifiez que vous êtes bien rattaché à l’enfant.',
      'Les notes ne sont visibles qu’après publication.',
      'Sinon, contactez l’administration de l’école.',
    ],
  },
  {
    icon: 'bell-off',
    q: 'Je ne reçois pas les notifications',
    a: [
      'Mon compte › Notifications : vérifiez que les alertes sont activées.',
      'Vérifiez les réglages de notifications du téléphone.',
      'Sans smartphone, demandez à l’école d’activer le relais SMS.',
    ],
  },
];
export const TIPS = [
  'Utilisez un mot de passe fort et ne le partagez pas.',
  'N’envoyez pas de photos contenant des données sensibles d’autrui.',
  'Signalez tout contenu inapproprié ou problématique.',
  'Gardez l’application à jour.',
];

/* ---- Espaces web : navigation par profil ---- */
export const WEB_NAV: Record<WebSpace, NavItem[]> = {
  enseignant: [
    { icon: 'layout-dashboard', label: 'Accueil', to: '/enseignant' },
    { icon: 'school', label: 'Mes classes', to: '/enseignant/classes' },
    { icon: 'calendar-days', label: 'Emploi du temps', to: '/enseignant/emploi-du-temps' },
    { icon: 'list-checks', label: 'Tâches', to: '/enseignant/taches' },
    { icon: 'award', label: 'Notes', to: '/enseignant/notes' },
    { icon: 'calendar-check', label: 'Appel', to: '/enseignant/appel' },
    { icon: 'megaphone', label: 'Annonces', to: '/enseignant/annonces' },
    { icon: 'folder-open', label: 'Mon dossier', to: '/enseignant/dossier' },
    { icon: 'bell', label: 'Notifications', to: '/enseignant/notifications' },
  ],
  personnel: [
    { icon: 'folder-open', label: 'Mon dossier', to: '/personnel' },
    { icon: 'bell', label: 'Notifications', to: '/personnel/notifications' },
  ],
  ecole: [
    { icon: 'layout-dashboard', label: 'Tableau de bord', to: '/ecole' },
    { icon: 'users', label: 'Utilisateurs', to: '/ecole/utilisateurs' },
    { icon: 'briefcase', label: 'Personnel', to: '/ecole/personnel' },
    { icon: 'user-search', label: 'Recrutement', to: '/ecole/recrutement' },
    { icon: 'clipboard-check', label: 'Présences du personnel', to: '/ecole/presences' },
    { icon: 'calendar-off', label: 'Congés', to: '/ecole/conges' },
    { icon: 'clock', label: 'Heures de cours', to: '/ecole/heures' },
    { icon: 'wallet', label: 'Paie', to: '/ecole/paie' },
    { icon: 'hand-coins', label: 'Avances et prêts', to: '/ecole/avances' },
    { icon: 'file-text', label: 'Rapports du personnel', to: '/ecole/rapports' },
    { icon: 'school', label: 'Classes', to: '/ecole/configuration?tab=classes' },
    { icon: 'calendar-days', label: 'Emplois du temps', to: '/ecole/emplois-du-temps' },
    { icon: 'calendar-check', label: 'Absences', to: '/ecole/absences' },
    { icon: 'award', label: 'Résultats', to: '/ecole/resultats' },
    { icon: 'megaphone', label: 'Annonces', to: '/ecole/annonces' },
    { icon: 'message-circle', label: 'Messages', to: '/ecole/messages' },
    { icon: 'shield', label: 'Vie scolaire', to: '/ecole/vie-scolaire' },
    { icon: 'settings', label: 'Configuration', to: '/ecole/configuration' },
    { icon: 'key-round', label: 'Accès', to: '/ecole/acces' },
    { icon: 'ticket-check', label: 'Codes d’activation', to: '/ecole/codes' },
    { icon: 'palette', label: 'Identité de l’école', to: '/ecole/identite' },
    { icon: 'network', label: 'Vue réseau', to: '/ecole/reseau' },
    { icon: 'credit-card', label: 'Mon abonnement', to: '/ecole/abonnement' },
    { icon: 'folder-open', label: 'Mon dossier', to: '/ecole/mon-dossier' },
    { icon: 'bell', label: 'Notifications', to: '/ecole/notifications' },
  ],
  agent: [
    { icon: 'building-2', label: 'Mes écoles', to: '/agent' },
    { icon: 'file-text', label: 'Comptes-rendus', to: '/agent/comptes-rendus' },
    { icon: 'school', label: 'Fiche école', to: '/agent/ecole' },
    { icon: 'bell', label: 'Alertes', to: '/agent/alertes' },
  ],
  partenaire: [
    { icon: 'chart-no-axes-column', label: 'Indicateurs', to: '/partenaire' },
    { icon: 'map-pin', label: 'Par région', to: '/partenaire/regions' },
    { icon: 'shield', label: 'Signalements', to: '/partenaire/signalements' },
    { icon: 'download', label: 'Exports', to: '/partenaire/exports' },
  ],
  admin: [
    { icon: 'layout-dashboard', label: 'Vue globale', to: '/admin' },
    { icon: 'building-2', label: 'Organisations', to: '/admin/organisations' },
    { icon: 'credit-card', label: 'Abonnements', to: '/admin/abonnements' },
    { icon: 'badge-check', label: 'Licences', to: '/admin/licences' },
    { icon: 'server', label: 'Installation', to: '/admin/installation' },
    { icon: 'user-cog', label: 'Agents & partenaires', to: '/admin/utilisateurs' },
    { icon: 'ticket-check', label: 'Codes d’activation', to: '/admin/codes' },
    { icon: 'activity', label: 'Incidents', to: '/admin/incidents' },
  ],
};

/* ---- Tableaux de bord par espace ---- */
const bar = (label: string, pct: number, display?: string): BarRow => ({ label, pct, display });

/** Tableaux de bord statiques des espaces institutionnels (l'enseignant a le sien, calculé par `/me/teacher/home`). */
export const DASHBOARDS: Record<Exclude<WebSpace, 'enseignant' | 'personnel'>, DashboardData> = {
  ecole: {
    head: {
      kicker: 'Lycée Léon Mba · Libreville · année 2026–2027',
      title: 'Tableau de bord',
      action: 'Importer des élèves',
      actionIcon: 'upload',
      toast: '',
    },
    kpis: [
      {
        label: 'Élèves actifs',
        value: '812',
        unit: ' / 940',
        sub: '86 % des comptes activés',
        icon: 'backpack',
      },
      {
        label: 'Parents actifs',
        value: '63',
        unit: '%',
        sub: '+8 pts depuis septembre',
        icon: 'users',
      },
      {
        label: 'Enseignants',
        value: '41',
        unit: ' / 44',
        sub: '3 invitations en attente',
        icon: 'graduation-cap',
      },
      {
        label: 'Complétion des tâches',
        value: '74',
        unit: '%',
        sub: 'sur les 7 derniers jours',
        icon: 'list-checks',
      },
    ],
    chart: {
      title: 'Complétion des tâches par classe',
      sub: '7 derniers jours',
      legendA: 'Normal',
      legendB: 'Engagement faible (< 45 %)',
      rows: [
        bar('Terminale A', 82),
        bar('Première C', 79),
        bar('3ème B', 74),
        bar('4ème A', 61),
        bar('5ème B', 38),
        bar('6ème C', 41),
      ],
    },
    side: {
      title: 'À traiter',
      items: [
        {
          icon: 'circle-alert',
          title: '5ème B — engagement faible',
          text: '38 % de complétion, 11 élèves inactifs depuis 3 jours.',
          cta: 'Voir la classe',
          highlight: true,
        },
        {
          icon: 'clock',
          title: 'Notes de Physique en retard',
          text: '3ème A · 1er trimestre · J+6 après l’échéance.',
          cta: 'Relancer',
        },
        {
          icon: 'shield',
          title: '1 signalement confidentiel',
          text: 'Accusé de réception attendu sous 4 h.',
          cta: 'Ouvrir',
        },
      ],
    },
    table: {
      title: 'Activation des comptes',
      note: 'mise à jour il y a 5 min',
      columns: '1.4fr 1fr 1fr 1fr 1fr',
      head: ['Classe', 'Élèves', 'Parents', 'Notes saisies', 'Appel'],
      rows: [
        ['Terminale A', '36 / 36', '29 / 36', '100 %', 'À jour'],
        ['3ème B', '38 / 38', '31 / 38', '92 %', 'À jour'],
        ['4ème A', '40 / 42', '22 / 42', '85 %', 'À jour'],
        ['5ème B', '33 / 44', '14 / 44', '60 %', 'En retard · 2 j'],
        ['6ème C', '41 / 45', '18 / 45', '71 %', 'À jour'],
      ],
    },
  },
  agent: {
    head: {
      kicker: 'Province de l’Estuaire · 8 établissements',
      title: 'Mes écoles',
      action: 'Nouveau compte-rendu',
      actionIcon: 'file-pen-line',
      toast: '',
      period: '7 derniers jours',
    },
    kpis: [
      {
        label: 'Utilisateurs actifs',
        value: '4 812',
        unit: '',
        sub: 'élèves, parents et enseignants',
        icon: 'users',
      },
      {
        label: 'Complétion moyenne',
        value: '68',
        unit: '%',
        sub: '−3 pts sur la semaine',
        icon: 'list-checks',
      },
      { label: 'Absences signalées', value: '127', unit: '', sub: 'cette semaine', icon: 'user-x' },
      {
        label: 'Écoles en alerte',
        value: '2',
        unit: ' / 8',
        sub: 'saisie ou activation faibles',
        icon: 'circle-alert',
      },
    ],
    chart: {
      title: 'Complétion des tâches cette semaine',
      sub: 'par établissement',
      legendA: 'Normal',
      legendB: 'À surveiller',
      rows: [
        bar('Lycée Léon Mba', 74),
        bar('Collège Émile Gentil', 71),
        bar('École Saint-Michel', 69),
        bar('Lycée d’Owendo', 66),
        bar('Collège de Nzeng-Ayong', 42),
        bar('École Akébé-Plaine', 37),
      ],
    },
    side: {
      title: 'Derniers comptes-rendus',
      items: [
        {
          icon: 'file-text',
          title: 'Collège Émile Gentil · 6 nov.',
          text: 'Formation des enseignants à la saisie des notes : 14 présents.',
          cta: 'Lire',
        },
        {
          icon: 'file-text',
          title: 'École Akébé-Plaine · 3 nov.',
          text: 'Réseau instable ; prévoir relais SMS pour les parents.',
          cta: 'Lire',
          highlight: true,
        },
        {
          icon: 'file-text',
          title: 'Lycée d’Owendo · 28 oct.',
          text: 'Bonne dynamique, référent vie scolaire désigné.',
          cta: 'Lire',
        },
      ],
    },
    table: {
      title: 'Engagement par école',
      note: 'semaine du 9 au 15 nov.',
      columns: '1.8fr 1fr 1fr 1fr 1.2fr',
      head: ['Établissement', 'Actifs', 'Complétion', 'Absences', 'Statut'],
      rows: [
        ['Lycée Léon Mba', '1 204', '74 %', '31', 'Actif'],
        ['Collège Émile Gentil', '846', '71 %', '18', 'Actif'],
        ['École Saint-Michel', '512', '69 %', '9', 'Actif'],
        ['Collège de Nzeng-Ayong', '688', '42 %', '27', 'Faible activation'],
        ['École Akébé-Plaine', '301', '37 %', '22', 'En retard de saisie'],
      ],
    },
  },
  partenaire: {
    head: {
      kicker: 'Données agrégées et anonymisées',
      title: 'Indicateurs nationaux',
      action: 'Exporter',
      actionIcon: 'download',
      toast: 'Export CSV prêt · les cellules de moins de 10 personnes restent masquées.',
    },
    kpis: [
      {
        label: 'Taux d’activation',
        value: '71',
        unit: '%',
        sub: 'comptes élèves activés',
        icon: 'user-check',
      },
      {
        label: 'Complétion des tâches',
        value: '66',
        unit: '%',
        sub: 'moyenne sur 30 jours',
        icon: 'list-checks',
      },
      {
        label: 'Taux de présence',
        value: '93',
        unit: '%',
        sub: 'appels saisis sur 30 jours',
        icon: 'calendar-check',
      },
      {
        label: 'Établissements',
        value: '128',
        unit: '',
        sub: 'dans 9 provinces',
        icon: 'building-2',
      },
    ],
    chart: {
      title: 'Taux de présence par province',
      sub: '30 derniers jours',
      legendA: 'Normal',
      legendB: 'Sous la moyenne',
      rows: [
        bar('Estuaire', 94),
        bar('Haut-Ogooué', 92),
        bar('Ogooué-Maritime', 91),
        bar('Woleu-Ntem', 89),
        bar('Ngounié', 88),
        bar('Nyanga', 0, 'masqué'),
      ],
    },
    side: {
      title: 'Confidentialité',
      items: [
        {
          icon: 'eye-off',
          title: 'Seuil de 10 personnes',
          text: 'Toute cellule plus petite est masquée automatiquement.',
          cta: 'En savoir plus',
        },
        {
          icon: 'lock',
          title: 'Aucune donnée nominative',
          text: 'Les signalements sont comptés par type et statut uniquement.',
          cta: 'Charte',
        },
      ],
    },
    table: {
      title: 'Signalements par type et statut',
      note: 'année en cours',
      columns: '1.6fr 1fr 1fr 1fr',
      head: ['Type', 'Ouverts', 'En cours', 'Clos'],
      rows: [
        ['Conduite / engagement', '46', '31', '212'],
        ['Confidentiel — harcèlement', 'masqué', '12', '38'],
        ['Confidentiel — mal-être', 'masqué', 'masqué', '17'],
        ['Confidentiel — difficulté personnelle', '11', 'masqué', '24'],
      ],
    },
  },
  admin: {
    head: {
      kicker: 'Plateforme',
      title: 'Vue globale',
      action: 'Nouvelle organisation',
      actionIcon: 'plus',
      toast: '',
    },
    kpis: [
      { label: 'Écoles actives', value: '128', unit: '', sub: 'dont 14 en essai', icon: 'school' },
      {
        label: 'Utilisateurs actifs',
        value: '46 210',
        unit: '',
        sub: '+2 140 ce mois',
        icon: 'users',
      },
      {
        label: 'Complétion globale',
        value: '71',
        unit: '%',
        sub: 'toutes écoles',
        icon: 'list-checks',
      },
      {
        label: 'Revenus récurrents',
        value: '18,4',
        unit: 'M',
        sub: 'FCFA / mois (MRR estimé)',
        icon: 'banknote',
      },
    ],
    chart: {
      title: 'Écoles par formule',
      sub: 'abonnements actifs',
      legendA: 'Actif',
      legendB: 'Faible part',
      rows: [
        bar('Essentiel', 52, '67'),
        bar('Standard', 36, '46'),
        bar('Réseau', 8, '10'),
        bar('Diocésain', 4, '5'),
      ],
    },
    side: {
      title: 'Alertes techniques',
      items: [
        {
          icon: 'refresh-cw-off',
          title: 'Synchronisation hors ligne en échec',
          text: '14 appareils · École Akébé-Plaine, Collège de Nzeng-Ayong.',
          cta: 'Voir',
          highlight: true,
        },
        {
          icon: 'message-square-warning',
          title: 'Retards d’envoi SMS',
          text: 'Opérateur : délai moyen 4 min ce matin.',
          cta: 'Suivre',
        },
      ],
    },
    table: {
      title: 'Organisations',
      note: '143 au total',
      columns: '1.8fr 1fr 1fr 1fr 1fr',
      head: ['Organisation', 'Type', 'Formule', 'Statut', 'Échéance'],
      rows: [
        ['Diocèse de Libreville', 'Diocèse', 'Diocésain', 'Actif', '31/08/2027'],
        ['Lycée Léon Mba', 'École', 'Standard', 'Actif', '31/12/2026'],
        ['Réseau des écoles du Haut-Ogooué', 'Réseau', 'Réseau', 'Actif', '30/06/2027'],
        ['Collège de Nzeng-Ayong', 'École', 'Essentiel', 'Essai · 12 j', ''],
        ['École Akébé-Plaine', 'École', 'Essentiel', 'Suspendu', '—'],
      ],
    },
  },
};

export const NETWORK_DASHBOARD: Pick<DashboardData, 'kpis' | 'chart' | 'side' | 'table'> = {
  kpis: [
    { label: 'Établissements', value: '3', unit: '', sub: 'Diocèse de Libreville', icon: 'school' },
    {
      label: 'Utilisateurs actifs',
      value: '2 362',
      unit: '',
      sub: 'élèves, parents et enseignants',
      icon: 'users',
    },
    {
      label: 'Complétion moyenne',
      value: '71',
      unit: '%',
      sub: '7 derniers jours',
      icon: 'list-checks',
    },
    { label: 'Absences', value: '58', unit: '', sub: 'cette semaine, 3 écoles', icon: 'user-x' },
  ],
  chart: {
    title: 'Complétion des tâches par école',
    sub: '7 derniers jours',
    legendA: 'Normal',
    legendB: 'Engagement faible (< 45 %)',
    rows: [
      bar('Lycée Léon Mba', 74),
      bar('Collège Émile Gentil', 71),
      bar('École Saint-Michel', 69),
    ],
  },
  side: {
    title: 'Alertes du réseau',
    items: [
      {
        icon: 'circle-alert',
        title: 'Lycée Léon Mba · 5ème B',
        text: '38 % de complétion cette semaine.',
        cta: 'Ouvrir',
        highlight: true,
      },
      {
        icon: 'clock',
        title: 'Collège Émile Gentil · notes',
        text: 'Physique 3ème A : saisie en retard de 4 jours.',
        cta: 'Relancer',
      },
      {
        icon: 'users',
        title: 'École Saint-Michel · parents',
        text: '52 % des parents rattachés.',
        cta: 'Voir',
      },
    ],
  },
  table: {
    title: 'Comparatif des établissements',
    note: 'mise à jour il y a 5 min',
    columns: '1.8fr 1fr 1fr 1fr 1fr',
    head: ['Établissement', 'Élèves actifs', 'Parents', 'Complétion', 'Formule'],
    rows: [
      ['Lycée Léon Mba', '812 / 940', '63 %', '74 %', 'Actif'],
      ['Collège Émile Gentil', '588 / 640', '58 %', '71 %', 'Actif'],
      ['École Saint-Michel', '402 / 470', '52 %', '69 %', 'Actif'],
    ],
  },
};

/* ---- Partenaire : indicateurs par province (nom, nb d'écoles, activation, complétion, présence, signalements) ---- */
export const PROVINCES: [string, number, string, string, string, string][] = [
  ['Estuaire', 52, '78 %', '71 %', '94 %', '186'],
  ['Haut-Ogooué', 18, '74 %', '68 %', '92 %', '41'],
  ['Ogooué-Maritime', 14, '72 %', '66 %', '91 %', '29'],
  ['Woleu-Ntem', 11, '69 %', '63 %', '89 %', '22'],
  ['Ngounié', 9, '66 %', '61 %', '88 %', '14'],
  ['Moyen-Ogooué', 7, '64 %', '60 %', '90 %', '11'],
  ['Nyanga', 6, '61 %', '58 %', 'masqué', 'masqué'],
  ['Ogooué-Ivindo', 6, '59 %', '55 %', '87 %', 'masqué'],
  ['Ogooué-Lolo', 5, 'masqué', 'masqué', 'masqué', 'masqué'],
];
export const LEVEL_FACTOR = { Tous: 1, Primaire: 0.92, Collège: 1.02, Lycée: 1.05 } as const;

/* ---- Agent ---- */
export const AGENT_SCHOOL = {
  kpis: [
    { label: 'Utilisateurs actifs', value: '1 204', sub: 'élèves, parents, enseignants' },
    { label: 'Complétion', value: '74 %', sub: '7 derniers jours' },
    { label: 'Absences', value: '31', sub: 'cette semaine' },
    { label: 'Dernière visite', value: '6 nov.', sub: 'il y a 4 jours' },
  ],
  activation: [
    ['Élèves', '812 / 940', 86],
    ['Parents', '591 / 940', 63],
    ['Enseignants', '41 / 44', 93],
  ] as [string, string, number][],
  alerts: [
    { icon: 'circle-alert', text: '5ème B : engagement faible (38 %).' },
    { icon: 'clock', text: 'Notes de Physique, 3ème A : 6 jours de retard.' },
    { icon: 'users', text: '37 parents sans rattachement en 6ème C.' },
  ],
  entry: 88,
};
export const VISIT_REPORTS = [
  {
    id: 'v1',
    school: 'Collège Émile Gentil',
    date: '6 nov.',
    text: 'Formation des enseignants à la saisie des notes : 14 présents.',
  },
  {
    id: 'v2',
    school: 'École Akébé-Plaine',
    date: '3 nov.',
    text: 'Réseau instable ; prévoir relais SMS pour les parents.',
  },
  {
    id: 'v3',
    school: 'Lycée d’Owendo',
    date: '28 oct.',
    text: 'Bonne dynamique, référent vie scolaire désigné.',
  },
];

/* ---- Administration plateforme ---- */
export const ORGANIZATIONS: Organization[] = [
  {
    id: 'o1',
    name: 'Diocèse de Libreville',
    type: 'Diocèse',
    plan: 'Diocésain',
    status: 'Actif',
    due: '31/08/2027',
  },
  {
    id: 'o2',
    name: 'Lycée Léon Mba',
    type: 'École',
    plan: 'Standard',
    status: 'Actif',
    due: '31/12/2026',
    parentId: 'o1',
    province: 'Estuaire',
    level: 'Lycée',
  },
  {
    id: 'o3',
    name: 'Réseau des écoles du Haut-Ogooué',
    type: 'Réseau',
    plan: 'Réseau',
    status: 'Actif',
    due: '30/06/2027',
  },
  {
    id: 'o4',
    name: 'Collège de Nzeng-Ayong',
    type: 'École',
    plan: 'Essentiel',
    status: 'Essai · 12 j',
    due: '',
    province: 'Estuaire',
    level: 'Collège',
  },
  {
    id: 'o5',
    name: 'École Akébé-Plaine',
    type: 'École',
    plan: 'Essentiel',
    status: 'Suspendu',
    due: '—',
    province: 'Estuaire',
    level: 'Primaire',
  },
  {
    id: 'o10',
    name: 'Diocèse de Bangui',
    type: 'Diocèse',
    plan: 'Diocésain',
    status: 'Actif',
    due: '31/08/2027',
    country: 'CF',
  },
  {
    id: 'o6',
    name: 'Collège Émile Gentil',
    type: 'École',
    plan: 'Essentiel',
    status: 'Actif',
    due: '30/06/2027',
    parentId: 'o10',
    country: 'CF',
    province: 'Bangui',
    level: 'Collège',
  },
  {
    id: 'o7',
    name: 'École Saint-Michel',
    type: 'École',
    plan: 'Standard',
    status: 'Actif',
    due: '31/12/2026',
    parentId: 'o1',
    province: 'Estuaire',
    level: 'Primaire',
  },
  {
    id: 'o8',
    name: 'Lycée d’Owendo',
    type: 'École',
    plan: 'Standard',
    status: 'Actif',
    due: '31/12/2026',
    province: 'Estuaire',
    level: 'Lycée',
  },
  {
    id: 'o11',
    name: 'Diocèse de Yaoundé',
    type: 'Diocèse',
    plan: 'Diocésain',
    status: 'Actif',
    due: '31/08/2027',
    country: 'CM',
  },
  {
    id: 'o12',
    name: 'Collège Vogt',
    type: 'École',
    plan: 'Essentiel',
    status: 'Actif',
    due: '30/06/2027',
    parentId: 'o11',
    country: 'CM',
    province: 'Centre',
    level: 'Collège',
  },
  {
    id: 'o13',
    name: 'Diocèse de Brazzaville',
    type: 'Diocèse',
    plan: 'Diocésain',
    status: 'Actif',
    due: '31/08/2027',
    country: 'CG',
  },
  {
    id: 'o14',
    name: 'Collège Saint-Joseph de Clarté',
    type: 'École',
    plan: 'Essentiel',
    status: 'Actif',
    due: '30/06/2027',
    parentId: 'o13',
    country: 'CG',
    province: 'Brazzaville',
    level: 'Collège',
  },
  {
    id: 'o15',
    name: 'Archidiocèse de N’Djaména',
    type: 'Diocèse',
    plan: 'Diocésain',
    status: 'Actif',
    due: '31/08/2027',
    country: 'TD',
  },
  {
    id: 'o16',
    name: 'Collège Notre-Dame de l’Espérance',
    type: 'École',
    plan: 'Essentiel',
    status: 'Actif',
    due: '30/06/2027',
    parentId: 'o15',
    country: 'TD',
    province: "N'Djaména",
    level: 'Collège',
  },
  {
    id: 'o17',
    name: 'Diocèse de Malabo',
    type: 'Diocèse',
    plan: 'Diocésain',
    status: 'Actif',
    due: '31/08/2027',
    country: 'GQ',
  },
  {
    id: 'o18',
    name: 'Collège National de Malabo',
    type: 'École',
    plan: 'Essentiel',
    status: 'Actif',
    due: '30/06/2027',
    parentId: 'o17',
    country: 'GQ',
    province: 'Bioko Norte',
    level: 'Collège',
  },
];
/** Prix mensuel indicatif par formule (FCFA) — l'annuel = 10 mois. */
export const PLAN_PRICES = {
  Essentiel: 25000,
  Standard: 60000,
  Réseau: 140000,
  Diocésain: 300000,
} as const;
export const PLAN_ORDER = ['Essentiel', 'Standard', 'Réseau', 'Diocésain'] as const;
/** Fonctionnalités : [libellé, formule minimale (index dans PLAN_ORDER)]. */
export const PLAN_FEATURES: [string, number][] = [
  ['Suivi des tâches, appel et notes', 0],
  ['Messagerie école–parents', 0],
  ['Invitations et relais par SMS', 1],
  ['Tableaux de bord avancés et exports', 1],
  ['Vue réseau multi-établissements', 2],
  ['Hiérarchie diocésaine et agents dédiés', 3],
];

/** Personnel institutionnel de démonstration. `countries` = pays du périmètre ; `provinces` et `networks`
 *  (partenaire) null = pas de restriction ; `networks` = organisations (diocèses, réseaux) dont il voit les écoles. */
export const AGENT_USERS = [
  {
    name: 'Jean-Paul Mouélé',
    role: 'Agent',
    countries: ['GA'],
    status: 'Actif',
  },
  {
    name: 'Sylvie Bekale',
    role: 'Agent',
    countries: ['GA'],
    status: 'Actif',
  },
  {
    name: 'Aimée Koyassoum',
    role: 'Agent',
    countries: ['CF'],
    status: 'Actif',
  },
  {
    name: 'Ministère — Direction régionale',
    role: 'Partenaire',
    countries: ['GA'],
    provinces: null as string[] | null,
    networks: null as string[] | null,
    status: 'Actif',
  },
  {
    name: 'UNICEF Gabon (programme éducation)',
    role: 'Partenaire',
    countries: ['GA'],
    provinces: ['Estuaire', 'Ngounié'],
    networks: null as string[] | null,
    status: 'Invitation envoyée',
  },
  {
    name: 'Enseignement catholique — Centrafrique',
    role: 'Partenaire',
    countries: ['CF'],
    provinces: null as string[] | null,
    networks: ['o10'],
    status: 'Invitation envoyée',
  },
  {
    name: 'ACEAC — Conférences épiscopales d’Afrique centrale',
    role: 'Partenaire',
    countries: ['GA', 'CF', 'CM', 'CG', 'TD', 'GQ'],
    provinces: null as string[] | null,
    networks: ['o1', 'o10', 'o11', 'o13', 'o15', 'o17'],
    status: 'Actif',
  },
];

/** Compte de démonstration du partenaire transfrontalier (ACEAC) : voit les écoles du Gabon ET de Centrafrique. */
export const CEMAC_PARTNER: SessionUser = {
  id: 'u-part-cemac',
  name: 'ACEAC — Conférences épiscopales d’Afrique centrale',
  initials: 'AC',
  phone: '+24107000007',
  role: 'partenaire',
  title: 'Partenaire · réseau transfrontalier',
};

export const TECH_INCIDENTS: TechIncident[] = [
  {
    id: 'i1',
    icon: 'refresh-cw-off',
    title: 'Synchronisation hors ligne en échec',
    when: 'Il y a 2 h',
    tone: 'warn',
    status: 'En cours',
    meta: '14 appareils dans 2 écoles · première occurrence ce matin à 07:42',
    description:
      'Des appareils accumulent des données hors ligne (appels, complétions) qui ne remontent pas : la file locale dépasse 72 h pour certains. Les données restent sur les téléphones tant qu’elles ne sont pas synchronisées.',
    table: [
      ['Appareil', 'École', 'En attente', 'Dernier essai'],
      ['Android · S. Ndong', 'Collège de Nzeng-Ayong', '38 éléments', '07:42'],
      ['Android · J. Ekomi', 'École Akébé-Plaine', '112 éléments', '06:58'],
      ['Android · 12 élèves', 'École Akébé-Plaine', '4 à 20', 'hier'],
    ],
    action: 'Forcer une nouvelle synchronisation',
    actionIcon: 'refresh-cw',
  },
  {
    id: 'i2',
    icon: 'message-square-warning',
    title: 'Retards d’envoi SMS',
    when: 'Ce matin',
    tone: 'n',
    status: 'Surveillance',
    meta: 'Opérateur SMS · délai moyen 4 min (normal : moins de 30 s)',
    description:
      'Les OTP de connexion et les alertes d’absence arrivent avec du retard. Les utilisateurs peuvent redemander un code au bout de 60 secondes.',
    table: [
      ['Type', 'Volume', 'Délai moyen', 'Échecs'],
      ['OTP connexion', '1 240', '3 min 50', '0,4 %'],
      ['Alertes absence', '612', '4 min 10', '0,2 %'],
      ['Annonces', '2 104', '5 min 30', '1,1 %'],
    ],
    action: 'Basculer sur l’opérateur de secours',
    actionIcon: 'repeat',
  },
  {
    id: 'i3',
    icon: 'upload',
    title: 'Import CSV interrompu',
    when: 'Hier',
    tone: 'hi',
    status: 'Résolu',
    meta: 'Lycée d’Owendo · fichier de 1 800 lignes',
    description:
      'L’import s’est arrêté à la ligne 1 204 : délai dépassé. Il a été relancé automatiquement et s’est terminé avec succès.',
    table: [
      ['Étape', 'Début', 'Fin', 'Lignes'],
      ['1er essai', '15:02', '15:07', '1 204'],
      ['Reprise auto', '15:09', '15:11', '596'],
    ],
    action: 'Voir le journal',
    actionIcon: 'file-text',
  },
];

/* ---- Import CSV d'élèves (étape de vérification) ---- */
export const CSV_TEMPLATE_COLUMNS = [
  { key: 'nom', required: true },
  { key: 'prénom', required: true },
  { key: 'téléphone', required: true },
  { key: 'classe', required: true },
  { key: 'sexe', required: false },
  { key: 'date de naissance', required: false },
];
export interface ImportRow {
  line: number;
  nom: string;
  prenom: string;
  phone: string;
  classe: string;
  error?: string;
}
export const IMPORT_PREVIEW: ImportRow[] = [
  { line: 2, nom: 'Mboumba', prenom: 'Ruth', phone: '+24107551290', classe: '3ème B' },
  { line: 3, nom: 'Ndong', prenom: 'Samuel', phone: '+24106448012', classe: '4ème A' },
  {
    line: 14,
    nom: 'Obame',
    prenom: 'Léa',
    phone: '07 7',
    classe: '5ème B',
    error: 'Numéro trop court',
  },
  {
    line: 27,
    nom: 'Mouketou',
    prenom: '',
    phone: '+24107316602',
    classe: '6ème C',
    error: 'Prénom manquant',
  },
  {
    line: 58,
    nom: 'Eyeghe',
    prenom: 'Paul',
    phone: '+24107902145',
    classe: '6ème Z',
    error: 'Classe inconnue',
  },
  { line: 101, nom: 'Ngoua', prenom: 'Mireille', phone: '+24106123378', classe: 'Seconde A' },
];
export const IMPORT_TOTALS = { lines: 940, errors: 6 };

/* ---- Second établissement de démonstration, centrafricain : cloisonnement entre écoles
 * et numéros +236 (pays lu sur l'organisation à la création des comptes) ---- */
export const SECOND_SCHOOL_DIRECTOR: SessionUser = {
  id: 'u-ecole-2',
  name: 'Étienne Ngakola',
  initials: 'EN',
  phone: '+23670000005',
  role: 'etablissement',
  title: `Direction · ${SECOND_SCHOOL_NAME}`,
  organization: SECOND_SCHOOL_NAME,
};
export const SECOND_SCHOOL_DATA = {
  classes: [
    {
      id: 'b6a',
      name: '6ème A',
      level: 'Collège' as const,
      capacity: 45,
      students: 40,
      completion: 66,
    },
    {
      id: 'b5a',
      name: '5ème A',
      level: 'Collège' as const,
      capacity: 45,
      students: 41,
      completion: 52,
    },
  ],
  students: [
    {
      id: 'bs1',
      firstName: 'Sandrine',
      lastName: 'Nzakara',
      classId: 'b6a',
      phone: '+23670445566',
      code: '12004526',
      parents: [['Alice Nzakara', 'mère']] as [string, string][],
    },
    {
      id: 'bs2',
      firstName: 'Axel',
      lastName: 'Gbemongo',
      classId: 'b5a',
      phone: '+23670556677',
      code: '23015626',
      parents: [] as [string, string][],
    },
  ],
  teacher: {
    id: 'bt1',
    name: 'Véronique Zoungba',
    phone: '+23672667788',
    assignments: 'Français · 6ème A',
    status: 'Activé' as const,
  },
  absence: {
    classId: 'b5a',
    studentId: 'bs2',
    date: '2026-11-10',
    status: 'A' as const,
    justification: null as string | null,
  },
  announcement: {
    id: 'ban1',
    title: 'Réunion des parents',
    message: 'Réunion des parents de 6ème A le 18 novembre à 16 h.',
    audience: 'class',
    target: '6ème A',
  },
  case: {
    id: 'SC-0201',
    reporter: 'Enseignant · H. Mavoungou',
    className: '6ème A',
    type: 'Mal-être',
    received: 'hier, 10:15',
    student: 'Nadège Bivigou',
    text: 'L’élève s’isole depuis deux semaines et ne participe plus en classe.',
  },
};

type RemoteClass = {
  id: string;
  name: string;
  level: 'Primaire' | 'Collège' | 'Lycée';
  capacity: number;
  students: number;
  completion: number;
};
type RemoteStudent = {
  id: string;
  firstName: string;
  lastName: string;
  classId: string;
  phone: string;
  code: string;
  parents: [string, string][];
};
type RemoteTeacher = {
  id: string;
  name: string;
  phone: string;
  assignments: string;
  status: 'Activé' | 'Invité' | 'Invitation expirée';
};

const st = (
  id: string,
  firstName: string,
  lastName: string,
  classId: string,
  phone: string,
  code: string,
): RemoteStudent => ({
  id,
  firstName,
  lastName,
  classId,
  phone,
  code,
  parents: [],
});

/** Écoles de démonstration des quatre autres pays CEMAC (CM, CG, TD, GQ) : une par pays,
 *  chacune rattachée au diocèse de son pays — l'ACEAC voit ainsi son réseau sur les six pays. */
export const EXTRA_SCHOOLS: {
  orgId: string;
  director: SessionUser;
  data: { classes: RemoteClass[]; students: RemoteStudent[]; teacher: RemoteTeacher };
}[] = [
  {
    orgId: 'o12',
    director: {
      id: 'u-ecole-cm',
      name: 'Clarisse Mbarga',
      initials: 'CM',
      phone: '+237690000010',
      role: 'etablissement',
      title: 'Direction · Collège Vogt',
      organization: 'Collège Vogt',
    },
    data: {
      classes: [
        { id: 'c4a', name: '4e A', level: 'Collège', capacity: 45, students: 12, completion: 58 },
      ],
      students: [
        st('cs1', 'Yann', 'Abena', 'c4a', '+237691000001', '31001126'),
        st('cs2', 'Priscille', 'Ngo Bassa', 'c4a', '+237691000002', '31002226'),
        st('cs3', 'Marc', 'Etoundi', 'c4a', '+237691000003', '31003326'),
        st('cs4', 'Sonia', 'Fouda', 'c4a', '+237691000004', '31004426'),
        st('cs5', 'Junior', 'Kamga', 'c4a', '+237691000005', '31005526'),
        st('cs6', 'Lionel', 'Nkoulou', 'c4a', '+237691000006', '31006626'),
        st('cs7', 'Carine', 'Owona', 'c4a', '+237691000007', '31007726'),
        st('cs8', 'Serge', 'Tchoupo', 'c4a', '+237691000008', '31008826'),
        st('cs9', 'Laura', 'Wanko', 'c4a', '+237691000009', '31009926'),
        st('cs10', 'Brice', 'Ze', 'c4a', '+237691000010', '31011026'),
        st('cs11', 'Nadège', 'Bell', 'c4a', '+237691000011', '31012126'),
        st('cs12', 'Kevin', 'Essomba', 'c4a', '+237691000012', '31013226'),
      ],
      teacher: {
        id: 'ct1',
        name: 'Théophile Nkoulou',
        phone: '+237677112233',
        assignments: 'Mathématiques · 4e A',
        status: 'Activé',
      },
    },
  },
  {
    orgId: 'o14',
    director: {
      id: 'u-ecole-cg',
      name: 'Rodrigue Mavoungou',
      initials: 'RM',
      phone: '+242067000011',
      role: 'etablissement',
      title: 'Direction · Collège Saint-Joseph de Clarté',
      organization: 'Collège Saint-Joseph de Clarté',
    },
    data: {
      classes: [
        { id: 'g5a', name: '5e A', level: 'Collège', capacity: 45, students: 12, completion: 61 },
      ],
      students: [
        st('gs1', 'Divine', 'Ondzel', 'g5a', '+242051000001', '41001126'),
        st('gs2', 'Kerry', 'Loufoua', 'g5a', '+242051000002', '41002226'),
        st('gs3', 'Prisca', 'Goma', 'g5a', '+242051000003', '41003326'),
        st('gs4', 'Janel', 'Nkoua', 'g5a', '+242051000004', '41004426'),
        st('gs5', 'Exaucé', 'Bakala', 'g5a', '+242051000005', '41005526'),
        st('gs6', 'Ruth', 'Itoua', 'g5a', '+242051000006', '41006626'),
        st('gs7', 'Grâce', 'Massamba', 'g5a', '+242051000007', '41007726'),
        st('gs8', 'Darel', 'Okemba', 'g5a', '+242051000008', '41008826'),
        st('gs9', 'Mélia', 'Peko', 'g5a', '+242051000009', '41009926'),
        st('gs10', 'Franck', 'Samba', 'g5a', '+242051000010', '41011026'),
        st('gs11', 'Christelle', 'Tsiba', 'g5a', '+242051000011', '41012126'),
        st('gs12', 'Yannick', 'Bongo', 'g5a', '+242051000012', '41013226'),
      ],
      teacher: {
        id: 'gt1',
        name: 'Bertille Nzamba',
        phone: '+242055112233',
        assignments: 'Français · 5e A',
        status: 'Activé',
      },
    },
  },
  {
    orgId: 'o16',
    director: {
      id: 'u-ecole-td',
      name: 'Marie-Gorette Ngarlem',
      initials: 'MN',
      phone: '+23566000012',
      role: 'etablissement',
      title: 'Direction · Collège Notre-Dame de l’Espérance',
      organization: 'Collège Notre-Dame de l’Espérance',
    },
    data: {
      classes: [
        { id: 't4a', name: '4e A', level: 'Collège', capacity: 45, students: 12, completion: 54 },
      ],
      students: [
        st('ts1', 'Achille', 'Mbailaou', 't4a', '+23561000001', '51001126'),
        st('ts2', 'Sarah', 'Alladoum', 't4a', '+23561000002', '51002226'),
        st('ts3', 'Innocent', 'Deunodji', 't4a', '+23561000003', '51003326'),
        st('ts4', 'Grâce', 'Koumadji', 't4a', '+23561000004', '51004426'),
        st('ts5', 'Djimé', 'Sarh', 't4a', '+23561000005', '51005526'),
        st('ts6', 'Esther', 'Ndikitan', 't4a', '+23561000006', '51006626'),
        st('ts7', 'Mahamat', 'Bechir', 't4a', '+23561000007', '51007726'),
        st('ts8', 'Fatimé', 'Khamis', 't4a', '+23561000008', '51008826'),
        st('ts9', 'Samuel', 'Dadjimadoum', 't4a', '+23561000009', '51009926'),
        st('ts10', 'Rosalie', 'Ngartina', 't4a', '+23561000010', '51011026'),
        st('ts11', 'Timothée', 'Djimet', 't4a', '+23561000011', '51012126'),
        st('ts12', 'Clarisse', 'Nodji', 't4a', '+23561000012', '51013226'),
      ],
      teacher: {
        id: 'tt1',
        name: 'Issa Mahamat',
        phone: '+23566334455',
        assignments: 'Histoire · 4e A',
        status: 'Activé',
      },
    },
  },
  {
    orgId: 'o18',
    director: {
      id: 'u-ecole-gq',
      name: 'Teresa Nfumu',
      initials: 'TN',
      phone: '+24022200013',
      role: 'etablissement',
      title: 'Direction · Collège National de Malabo',
      organization: 'Collège National de Malabo',
    },
    data: {
      classes: [
        { id: 'q4a', name: '4e A', level: 'Collège', capacity: 45, students: 12, completion: 66 },
      ],
      students: [
        st('qs1', 'Luis', 'Ondo', 'q4a', '+240551000001', '61001126'),
        st('qs2', 'Carmen', 'Nguema', 'q4a', '+240551000002', '61002226'),
        st('qs3', 'José', 'Micha', 'q4a', '+240551000003', '61003326'),
        st('qs4', 'Ana', 'Esono', 'q4a', '+240551000004', '61004426'),
        st('qs5', 'Pedro', 'Obama', 'q4a', '+240551000005', '61005526'),
        st('qs6', 'María', 'Nsue', 'q4a', '+240551000006', '61006626'),
        st('qs7', 'Tomás', 'Bikoro', 'q4a', '+240551000007', '61007726'),
        st('qs8', 'Esperanza', 'Ndong', 'q4a', '+240551000008', '61008826'),
        st('qs9', 'Miguel', 'Oyono', 'q4a', '+240551000009', '61009926'),
        st('qs10', 'Rosa', 'Abeso', 'q4a', '+240551000010', '61011026'),
        st('qs11', 'Juan', 'Mba', 'q4a', '+240551000011', '61012126'),
        st('qs12', 'Isabel', 'Ndong', 'q4a', '+240551000012', '61013226'),
      ],
      teacher: {
        id: 'qt1',
        name: 'Marcos Esono',
        phone: '+240551112233',
        assignments: 'Sciences · 4e A',
        status: 'Activé',
      },
    },
  },
];
