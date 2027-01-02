import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import {
  ATTENDANCE_SEED,
  FOLLOW_UP,
  ALERT_PREFS,
  DEMO_SCHOOL_ID,
  JUNIOR,
  THIRD_SCHOOL_ID,
  WEEK_MINUTES,
  SECOND_SCHOOL_DATA,
  SECOND_SCHOOL_DIRECTOR,
  CEMAC_PARTNER,
  SECOND_SCHOOL_ID,
  EXTRA_SCHOOLS,
  AGENT_USERS,
  ASSIGNMENTS,
  CLASSES,
  CONFIDENTIAL_CASES,
  CONVERSATION,
  DEMO_PASSWORD,
  DEMO_USERS,
  LINK_REQUESTS,
  NOTIFICATIONS,
  type NoticeKind,
  ORGANIZATIONS,
  REWARDS,
  SCHOOL_YEAR,
  STUDENTS,
  SUBJECT_GRADES,
  TASKS,
  TEACHERS,
  TECH_INCIDENTS,
  VISIT_REPORTS,
  addDays,
  todayIso,
} from '@sge/shared';
import {
  dueToDate,
  initials,
  normalizePhone,
  studentNumber,
} from '@sge/shared';
import { hashPassword } from '../auth/password.js';
import type { Db } from './db.module.js';
import { seedRecruitment } from './seed-recruitment.js';
import { seedStaff } from './seed-staff.js';
import * as t from './schema.js';

const TABLES = [
  t.users,
  t.twoStep,
  t.otpCodes,
  t.settings,
  t.classes,
  t.students,
  t.studentParents,
  t.studentContacts,
  t.teachers,
  t.linkRequests,
  t.schoolYears,
  t.assignments,
  t.evaluations,
  t.grades,
  t.gradeCorrections,
  t.schoolSubjects,
  t.classSubjects,
  t.subjectRemarks,
  t.reportCards,
  t.fees,
  t.feeClasses,
  t.studentFees,
  t.feePayments,
  t.announcements,
  t.cases,
  t.tasks,
  t.taskCompletions,
  t.badgeAwards,
  t.workSessions,
  t.rewards,
  t.alertPrefs,
  t.attendanceRecords,
  t.conversations,
  t.conversationMembers,
  t.conversationReads,
  t.conversationMessages,
  t.notifications,
  t.notificationReads,
  t.pushTokens,
  t.organizations,
  t.subscriptionPayments,
  t.orgSubscriptions,
  t.institutionalUsers,
  t.incidents,
  t.visitReports,
  t.rateLimits,
  t.refreshTokens,
  t.auditLog,
  t.files,
  t.campuses,
  t.departments,
  t.staff,
  t.staffContracts,
  t.staffEvents,
  t.staffDocuments,
  t.staffBankDetails,
  t.staffChangeRequests,
  t.schoolAccess,
  t.staffAttendance,
  t.staffLeaves,
  t.staffLeaveCredits,
  t.teachingSessions,
  t.payItems,
  t.payItemPeople,
  t.payrollPeriods,
  t.payslips,
  t.payAdjustments,
  t.loanRepayments,
  t.staffLoans,
  t.salaryPayments,
  t.payrollRevisions,
  t.jobOpenings,
  t.jobApplications,
  t.jobInterviews,
  t.jobApplicationDocuments,
  t.schoolBranding,
];

/** Vide toutes les tables (tests, démonstration). */
/** Démonstration : modèle des alertes du parent, d'après leur icône. */
const DEMO_ALERT_KIND: Record<string, NoticeKind> = {
  'user-x': 'absence',
  award: 'grade_parent',
};

/** Essai en cours (« Essai · 12 j ») ou dernier jour payé (« 31/08/2027 ») d'une organisation de démonstration. */
function periodOf({ status, due }: { status: string; due: string }) {
  const days = /^Essai · (\d+) j/.exec(status)?.[1];
  if (days) return { trial: true, endsOn: addDays(todayIso(), Number(days)) };
  return { trial: false, endsOn: due.split('/').reverse().join('-') || null };
}

