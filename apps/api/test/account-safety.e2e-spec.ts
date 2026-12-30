import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LIMITS } from '../src/common/rate-limiter.js';
import { auditLog, students } from '../src/db/schema.js';
import { client, createApp, createUser, dbOf, reset } from './helpers.js';

const PHONE = '+23670112233';
const signup = (password: string, firstName = 'Rose') => ({
  firstName,
  lastName: 'Mba',
  phone: PHONE,
  password,
});

describe('Protection des comptes et des codes parents', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  beforeEach(() => reset(app));
  afterAll(() => app.close());

  const start = async (body: ReturnType<typeof signup>) =>
    (await c.api().post('/auth/signup').send(body).expect(201)).body
      .signupToken as string;
  const verify = (signupToken?: string) =>
    c
      .api()
      .post('/auth/otp/verify')
      .send({ phone: PHONE, code: '123456', signupToken });
  const login = (password: string) =>
    c
      .api()
      .post('/auth/login')
      .send({ mode: 'password', phone: PHONE, password });
  const link = (token: string, code: string) =>
    c
      .api()
      .post('/me/parent/children/link')
      .set(c.as(token))
      .send({ mode: 'code', code, relation: 'tuteur' });
  const parent = () =>
    createUser(app, {
      id: 'u-inconnu',
      phone: '+23670998877',
      role: 'parent',
      schoolId: null,
    });

  it('le mot de passe choisi par un tiers n’ouvre jamais le compte du vrai titulaire', async () => {
    const mine = await start(signup('monmotdepasse1'));
    await start(signup('attaquant123', 'Pirate')); // après, avec le même numéro
    const session = await verify(mine).expect(201);
    expect(session.body.user.name).toBe('Rose Mba');
    await login('attaquant123').expect(401);
    await login('monmotdepasse1').expect(201);
  });

  it('sans le jeton de l’inscription, le code SMS seul ne crée pas de compte', async () => {
    await start(signup('attaquant123', 'Pirate'));
    await verify().expect(401);
    await login('attaquant123').expect(401);
  });

  it('une inscription non validée n’empêche pas l’école de créer l’élève', async () => {
    const pending = await start(signup('attaquant123', 'Pirate'));
    const ecole = await c.token('etablissement');
    await c
      .api()
      .post('/school/students')
      .set(c.as(ecole))
      .send({ firstName: 'Ruth', lastName: 'M', phone: PHONE, classId: '3b' })
      .expect(201);
    // Le compte de l'école est gardé, sans le mot de passe de l'inscription.
    const session = await verify(pending).expect(201);
    expect(session.body.user.role).toBe('eleve');
    await login('attaquant123').expect(401);
  });

  it('bloque un compte qui essaie des codes parents, même en parallèle', async () => {
    const token = await parent();
    const tries = await Promise.all(
      Array.from({ length: LIMITS.linkCodeUser.max + 5 }, (_, i) =>
        link(token, String(90000000 + i)),
      ),
    );
    expect(tries.filter((r) => r.status === 404).length).toBeLessThanOrEqual(
      LIMITS.linkCodeUser.max,
    );
    await link(token, '21953026').expect(429); // même le bon code
  });

  it('refuse un code à 6 chiffres', async () => {
    await link(await parent(), '219530').expect(400);
  });

  it('un code expiré attend l’accord de l’école, sans demande en double', async () => {
    const token = await parent();
    await dbOf(app)
      .update(students)
      .set({ codeExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(students.code, '21953026'));
    const res = await link(token, '21953026').expect(201);
    expect(res.body.status).toBe('pending');
    await link(token, '21953026').expect(201);
    const ecole = await c.token('etablissement');
    const requests = (
      await c.api().get('/school/link-requests').set(c.as(ecole)).expect(200)
    ).body as { meta: string }[];
    expect(requests.filter((r) => r.meta === 'Code expiré')).toHaveLength(1);
  });

  it('trace chaque rattachement pour l’école de l’élève', async () => {
    await link(await parent(), '21953026').expect(201);
    const [entry] = await dbOf(app)
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'student.parent.link'));
    expect(entry).toMatchObject({ schoolId: 'o2', userId: 'u-inconnu' });
  });
});
