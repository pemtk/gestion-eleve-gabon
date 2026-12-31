import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { eq } from 'drizzle-orm';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DEMO_SCHOOL_ID,
  SECOND_SCHOOL_ID,
  type InstallationView,
  type LicenseInput,
  type LicenseRegister,
  type NavItem,
} from '@sge/shared';
import { installation, users } from '../src/db/schema.js';
import { readPrivateKey, signLicense } from '../src/licensing/license-code.js';
import { client, createApp, createUser, dbOf, reset } from './helpers.js';

const pair = () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return {
    secret: privateKey
      .export({ format: 'der', type: 'pkcs8' })
      .toString('base64'),
    open: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'),
  };
};
const publisher = pair();
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const conditions = (change: Partial<LicenseInput> = {}): LicenseInput => ({
  client: 'Lycée Léon Mba',
  installationId: randomUUID(),
  startsAt: day(-1),
  expiresAt: day(365),
  graceDays: 10,
  maxUsers: null,
  modules: ['personnel', 'paie', 'recrutement'],
  maxVersion: null,
  ...change,
});
const ENV = [
  'LICENSE_PRIVATE_KEY',
  'LICENSE_PUBLIC_KEY',
  'SMS_DELIVERY',
  'STATUS_DIR',
];
const clearEnv = () => ENV.forEach((name) => delete process.env[name]);

