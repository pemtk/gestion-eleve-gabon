import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import { vi, type MockInstance } from 'vitest';
import { SmsGateway } from '../src/sms/sms.gateway.js';
import { bootstrapAdmin, createPlatformAdmin } from '../src/db/admin.js';
import {
  institutionalUsers,
  students,
  teachers,
  userScopes,
  users,
} from '../src/db/schema.js';
import { client, createApp, dbOf, reset } from './helpers.js';

/**
 * Ticket #13 — mise en service d'une école neuve sans base de démonstration :
 * premier administrateur → école + direction → classes → enseignant et élèves → activation par code SMS.
 */
describe('Création des comptes (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let sms: MockInstance<(phone: string, message: string) => void>;
  const login = (phone: string, password: string) =>
    c.api().post('/auth/login').send({ mode: 'password', phone, password });
  const activate = async (phone: string) => {
    await c.api().post('/auth/otp/request').send({ phone }).expect(201);
    return (
      await c
        .api()
        .post('/auth/otp/verify')
        .send({ phone, code: '123456' })
        .expect(201)
    ).body as { accessToken: string; user: { id: string; role: string } };
  };
  const sent = () =>
    sms.mock.calls.map(([phone, text]) => ({
      phone: String(phone),
      text: String(text),
    }));

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    await reset(app);
    sms = vi
      .spyOn(app.get(SmsGateway), 'send')
      .mockImplementation(async () => undefined) as unknown as typeof sms;
  });
  afterEach(() => sms.mockRestore());

  describe('premier administrateur', () => {
    it('est créé par la commande, activé, et se connecte avec son mot de passe', async () => {
      const db = dbOf(app);
      await db.delete(users).where(eq(users.role, 'admin'));
      const admin = await createPlatformAdmin(db, {
        name: 'Équipe plateforme',
        phone: '+241 07 00 11 22',
        password: 'motdepasse1',
      });
      expect(admin.activated).toBe(true);
      const res = await login('07 00 11 22', 'motdepasse1').expect(201);
      expect(res.body.user.role).toBe('admin');
      await c
        .api()
        .get('/admin/organizations')
        .set(c.as(res.body.accessToken))
        .expect(200);
    });

    it('refuse un mot de passe faible et un numéro déjà utilisé', async () => {
      const db = dbOf(app);
      await expect(
        createPlatformAdmin(db, {
          name: 'X',
          phone: '07 00 11 23',
          password: 'court',
        }),
      ).rejects.toThrow(/mot de passe/i);
      await createPlatformAdmin(db, {
        name: 'A',
        phone: '07 00 11 24',
        password: 'motdepasse1',
      });
      await expect(
        createPlatformAdmin(db, {
          name: 'B',
          phone: '07 00 11 24',
          password: 'motdepasse1',
        }),
      ).rejects.toThrow(/existe déjà/);
    });

    it('l’amorçage au démarrage ne crée l’administrateur qu’une fois, et seulement si configuré', async () => {
      const db = dbOf(app);
      await db.delete(users).where(eq(users.role, 'admin'));
      expect(await bootstrapAdmin(db, {})).toBe(false);
      const env = {
        BOOTSTRAP_ADMIN_PHONE: '07 00 33 44',
        BOOTSTRAP_ADMIN_PASSWORD: 'motdepasse1',
      } as NodeJS.ProcessEnv;
      expect(await bootstrapAdmin(db, env)).toBe(true);
      expect(await bootstrapAdmin(db, env)).toBe(false);
      await login('07 00 33 44', 'motdepasse1').expect(201);
    });
  });

  it('une école neuve est mise en service de bout en bout, sans la base de démonstration', async () => {
    const admin = await c.token('admin');

    // 1. L'administrateur crée l'école avec sa direction : compte créé, SMS d'invitation envoyé.
    const created = (
      await c
        .api()
        .post('/admin/organizations')
        .set(c.as(admin))
        .send({
          type: 'École',
          name: 'Collège Neuf',
          address: 'Libreville',
          phone: '07 20 30 40',
          email: 'neuf@exemple.ga',
          director: { name: 'Marie Obame', phone: '07 20 30 41' },
        })
        .expect(201)
    ).body;
    expect(created.director.phone).toBe('+24107203041');
    expect(sent().find((s) => s.phone === '+24107203041')?.text).toMatch(
      /Collège Neuf.*Code SMS/s,
    );
    const [directorRow] = await dbOf(app)
      .select()
      .from(users)
      .where(eq(users.phone, '+24107203041'));
    expect(directorRow).toMatchObject({
      role: 'etablissement',
      schoolId: created.id,
      activated: false,
      passwordHash: null,
    });
    await login('07 20 30 41', 'motdepasse1').expect(401); // pas de mot de passe avant l'activation

    // 2. La direction active son compte avec le code reçu, puis choisit son mot de passe.
    const dir = await activate('07 20 30 41');
    expect(dir.user.role).toBe('etablissement');
    const me = (
      await c.api().get('/auth/me').set(c.as(dir.accessToken)).expect(200)
    ).body;
    expect(me.hasPassword).toBe(false);
    await c
      .api()
      .post('/auth/password/change')
      .set(c.as(dir.accessToken))
      .send({ current: 'x', next: 'motdepasse1', confirm: 'motdepasse1' })
      .expect(403);
    await c
      .api()
      .post('/auth/password/set')
      .set(c.as(dir.accessToken))
      .send({ next: 'motdepasse1', confirm: 'autre' })
      .expect(400);
    await c
      .api()
      .post('/auth/password/set')
      .set(c.as(dir.accessToken))
      .send({ next: 'motdepasse1', confirm: 'motdepasse1' })
      .expect(201);
    const relog = await login('07 20 30 41', 'motdepasse1').expect(201);
    const school = relog.body.accessToken as string;
    expect(
      (await c.api().get('/auth/me').set(c.as(school)).expect(200)).body
        .hasPassword,
    ).toBe(true);

    // 3. L'école est vide : aucune donnée des autres écoles.
    expect(
      (await c.api().get('/school/students').set(c.as(school)).expect(200))
        .body,
    ).toEqual([]);
    expect(
      (await c.api().get('/school/teachers').set(c.as(school)).expect(200))
        .body,
    ).toEqual([]);

    // 4. Elle crée une classe ; l'administrateur lui ouvre la formule Standard (SMS inclus), puis elle invite un enseignant et crée un élève.
    const cls = (
      await c
        .api()
        .post('/school/classes')
        .set(c.as(school))
        .send({ level: 'Collège', name: '6ème A', capacity: 40 })
        .expect(201)
    ).body;
    await c
      .api()
      .put(`/admin/subscriptions/${created.id}`)
      .set(c.as(admin))
      .send({
        plan: 'Standard',
        period: 'annuelle',
        start: '2026-01-01',
        end: '2027-12-31',
        active: true,
      })
      .expect(200);

    const teacher = (
      await c
        .api()
        .post('/school/teachers/invite')
        .set(c.as(school))
        .send({ name: 'Paul Mba', phone: '07 20 30 42' })
        .expect(201)
    ).body;
    expect(teacher.userId).toBeUndefined(); // détail interne
    expect(sent().some((s) => s.phone === '+24107203042')).toBe(true);
    const { student, smsSent } = (
      await c
        .api()
        .post('/school/students')
        .set(c.as(school))
        .send({
          firstName: 'Léa',
          lastName: 'Ndong',
          phone: '07 20 30 43',
          classId: cls.id,
        })
        .expect(201)
    ).body;
    expect(smsSent).toBe(true);
    expect(sent().some((s) => s.phone === '+24107203043')).toBe(true);

    // 5. Un numéro ne peut avoir qu'un compte : doublon refusé, sans fiche orpheline.
    await c
      .api()
      .post('/school/teachers/invite')
      .set(c.as(school))
      .send({ name: 'Autre', phone: '+241 07 20 30 42' })
      .expect(409);
    await c
      .api()
      .post('/school/students')
      .set(c.as(school))
      .send({
        firstName: 'Bis',
        lastName: 'Ndong',
        phone: '07 20 30 43',
        classId: cls.id,
      })
      .expect(409);
    expect(
      (await c.api().get('/school/students').set(c.as(school)).expect(200))
        .body,
    ).toHaveLength(1);
    expect(
      await dbOf(app)
        .select()
        .from(teachers)
        .where(eq(teachers.schoolId, created.id)),
    ).toHaveLength(1);

    // 6. L'élève et l'enseignant activent leur compte avec le code reçu : fiche et compte sont liés.
    const st = await activate('07 20 30 43');
    expect(st.user.role).toBe('eleve');
    const [fiche] = await dbOf(app)
      .select()
      .from(students)
      .where(eq(students.id, student.id));
    expect(fiche!.userId).toBe(st.user.id);
    await c.api().get('/me/student/home').set(c.as(st.accessToken)).expect(200);
    const te = await activate('07 20 30 42');
    expect(te.user.role).toBe('enseignant');
    expect(
      (
        await c
          .api()
          .get('/me/teacher/classes')
          .set(c.as(te.accessToken))
          .expect(200)
      ).body,
    ).toEqual([]); // pas encore d'affectation

    // 7. Renvoyer l'invitation ne prévient que les comptes pas encore activés.
    sms.mockClear();
    await c
      .api()
      .post(`/school/teachers/${teacher.id}/resend`)
      .set(c.as(school))
      .expect(201);
    await c
      .api()
      .post(`/school/students/${student.id}/send-code`)
      .set(c.as(school))
      .expect(201);
    expect(sent()).toEqual([]);
  });

  it('une école centrafricaine : direction et élèves en +236, régions du pays', async () => {
    const admin = await c.token('admin');

    // Une région d'un autre pays est refusée (Estuaire n'existe pas en Centrafrique).
    await c
      .api()
      .post('/admin/organizations')
      .set(c.as(admin))
      .send({
        type: 'École',
        name: 'Collège Bangui',
        country: 'CF',
        province: 'Estuaire',
      })
      .expect(400);

    // Création : la direction reçoit un numéro centrafricain (+236) même saisi au format national.
    const created = (
      await c
        .api()
        .post('/admin/organizations')
        .set(c.as(admin))
        .send({
          type: 'École',
          name: 'Collège Bangui',
          country: 'CF',
          province: 'Bangui',
          level: 'Collège',
          director: { name: 'Jean-Bosco Namkoïssé', phone: '70 12 34 56' },
        })
        .expect(201)
    ).body;
    expect(created.country).toBe('CF');
    expect(created.province).toBe('Bangui');
    expect(created.director.phone).toBe('+23670123456');

    // Activation OTP, mot de passe, connexion : identiques quel que soit le pays.
    const dir = await activate('+236 70 12 34 56');
    await c
      .api()
      .post('/auth/password/set')
      .set(c.as(dir.accessToken))
      .send({ next: 'motdepasse1', confirm: 'motdepasse1' })
      .expect(201);
    // À la connexion, le client envoie l'indicatif du sélecteur pays : un national seul est ambigu entre pays.
    const school = (await login('+236 70 12 34 56', 'motdepasse1').expect(201))
      .body.accessToken as string;

    // Un élève saisi au format national prend l'indicatif de SON école (+236, pas +241).
    const cls = (
      await c
        .api()
        .post('/school/classes')
        .set(c.as(school))
        .send({ level: 'Collège', name: '6ème A', capacity: 40 })
        .expect(201)
    ).body;
    const student = (
      await c
        .api()
        .post('/school/students')
        .set(c.as(school))
        .send({
          lastName: 'Wabendé',
          firstName: 'Grâce',
          phone: '72 34 56 78',
          classId: cls.id,
        })
        .expect(201)
    ).body.student;
    expect(student.phone).toBe('+23672345678');
    const [account] = await dbOf(app)
      .select()
      .from(users)
      .where(eq(users.phone, '+23672345678'));
    expect(account).toBeTruthy();
  });

  it('périmètre pays : partenaire et agent ne voient que les écoles de leur pays', async () => {
    const admin = await c.token('admin');

    // Une région d'un autre pays est refusée à l'invitation d'un partenaire.
    await c
      .api()
      .post('/admin/users/invite')
      .set(c.as(admin))
      .send({
        name: 'Erreur',
        phone: '+236 70 88 11 33',
        role: 'partenaire',
        countries: ['CF'],
        scopes: ['Estuaire'],
      })
      .expect(400);

    // Partenaire centrafricain, périmètre Bangui : il ne voit que les écoles de ce pays/région.
    await c
      .api()
      .post('/admin/users/invite')
      .set(c.as(admin))
      .send({
        name: 'Enseignement catholique — Centrafrique',
        phone: '+236 70 88 11 22',
        role: 'partenaire',
        countries: ['CF'],
        scopes: ['Bangui'],
      })
      .expect(201);
    const partner = await activate('+236 70 88 11 22');
    const body = (
      await c
        .api()
        .get('/partner/provinces?region=Toutes&level=Tous')
        .set(c.as(partner.accessToken))
        .expect(200)
    ).body;
    expect(body.countries).toEqual(['CF']);
    expect(body.rows.map((r: { province: string }) => r.province)).toEqual([
      'Bangui',
    ]);

    // Partenaire transfrontalier (réseau diocésain) : Gabon + Centrafrique dans le même périmètre.
    await c
      .api()
      .post('/admin/users/invite')
      .set(c.as(admin))
      .send({
        name: 'Réseau diocésain CEMAC',
        phone: '+241 07 66 55 44',
        role: 'partenaire',
        countries: ['GA', 'CF'],
        scopes: ['Toutes les provinces'],
      })
      .expect(201);
    const cemac = await activate('+241 07 66 55 44');
    const cross = (
      await c
        .api()
        .get('/partner/provinces?region=Toutes&level=Tous')
        .set(c.as(cemac.accessToken))
        .expect(200)
    ).body;
    expect(cross.countries).toEqual(['GA', 'CF']);
    expect(cross.rows.map((r: { province: string }) => r.province)).toEqual(
      expect.arrayContaining(['Estuaire', 'Bangui']),
    );

    // Réseau hors des pays choisis ou inconnu : refusé.
    await c
      .api()
      .post('/admin/users/invite')
      .set(c.as(admin))
      .send({
        name: 'Réseau hors pays',
        phone: '+241 07 33 22 11',
        role: 'partenaire',
        countries: ['GA'],
        scopes: [],
        networks: ['o10'],
      })
      .expect(400);

    // Périmètre par réseau : le partenaire ne voit que les écoles du Diocèse de Libreville
    // (2 écoles en Estuaire), pas les établissements hors réseau de la même province.
    await c
      .api()
      .post('/admin/users/invite')
      .set(c.as(admin))
      .send({
        name: 'Diocèse de Libreville',
        phone: '+241 07 33 44 99',
        role: 'partenaire',
        countries: ['GA'],
        scopes: [],
        networks: ['o1'],
      })
      .expect(201);
    const diocese = await activate('+241 07 33 44 99');
    const net = (
      await c
        .api()
        .get('/partner/provinces?region=Toutes&level=Tous')
        .set(c.as(diocese.accessToken))
        .expect(200)
    ).body;
    expect(net.rows).toHaveLength(1);
    expect(net.rows[0].province).toBe('Estuaire');
    expect(net.rows[0].schools).toBe(2);

    // Agent gabonais auquel on assigne l'école de Bangui : rien n'est résolu (hors pays).
    await c
      .api()
      .post('/admin/users/invite')
      .set(c.as(admin))
      .send({
        name: 'Agent GA',
        phone: '+241 07 44 55 66',
        role: 'agent',
        countries: ['GA'],
        scopes: ['Collège Émile Gentil'],
      })
      .expect(201);
    const agentGa = await activate('+241 07 44 55 66');
    const gaSchools = (
      await c
        .api()
        .get('/agent/schools')
        .set(c.as(agentGa.accessToken))
        .expect(200)
    ).body;
    expect(gaSchools).toHaveLength(0);

    // Agent centrafricain : la même école est bien dans son périmètre.
    await c
      .api()
      .post('/admin/users/invite')
      .set(c.as(admin))
      .send({
        name: 'Agent CF',
        phone: '+236 70 88 99 00',
        role: 'agent',
        countries: ['CF'],
        scopes: ['Collège Émile Gentil'],
      })
      .expect(201);
    const agentCf = await activate('+236 70 88 99 00');
    const cfSchools = (
      await c
        .api()
        .get('/agent/schools')
        .set(c.as(agentCf.accessToken))
        .expect(200)
    ).body;
    expect(cfSchools.map((s: { name: string }) => s.name)).toEqual([
      'Collège Émile Gentil',
    ]);
  });

  it('l’import CSV crée un compte par élève et signale les numéros déjà pris', async () => {
    const school = await c.token('etablissement');
    const csv = [
      'nom,prénom,téléphone,classe',
      'Ondo,Anne,07 66 00 01,3ème B',
      'Ondo,Luc,07 66 00 02,3ème B',
      'Doublon,Zoé,07 66 00 01,3ème B',
      'Pris,Eva,07 12 34 56,3ème B',
    ].join('\n');
    const res = (
      await c
        .api()
        .post('/school/students/import/confirm')
        .set(c.as(school))
        .send({ csv })
        .expect(201)
    ).body;
    expect(res.imported).toBe(2);
    expect(res.skipped).toBe(2);
    expect(
      res.skippedRows.map((r: { reason: string }) => r.reason).sort(),
    ).toEqual([
      'Numéro déjà utilisé par un autre compte',
      'Numéro en double dans le fichier',
    ]);
    const rows = await dbOf(app)
      .select()
      .from(users)
      .where(eq(users.phone, '+24107660002'));
    expect(rows[0]).toMatchObject({ role: 'eleve', activated: false });
    await activate('07 66 00 02');
  });

  it('un agent invité reçoit un compte limité aux écoles de son périmètre', async () => {
    const admin = await c.token('admin');
    await c
      .api()
      .post('/admin/users/invite')
      .set(c.as(admin))
      .send({
        name: 'Jean Agent',
        phone: '07 77 00 01',
        role: 'agent',
        countries: ['GA'],
        scopes: ['Lycée Léon Mba'],
      })
      .expect(201);
    expect(sent().some((s) => s.phone === '+24107770001')).toBe(true);
    const [u] = await dbOf(app)
      .select()
      .from(users)
      .where(eq(users.phone, '+24107770001'));
    expect(u).toMatchObject({ role: 'agent', activated: false });
    expect(
      await dbOf(app)
        .select()
        .from(userScopes)
        .where(eq(userScopes.userId, u!.id)),
    ).toHaveLength(1);
    expect(
      await dbOf(app)
        .select()
        .from(institutionalUsers)
        .where(eq(institutionalUsers.userId, u!.id)),
    ).toHaveLength(1);
    const agent = await activate('07 77 00 01');
    expect(agent.user.role).toBe('agent');
    expect(
      (
        await c
          .api()
          .get('/agent/schools')
          .set(c.as(agent.accessToken))
          .expect(200)
      ).body,
    ).toHaveLength(1);
    await c
      .api()
      .post('/admin/users/invite')
      .set(c.as(admin))
      .send({
        name: 'Doublon',
        phone: '07 77 00 01',
        role: 'partenaire',
        countries: ['GA'],
        scopes: ['Estuaire'],
      })
      .expect(409);
  });

  it('seule une école a un compte de direction', async () => {
    const admin = await c.token('admin');
    await c
      .api()
      .post('/admin/organizations')
      .set(c.as(admin))
      .send({
        type: 'Diocèse',
        name: 'Diocèse X',
        director: { name: 'A B', phone: '07 88 00 01' },
      })
      .expect(400);
  });
});