export async function truncateAll(db: Db) {
  const names = TABLES.map((tb) =>
    sql.identifier(
      (tb as unknown as { [k: symbol]: string })[Symbol.for('drizzle:Name')]!,
    ),
  );
  await db.execute(
    sql`TRUNCATE ${sql.join(names, sql`, `)} RESTART IDENTITY CASCADE`,
  );
  await db.execute(sql`ALTER SEQUENCE case_number_seq RESTART WITH 300`);
}

const MONTHS: Record<string, string> = {
  'oct.': '10',
  'nov.': '11',
  'sept.': '09',
  'déc.': '12',
};
/** « 24 oct. » → 2026-10-24 */
const isoOf = (label: string) => {
  const [d, m] = label.split(' ');
  return `2026-${MONTHS[m!] ?? '10'}-${String(d).padStart(2, '0')}`;
};
const slug = (x: string) =>
  x
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
/** Notes supplémentaires du « Devoir surveillé » de mathématiques (3ème B), en plus de celle d'Aïcha. */
const DEVOIR_GRADES: [string, number][] = [
  ['s3', 17],
  ['s9', 12],
  ['s10', 9.5],
  ['s11', 13],
];

/**
 * Charge le jeu de démonstration (le design : Lycée Léon Mba, 3ème B…).
 * `onlyIfEmpty` : n'agit que sur une base vide ; sinon remet la base à zéro puis la remplit.
 */