describe('Registre des licences de l’éditeur (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let admin: string;

  beforeAll(async () => {
    clearEnv();
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  afterEach(clearEnv);
  beforeEach(async () => {
    await reset(app);
    admin = await c.token('admin');
  });
  const get = (path: string, token = admin) =>
    c.api().get(path).set(c.as(token));
  const post = (path: string, body: object, token = admin) =>
    c.api().post(path).set(c.as(token)).send(body);
  const register = async () =>
    (await get('/admin/licenses').expect(200)).body as LicenseRegister;

  it('émet, remplace, suspend et révoque une licence', async () => {
    expect(await register()).toEqual({ ready: false, licenses: [] });
    await post('/admin/licenses', conditions()).expect(409);
    process.env.LICENSE_PRIVATE_KEY = publisher.secret;

    const input = conditions();
    await post('/admin/licenses', input).expect(201);
    const { id } = (
      await post('/admin/licenses', { ...input, expiresAt: day(700) }).expect(
        201,
      )
    ).body as { id: string };
    const { ready, licenses } = await register();
    expect(ready).toBe(true);
    expect(licenses.map(({ status }) => status)).toEqual([
      'Active',
      'Remplacée',
    ]);
    expect(licenses[0]!.code).toMatch(/^SCOVIA1\./);

    const decide = (decision: string) =>
      post(`/admin/licenses/${id}/decision`, { decision });
    await decide('Suspendue').expect(201);
    expect((await register()).licenses[0]).toMatchObject({
      status: 'Suspendue',
      code: null,
    });
    await decide('Active').expect(201);
    await decide('Révoquée').expect(201);
    await decide('Active').expect(409);
  });

  it('reste réservé à l’administrateur, et ne limite rien sur la plateforme hébergée', async () => {
    const school = await c.token('etablissement');
    await get('/admin/licenses', school).expect(403);
    await post('/admin/licenses', conditions(), school).expect(403);
    await get('/admin/installation').expect(404);
    await get('/activation-codes', school).expect(404);
    await post('/activation-codes/u-ens', {}, school).expect(404);
    expect((await get('/license/notice', school).expect(200)).body).toEqual({
      message: null,
      readOnly: false,
    });
    const pages = ((await get('/nav').expect(200)).body as NavItem[]).map(
      ({ to }) => to,
    );
    expect(pages).toContain('/admin/licences');
    expect(pages).not.toContain('/admin/installation');
    expect(pages).not.toContain('/admin/codes');
  });
});

describe('Installation locale sous licence (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let admin: string;
  let school: string;
  let installationId: string;

  beforeAll(async () => {
    clearEnv();
    process.env.LICENSE_PUBLIC_KEY = publisher.open;
    process.env.SMS_DELIVERY = 'manual';
    process.env.STATUS_DIR = await mkdtemp(join(tmpdir(), 'scovia-etat-'));
    app = await createApp();
    c = client(app);
  });
  afterAll(async () => {
    clearEnv();
    await app.close();
  });
  const get = (path: string, token: string) =>
    c.api().get(path).set(c.as(token));
  const post = (path: string, token: string, body: object = {}) =>
    c.api().post(path).set(c.as(token)).send(body);
  const view = async () =>
    (await get('/admin/installation', admin).expect(200))
      .body as InstallationView;
  beforeEach(async () => {
    await reset(app);
    [admin, school] = [await c.token('admin'), await c.token('etablissement')];
    ({ installationId } = await view());
  });

  let sequence = 0;
  const license = (change: Partial<LicenseInput> = {}, secret?: string) =>
    signLicense(
      {
        ...conditions({ installationId, ...change }),
        v: 1,
        id: randomUUID(),
        issuedAt: new Date(Date.now() + ++sequence).toISOString(),
      },
      readPrivateKey(secret ?? publisher.secret),
    );
  const install = (code: string) =>
    post('/admin/installation/license', admin, { code });
  const campus = (name: string) =>
    post('/school/campuses', school, { name, city: '' });
  const pagesOf = async (token: string) =>
    ((await get('/nav', token).expect(200)).body as NavItem[]).map(
      ({ to }) => to,
    );

  it('sans licence : tout se lit, rien ne s’enregistre, sauf la licence', async () => {
    expect(await view()).toMatchObject({
      license: null,
      state: { status: 'Absente', writable: false },
    });
    await get('/school/staff', school).expect(200);
    const refused = await campus('Site nord').expect(403);
    expect(refused.body.code).toBe('LICENSE_READ_ONLY');
    expect((await get('/license/notice', school)).body.readOnly).toBe(true);
    await install(license()).expect(201);
    await campus('Site nord').expect(201);
    expect((await get('/license/notice', school)).body).toEqual({
      message: null,
      readOnly: false,
    });
    await get('/admin/licenses', admin).expect(404);
    expect(await pagesOf(school)).not.toContain('/ecole/abonnement');
  });

  it('refuse une licence modifiée, d’une autre clé, d’une autre installation ou plus ancienne', async () => {
    const good = license();
    const [prefix, , signature] = good.split('.');
    const forged = Buffer.from('{"v":1}').toString('base64url');
    await install(`${prefix}.${forged}.${signature}`).expect(400);
    await install(license({}, pair().secret)).expect(400);
    await install(license({ installationId: randomUUID() })).expect(400);
    await install('bonjour').expect(400);
    await post('/admin/installation/license', school, { code: good }).expect(
      403,
    );
    await install(license()).expect(201);
    await install(good).expect(409);
  });

  it('après le délai de grâce, revient à la consultation, même si l’horloge recule', async () => {
    await install(license({ startsAt: day(-60), expiresAt: day(-5) })).expect(
      201,
    );
    expect((await view()).state.status).toBe('À renouveler');
    expect((await get('/license/notice', school)).body.message).toContain(
      'Encore 5 jours',
    );
    await campus('Site nord').expect(201);

    // Le serveur a déjà vu une date plus avancée : l'horloge a été reculée depuis.
    await dbOf(app)
      .update(installation)
      .set({ lastSeenAt: new Date(Date.now() + 8 * 86_400_000) });
    expect((await view()).state.status).toBe('Expirée');
    await campus('Autre').expect(403);
    await get('/school/staff', school).expect(200);
    await install(license()).expect(201);
    expect((await view()).state.status).toBe('Active');
  });

  it('n’ouvre que les modules compris', async () => {
    await install(license({ modules: ['personnel'] })).expect(201);
    const pages = await pagesOf(school);
    expect(pages).toContain('/ecole/personnel');
    expect(pages).not.toContain('/ecole/paie');
    const refused = await post('/school/payroll-periods', school, {
      month: '2026-01',
    }).expect(403);
    expect(refused.body.code).toBe('LICENSE_MODULE');
    await campus('Site nord').expect(201);
  });

  it('limite le nombre d’utilisateurs, sans compter les élèves ; un accès retiré libère une place', async () => {
    const { usedSeats } = await view();
    await install(license({ maxUsers: usedSeats + 1 })).expect(201);
    const invite = (phone: string) =>
      post('/school/accesses', school, {
        name: 'Aline Koumba',
        phone,
        profile: 'Censeur',
        permissions: ['studies'],
        campusId: null,
      });
    const { id } = (await invite('+24170000401').expect(201)).body as {
      id: string;
    };
    await invite('+24170000402').expect(409);
    const { body: classes } = await get('/school/classes', school).expect(200);
    await post('/school/students', school, {
      firstName: 'Ruth',
      lastName: 'Mboumba',
      phone: '+24170000403',
      classId: classes[0].id,
    }).expect(201);
    await post(`/school/accesses/${id}/revoke`, school).expect(201);
    await invite('+24170000402').expect(201);
    await post(`/school/accesses/${id}/restore`, school).expect(409);
  });

  it('remet un code en main propre, que demander un code ne remplace pas', async () => {
    await dbOf(app).insert(users).values({
      id: 'u-new',
      phone: '+24170000500',
      name: 'Nadège Obame',
      initials: 'NO',
      role: 'enseignant',
      schoolId: DEMO_SCHOOL_ID,
    });
    const { body: found } = await get(
      '/activation-codes?q=nad%C3%A8ge',
      school,
    ).expect(200);
    expect(found).toHaveLength(1);
    const { code } = (await post('/activation-codes/u-new', school).expect(201))
      .body as { code: string };
    const login = await c
      .api()
      .post('/auth/login')
      .send({ mode: 'otp', phone: '+24170000500' })
      .expect(201);
    expect(login.body).toMatchObject({ otpRequired: true, manual: true });
    await c
      .api()
      .post('/auth/otp/verify')
      .send({ phone: '+24170000500', code })
      .expect(201);
    const [account] = await dbOf(app)
      .select()
      .from(users)
      .where(eq(users.id, 'u-new'));
    expect(account!.activated).toBe(true);

    // Ni pour une autre école, ni pour soi, ni pour un administrateur, ni par un enseignant.
    const other = await createUser(app, {
      id: 'u-dir-b',
      phone: '+24106000098',
      role: 'etablissement',
      schoolId: SECOND_SCHOOL_ID,
    });
    await post('/activation-codes/u-new', other).expect(404);
    await post('/activation-codes/u-dir-b', other).expect(404);
    expect(
      (await get('/activation-codes?q=nad%C3%A8ge', other).expect(200)).body,
    ).toEqual([]);
    const [boss] = await dbOf(app)
      .select()
      .from(users)
      .where(eq(users.role, 'admin'));
    await post(`/activation-codes/${boss!.id}`, school).expect(404);
    await post('/activation-codes/u-new', await c.token('enseignant')).expect(
      403,
    );
  });

  it('montre la dernière sauvegarde écrite par le serveur', async () => {
    expect((await view()).backup).toBeNull();
    const report = {
      at: new Date().toISOString(),
      ok: true,
      second: 'faite',
      message: '',
    };
    await writeFile(
      join(process.env.STATUS_DIR!, 'sauvegarde.json'),
      JSON.stringify(report),
    );
    expect((await view()).backup).toEqual(report);
  });
});