export async function seedDemo(
  db: Db,
  opts: { onlyIfEmpty?: boolean } = {},
): Promise<boolean> {
  if (opts.onlyIfEmpty) {
    const [{ n }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(t.users);
    if (n > 0) return false;
  } else {
    await truncateAll(db);
  }
  const hash = hashPassword(DEMO_PASSWORD);
  const S = DEMO_SCHOOL_ID;
  const STUDENT_ID = DEMO_USERS.eleve.id;
  const PARENT_ID = DEMO_USERS.parent.id;

  await db.transaction(async (tx) => {
    // 1. Organisations d'abord : tout le reste s'y rattache.
    await tx.insert(t.organizations).values(
      ORGANIZATIONS.map((o) => ({
        id: o.id,
        name: o.name,
        type: o.type,
        plan: o.plan,
        parentId: o.parentId ?? null,
        country: o.country ?? 'GA',
        province: o.province ?? null,
        level: o.level ?? null,
      })),
    );
    await tx.insert(t.orgSubscriptions).values(
      ORGANIZATIONS.map((o) => ({
        orgId: o.id,
        plan: o.plan,
        period: 'annuelle',
        active: o.status !== 'Suspendu',
        ...periodOf(o),
      })),
    );

    // 2. Comptes : les profils scolaires sont rattachés à leur école ; agent/partenaire/admin à aucune.
    const schoolRoles = new Set([
      'eleve',
      'parent',
      'enseignant',
      'personnel',
      'etablissement',
    ]);
    const remoteDirectorSchool = new Map(
      EXTRA_SCHOOLS.map((s) => [s.director.id, s.orgId]),
    );
    const accounts = [
      ...Object.values(DEMO_USERS),
      SECOND_SCHOOL_DIRECTOR,
      CEMAC_PARTNER,
      ...EXTRA_SCHOOLS.map((s) => s.director),
    ];
    await tx.insert(t.users).values(
      accounts.map((u) => ({
        id: u.id,
        phone: normalizePhone(u.phone),
        name: u.name,
        initials: u.initials,
        role: u.role,
        title: u.title,
        organization: u.organization ?? null,
        passwordHash: hash,
        activated: true,
        schoolId:
          u.id === SECOND_SCHOOL_DIRECTOR.id
            ? SECOND_SCHOOL_ID
            : (remoteDirectorSchool.get(u.id) ??
              (schoolRoles.has(u.role) ? S : null)),
      })),
    );
    // Élèves et enseignants : chacun a un vrai compte (activé, mot de passe de démonstration), sauf celui d'un enseignant
    // dont l'invitation n'est pas encore activée (Rachel Nziengui : compte sans mot de passe) et ceux qui n'ont pas de téléphone.
    const knownIds = new Set(accounts.map((u) => u.id));
    const studentAccounts = [
      ...STUDENTS.map((st) => ({ st, school: S })),
      ...SECOND_SCHOOL_DATA.students.map((st) => ({
        st,
        school: SECOND_SCHOOL_ID,
      })),
      ...EXTRA_SCHOOLS.flatMap((s) =>
        s.data.students.map((st) => ({ st, school: s.orgId })),
      ),
    ]
      .filter(({ st }) => st.phone)
      .map(({ st, school }) => ({
        id: st.id === 's1' ? STUDENT_ID : `u-${st.id}`,
        school,
        st,
      }))
      .filter((a) => !knownIds.has(a.id));
    if (studentAccounts.length) {
      await tx.insert(t.users).values(
        studentAccounts.map(({ id, school, st }) => ({
          id,
          phone: normalizePhone(st.phone!),
          name: `${st.firstName} ${st.lastName}`,
          initials: initials(`${st.firstName} ${st.lastName}`),
          role: 'eleve',
          title: 'Élève',
          organization: null,
          passwordHash: hash,
          activated: true,
          schoolId: school,
        })),
      );
    }
    const teacherAccounts = [
      ...TEACHERS.map((x) => ({ ...x, school: S })),
      { ...SECOND_SCHOOL_DATA.teacher, school: SECOND_SCHOOL_ID },
      ...EXTRA_SCHOOLS.map((s) => ({ ...s.data.teacher, school: s.orgId })),
    ].filter(
      (x) =>
        x.status !== 'Invitation expirée' &&
        !knownIds.has(x.id === 't1' ? DEMO_USERS.enseignant.id : `u-${x.id}`) &&
        x.id !== 't1',
    );
    await tx.insert(t.users).values(
      teacherAccounts.map((x) => ({
        id: `u-${x.id}`,
        phone: normalizePhone(x.phone),
        name: x.name,
        initials: initials(x.name),
        role: 'enseignant',
        title: 'Enseignant',
        organization: null,
        passwordHash: x.status === 'Activé' ? hash : null,
        activated: x.status === 'Activé',
        schoolId: x.school,
      })),
    );
    // Périmètre de l'agent démo : les cinq écoles gabonaises de son tableau de bord
    // (le Collège Émile Gentil est à Bangui : un agent gabonais n'a pas d'école centrafricaine).
    const agentScope = [
      'Lycée Léon Mba',
      'École Saint-Michel',
      'Lycée d’Owendo',
      'Collège de Nzeng-Ayong',
      'École Akébé-Plaine',
    ];
    await tx.insert(t.userScopes).values(
      ORGANIZATIONS.filter((o) => agentScope.includes(o.name)).map((o) => ({
        userId: DEMO_USERS.agent.id,
        orgId: o.id,
      })),
    );

    // 3. Lycée Léon Mba : l'établissement de démonstration complet.
    await tx.insert(t.classes).values(
      CLASSES.map((c) => ({
        id: c.id,
        schoolId: S,
        name: c.name,
        level: c.level,
        capacity: c.capacity,
        completion: c.completion,
        alert: c.alert ?? null,
      })),
    );
    await tx.insert(t.students).values(
      STUDENTS.map((s, index) => ({
        id: s.id,
        number: studentNumber(index + 1),
        schoolId: S,
        firstName: s.firstName,
        lastName: s.lastName,
        classId: s.classId,
        userId: s.phone ? (s.id === 's1' ? STUDENT_ID : `u-${s.id}`) : null,
        phone: s.phone ? normalizePhone(s.phone) : null,
        code: s.code,
        activated: s.activated,
      })),
    );
    // Christelle Ondo (compte parent de démonstration) est la mère d'Aïcha ; Paul, son père, n'a pas d'application.
    const parents = STUDENTS.flatMap((s) =>
      s.parents.map((p) => ({
        studentId: s.id,
        name: p.name,
        relation: p.relation,
        parentUserId: p.name === DEMO_USERS.parent.name ? PARENT_ID : null,
      })),
    );
    if (parents.length) await tx.insert(t.studentParents).values(parents);
    await tx.insert(t.teachers).values(
      TEACHERS.map((x) => ({
        id: x.id,
        name: x.name,
        phone: normalizePhone(x.phone),
        status: x.status,
        schoolId: S,
        userId:
          x.id === 't1'
            ? DEMO_USERS.enseignant.id
            : x.status === 'Invitation expirée'
              ? null
              : `u-${x.id}`,
      })),
    );
    await tx.insert(t.linkRequests).values(
      LINK_REQUESTS.map((r) => ({
        id: r.id,
        schoolId: S,
        parent: r.parent,
        relation: r.relation,
        child: r.child,
        meta: r.meta,
      })),
    );
    await tx.insert(t.schoolYears).values({
      id: randomUUID(),
      schoolId: S,
      label: SCHOOL_YEAR.label,
      start: SCHOOL_YEAR.start,
      end: SCHOOL_YEAR.end,
      active: SCHOOL_YEAR.active,
      terms: SCHOOL_YEAR.terms,
    });
    await tx
      .insert(t.assignments)
      .values(ASSIGNMENTS.map((a) => ({ ...a, schoolId: S })));
    await tx.insert(t.cases).values(
      CONFIDENTIAL_CASES.map((c) => ({
        id: c.id,
        schoolId: S,
        reporter: c.reporter,
        className: c.className,
        type: c.type,
        received: c.received,
        student: c.student,
        text: c.text,
      })),
    );

    // Tâches de la 3ème B et avancement de chaque élève.
    await tx.insert(t.tasks).values(
      TASKS.map((k) => ({
        id: k.id,
        schoolId: S,
        classId: '3b',
        teacherId: k.subject === 'Mathématiques' ? 't1' : null,
        title: k.title,
        description:
          k.id === 'k1'
            ? 'Simplifie chaque fraction, puis range-les de la plus petite à la plus grande. Écris le détail de tes calculs dans ton cahier.'
            : '',
        subject: k.subject,
        type: k.type,
        due: dueToDate(k.due) ?? new Date(),
        estimate: k.estimate,
        graded: k.type === 'Devoir',
      })),
    );
    const done = (
      taskId: string,
      studentId: string,
      minutes: number,
      evaluation: string | null = null,
      proof = false,
    ) => ({
      taskId,
      studentId,
      status: 'done',
      seconds: minutes * 60,
      evaluation,
      proof,
      points: 20,
      completedAt: new Date(),
    });
    await tx.insert(t.taskCompletions).values([
      done('k3', 's1', 15),
      done('k6', 's1', 20),
      {
        taskId: 'k2',
        studentId: 's1',
        status: 'doing',
        seconds: 0,
        evaluation: null,
        proof: false,
        points: 0,
        completedAt: null,
      },
    ]);
    // Suivi de « Fractions » (k1) : un état par élève de la 3ème B (Aïcha ne l'a pas encore commencée), dans l'ordre alphabétique des prénoms.
    const roster = ['s1', 's3', 's4', 's9', 's10', 's11', 's12', 's13'];
    const followIndex = [3, 0, 1, 2, 4, 5, 6, 7];
    const minutesOf = (txt: string) => parseInt(txt, 10) || 0;
    const k1Rows = roster.flatMap((studentId, i) => {
      const [status, time, ev, proof] = FOLLOW_UP[followIndex[i]!]!;
      if (status === 'none') return [];
      return [
        {
          taskId: 'k1',
          studentId,
          status,
          seconds: minutesOf(time) * 60,
          evaluation: ev || null,
          proof,
          points: status === 'done' ? 20 : 0,
          completedAt: status === 'done' ? new Date() : null,
        },
      ];
    });
    if (k1Rows.length) await tx.insert(t.taskCompletions).values(k1Rows);
    await tx.insert(t.schoolSubjects).values(
      SUBJECT_GRADES.map((g) => ({
        schoolId: S,
        name: g.subject,
        coefficient: g.coefficient,
      })),
    );
    // Évaluations de la 3ème B : les notes d'Aïcha ; le « Devoir surveillé » de maths a aussi des notes d'autres élèves.
    for (const g of SUBJECT_GRADES) {
      for (const n of g.notes) {
        const evalId = `ev-${slug(g.subject)}-${slug(n.label)}`;
        const [dateLabel, coefLabel] = n.meta.split(' · ');
        await tx.insert(t.evaluations).values({
          id: evalId,
          schoolId: S,
          classId: '3b',
          subject: g.subject,
          year: SCHOOL_YEAR.label,
          trimester: 'T1',
          label: n.label,
          coefficient: parseInt(coefLabel!.replace(/\D/g, ''), 10) || 1,
          heldOn: isoOf(dateLabel!),
          teacherId: g.subject === 'Mathématiques' ? 't1' : null,
        });
        await tx.insert(t.grades).values({
          evaluationId: evalId,
          studentId: 's1',
          value: n.value,
          comment: n.comment,
        });
        if (evalId === 'ev-mathematiques-devoir-surveille')
          await tx.insert(t.grades).values(
            DEVOIR_GRADES.map(([studentId, value]) => ({
              evaluationId: evalId,
              studentId,
              value,
            })),
          );
      }
    }
    await tx
      .insert(t.rewards)
      .values(REWARDS.map((r) => ({ ...r, ownerId: PARENT_ID })));
    await tx
      .insert(t.alertPrefs)
      .values(ALERT_PREFS.map((a) => ({ ...a, userId: PARENT_ID })));
    await tx.insert(t.settings).values({
      schoolId: S,
      key: 'referent',
      value: {
        userId: DEMO_USERS.etablissement.id,
        name: DEMO_USERS.etablissement.name,
        confirmed: true,
      },
    });

    // Messagerie : de vraies conversations entre les comptes de démonstration (parent, élève, enseignant, direction).
    const TEACHER_ID = DEMO_USERS.enseignant.id;
    const DIRECTOR_ID = DEMO_USERS.etablissement.id;
    const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);
    const conversation = async (
      c: {
        uniqueKey: string;
        kind: string;
        audience?: string;
        classId?: string;
        members?: string[];
      },
      lines: [string, number, string][],
      reads: Record<string, number> = {},
    ) => {
      const [conv] = await tx
        .insert(t.conversations)
        .values({
          id: `cv-${c.uniqueKey.replace(/[^a-z0-9]+/gi, '-')}`,
          schoolId: S,
          kind: c.kind,
          audience: c.audience ?? null,
          classId: c.classId ?? null,
          uniqueKey: c.uniqueKey,
          createdBy: lines[0] ? lines[0][0] : null,
          lastMessageAt: minutesAgo(Math.min(...lines.map((l) => l[1]))),
        })
        .returning();
      if (c.members?.length)
        await tx
          .insert(t.conversationMembers)
          .values(
            c.members.map((userId) => ({ conversationId: conv!.id, userId })),
          );
      const ids: number[] = [];
      for (const [i, [sender, ago, text]] of lines.entries()) {
        const [m] = await tx
          .insert(t.conversationMessages)
          .values({
            conversationId: conv!.id,
            clientId: `seed-${conv!.id}-${i}`,
            senderId: sender,
            senderRole:
              sender === PARENT_ID
                ? 'parent'
                : sender === STUDENT_ID
                  ? 'eleve'
                  : sender === DIRECTOR_ID
                    ? 'etablissement'
                    : 'enseignant',
            text,
            createdAt: minutesAgo(ago),
          })
          .returning({ id: t.conversationMessages.id });
        ids.push(m!.id);
      }
      // Curseurs de lecture : « jusqu'au n-ième message » pour chaque lecteur indiqué ; les autres messages restent non lus.
      for (const [userId, upTo] of Object.entries(reads))
        if (upTo > 0)
          await tx.insert(t.conversationReads).values({
            conversationId: conv!.id,
            userId,
            lastReadMessageId: ids[upTo - 1]!,
          });
    };
    await conversation(
      {
        uniqueKey: `pm:${[PARENT_ID, TEACHER_ID].sort().join('|')}`,
        kind: 'private',
        members: [PARENT_ID, TEACHER_ID],
      },
      [
        [TEACHER_ID, 190, CONVERSATION[0]!.text!],
        [PARENT_ID, 160, CONVERSATION[1]!.text!],
        [TEACHER_ID, 148, CONVERSATION[3]!.text!],
      ],
      { [PARENT_ID]: 2, [TEACHER_ID]: 3 },
    );
    await conversation(
      {
        uniqueKey: `pm:${[STUDENT_ID, TEACHER_ID].sort().join('|')}`,
        kind: 'private',
        members: [STUDENT_ID, TEACHER_ID],
      },
      [
        [
          STUDENT_ID,
          200,
          'Bonjour Monsieur, je n’ai pas compris l’exercice 7 sur les fractions.',
        ],
        [
          TEACHER_ID,
          175,
          'Bonjour, nous le reprendrons demain en début de cours.',
        ],
      ],
      { [STUDENT_ID]: 1, [TEACHER_ID]: 2 },
    );
    await conversation(
      {
        uniqueKey: 'class:3b:students',
        kind: 'class',
        audience: 'students',
        classId: '3b',
      },
      [
        [
          TEACHER_ID,
          300,
          'Évaluation demain sur le chapitre 3. Pensez à réviser.',
        ],
      ],
      { [TEACHER_ID]: 1 },
    );
    await conversation(
      {
        uniqueKey: 'class:3b:parents',
        kind: 'class',
        audience: 'parents',
        classId: '3b',
      },
      [
        [
          TEACHER_ID,
          295,
          'Annonce : évaluation de mathématiques demain, chapitre 3.',
        ],
      ],
      { [TEACHER_ID]: 1 },
    );
    await conversation(
      { uniqueKey: `school:${S}`, kind: 'school' },
      [
        [
          DIRECTOR_ID,
          1500,
          'Merci de saisir les notes du 1er trimestre avant vendredi.',
        ],
      ],
      { [DIRECTOR_ID]: 1 },
    );
    await conversation(
      {
        uniqueKey: `admin:${S}:${PARENT_ID}`,
        kind: 'private',
        audience: 'administration',
        members: [PARENT_ID],
      },
      [
        [
          PARENT_ID,
          1700,
          'Bonjour, quand aura lieu la réunion parents-professeurs ?',
        ],
        [
          DIRECTOR_ID,
          1500,
          'Réunion parents-professeurs le 20 novembre, à 17 h.',
        ],
      ],
      { [PARENT_ID]: 1, [DIRECTOR_ID]: 2 },
    );

    // 4. Collège Émile Gentil : un second établissement, distinct, pour montrer et tester le cloisonnement.
    const B = SECOND_SCHOOL_ID;
    const D = SECOND_SCHOOL_DATA;
    await tx.insert(t.classes).values(
      D.classes.map((c) => ({
        id: c.id,
        schoolId: B,
        name: c.name,
        level: c.level,
        capacity: c.capacity,
        completion: c.completion,
      })),
    );
    await tx.insert(t.students).values(
      D.students.map((s, index) => ({
        id: s.id,
        number: studentNumber(index + 1),
        schoolId: B,
        firstName: s.firstName,
        lastName: s.lastName,
        classId: s.classId,
        userId: `u-${s.id}`,
        phone: normalizePhone(s.phone),
        code: s.code,
        activated: true,
      })),
    );
    await tx.insert(t.studentParents).values(
      D.students.flatMap((s) =>
        s.parents.map(([name, relation]) => ({
          studentId: s.id,
          name,
          relation,
        })),
      ),
    );
    await tx.insert(t.teachers).values({
      id: D.teacher.id,
      name: D.teacher.name,
      phone: normalizePhone(D.teacher.phone),
      status: D.teacher.status,
      schoolId: B,
      userId: `u-${D.teacher.id}`,
    });
    await tx.insert(t.attendanceRecords).values({ ...D.absence, schoolId: B });
    await tx.insert(t.announcements).values({ ...D.announcement, schoolId: B });
    await tx.insert(t.schoolYears).values({
      id: randomUUID(),
      schoolId: B,
      label: SCHOOL_YEAR.label,
      start: SCHOOL_YEAR.start,
      end: SCHOOL_YEAR.end,
      active: true,
      terms: SCHOOL_YEAR.terms,
    });
    await tx.insert(t.cases).values({
      id: D.case.id,
      schoolId: B,
      reporter: D.case.reporter,
      className: D.case.className,
      type: D.case.type,
      received: D.case.received,
      student: D.case.student,
      text: D.case.text,
    });

    // 4 ter. Une école par pays restant (CM, CG, TD, GQ) — visibles via leur diocèse.
    for (const remote of EXTRA_SCHOOLS) {
      const E = remote.orgId;
      const R = remote.data;
      await tx.insert(t.classes).values(
        R.classes.map((c) => ({
          id: c.id,
          schoolId: E,
          name: c.name,
          level: c.level,
          capacity: c.capacity,
          completion: c.completion,
        })),
      );
      await tx.insert(t.students).values(
        R.students.map((s, index) => ({
          id: s.id,
          number: studentNumber(index + 1),
          schoolId: E,
          firstName: s.firstName,
          lastName: s.lastName,
          classId: s.classId,
          userId: `u-${s.id}`,
          phone: normalizePhone(s.phone),
          code: s.code,
          activated: true,
        })),
      );
      await tx.insert(t.teachers).values({
        id: R.teacher.id,
        name: R.teacher.name,
        phone: normalizePhone(R.teacher.phone),
        status: R.teacher.status,
        schoolId: E,
        userId: `u-${R.teacher.id}`,
      });
      await tx.insert(t.schoolYears).values({
        id: randomUUID(),
        schoolId: E,
        label: SCHOOL_YEAR.label,
        start: SCHOOL_YEAR.start,
        end: SCHOOL_YEAR.end,
        active: true,
        terms: SCHOOL_YEAR.terms,
      });
    }

    // 4 bis. École Saint-Michel : Junior, second enfant du parent de démonstration (autre établissement).
    await tx.insert(t.classes).values({
      id: JUNIOR.klass.id,
      schoolId: THIRD_SCHOOL_ID,
      name: JUNIOR.klass.name,
      level: JUNIOR.klass.level,
      capacity: JUNIOR.klass.capacity,
      completion: JUNIOR.klass.completion,
    });
    await tx.insert(t.students).values({
      ...JUNIOR.student,
      number: studentNumber(1),
      schoolId: THIRD_SCHOOL_ID,
      phone: null,
      activated: false,
    });
    await tx.insert(t.studentParents).values({
      studentId: JUNIOR.student.id,
      name: DEMO_USERS.parent.name,
      relation: 'mère',
      parentUserId: PARENT_ID,
    });

    // Appels : tout vient de `attendance_records` (la page « Absences » de l'école en est une simple vue).
    const attendanceSchool = (classId: string) =>
      classId === JUNIOR.klass.id ? THIRD_SCHOOL_ID : S;
    await tx.insert(t.attendanceRecords).values(
      ATTENDANCE_SEED.map((a) => ({
        ...a,
        schoolId: attendanceSchool(a.classId),
      })),
    );
    // Temps de travail d'Aïcha sur les 7 derniers jours (une séance par jour).
    const day = 86_400_000;
    await tx.insert(t.workSessions).values(
      WEEK_MINUTES.map((w, i) => ({
        userId: STUDENT_ID,
        seconds: w.minutes * 60,
        at: new Date(Date.now() - (6 - i) * day),
      })).filter((x) => x.seconds > 0),
    );

    // 5. Administration et supervision (hors établissement).
    await tx.insert(t.institutionalUsers).values(
      AGENT_USERS.map((u) => ({
        userId:
          u.name === DEMO_USERS.agent.name
            ? DEMO_USERS.agent.id
            : u.name === DEMO_USERS.partenaire.name
              ? DEMO_USERS.partenaire.id
              : u.name === CEMAC_PARTNER.name
                ? CEMAC_PARTNER.id
                : null,
        name: u.name,
        role: u.role,
        countries: u.countries,
        provinces: 'provinces' in u ? u.provinces : null,
        networks: 'networks' in u ? u.networks : null,
        status: u.status,
      })),
    );
    await tx.insert(t.incidents).values(
      TECH_INCIDENTS.map((i) => ({
        id: i.id,
        icon: i.icon,
        title: i.title,
        when: i.when,
        tone: i.tone,
        status: i.status,
        meta: i.meta,
        description: i.description,
        table: i.table,
        action: i.action,
        actionIcon: i.actionIcon,
      })),
    );
    await tx.insert(t.visitReports).values(
      VISIT_REPORTS.map((v) => ({
        schoolId: ORGANIZATIONS.find((o) => o.name === v.school)?.id ?? S,
        school: v.school,
        date: v.date,
        text: v.text,
      })),
    );
    // Notifications de démonstration : les trois comptes mobiles reçoivent leurs exemples (§3.2).
    const now = Date.now();
    const notifAt = (w: string) => {
      const min = /(\d+)\s*min/.exec(w);
      if (min) return now - Number(min[1]) * 60_000;
      const hour = /(\d+)\s*h\b/.exec(w);
      if (hour) return now - Number(hour[1]) * 3_600_000;
      if (/hier/i.test(w)) return now - 86_400_000;
      const clock = /^(\d{1,2}):(\d{2})$/.exec(w);
      if (clock) {
        // Jamais dans le futur : avant cette heure-là, l'exemple date de la veille.
        const at = new Date().setHours(
          Number(clock[1]),
          Number(clock[2]),
          0,
          0,
        );
        return at > now ? at - 86_400_000 : at;
      }
      return now - 7_200_000;
    };
    await seedStaff(tx, S);
    await seedRecruitment(tx, S);
    const demoUsers = {
      eleve: STUDENT_ID,
      parent: PARENT_ID,
      enseignant: TEACHER_ID,
    };
    for (const [role, userId] of Object.entries(demoUsers)) {
      for (const n of NOTIFICATIONS[role as keyof typeof demoUsers]) {
        await tx.insert(t.notifications).values({
          id: `demo-${role}-${n.id}`,
          userId,
          icon: n.icon,
          text: n.text,
          kind: role === 'parent' ? DEMO_ALERT_KIND[n.icon] : null,
          target: n.target,
          createdAt: new Date(notifAt(n.when)),
        });
      }
    }
  });

  return true;
}
