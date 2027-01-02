import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEMO_PASSWORD, DEMO_USERS, SECOND_SCHOOL_DIRECTOR } from '@sge/shared';
import { codeAt, stepOf } from '../src/auth/two-step/totp.js';
import { unseal } from '../src/auth/two-step/two-step-crypto.js';
import { LIMITS } from '../src/common/rate-limiter.js';
import { auditLog, schoolAccess, twoStep, users } from '../src/db/schema.js';
import { client, createApp, createUser, dbOf, reset } from './helpers.js';

const ID = 'u-2step';
const PHONE = '+23675990011';

describe('Connexion en deux étapes', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let token: string;
  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  beforeEach(async () => {
    await reset(app);
    const [direction] = await dbOf(app)
      .select()
      .from(users)
      .where(eq(users.phone, DEMO_USERS.etablissement.phone));
    token = await createUser(app, {
      id: ID,
      phone: PHONE,
      role: 'enseignant',
      schoolId: direction!.schoolId,
    });
  });
  afterAll(() => app.close());

  const post = (path: string, body: object = {}, as = token) =>
    c.api().post(path).set(c.as(as)).send(body);
  /** Code de l'application ; `shift` en intervalles, car un même code ne sert pas deux fois. */
  const code = async (shift: number) => {
    const [row] = await dbOf(app)
      .select()
      .from(twoStep)
      .where(eq(twoStep.userId, ID));
    return codeAt(unseal(row!.secret, ID)!, stepOf(Date.now()) + shift);
  };
  const enable = async (): Promise<string[]> => {
    await post('/me/two-step/setup', { password: DEMO_PASSWORD }).expect(200);
    const res = await post('/me/two-step/confirm', { code: await code(0) });
    expect(res.status).toBe(200);
    return res.body.recoveryCodes;
  };
  const login = () =>
    c
      .api()
      .post('/auth/login')
      .send({ mode: 'password', phone: PHONE, password: DEMO_PASSWORD });
  const second = (challenge: string, value: string) =>
    c.api().post('/auth/two-step').send({ challenge, code: value });

  it('demande le mot de passe, et rien ne change avant le premier code', async () => {
    await post('/me/two-step/setup', { password: 'faux' }).expect(400);
    const { body } = await post('/me/two-step/setup', {
      password: DEMO_PASSWORD,
    }).expect(200);
    expect(body.uri).toContain(`secret=${body.secret}`);
    await post('/me/two-step/confirm', { code: '000000' }).expect(400);
    expect((await login().expect(201)).body.accessToken).toBeTruthy();
  });

  it('le mot de passe seul n’ouvre plus le compte', async () => {
    expect(await enable()).toHaveLength(10);
    const { body } = await login().expect(201);
    expect(Object.keys(body).sort()).toEqual(['challenge', 'twoStepRequired']);
    // La preuve de première étape n'est pas un jeton d'accès, et un jeton d'accès n'est pas une preuve.
    await c.api().get('/auth/me').set(c.as(body.challenge)).expect(401);
    await second(token, await code(1)).expect(401);
    const used = await code(1);
    const session = await second(body.challenge, used).expect(201);
    expect(session.body.user.id).toBe(ID);
    // Le même code ne sert pas deux fois.
    await second(body.challenge, used).expect(401);
    await post('/me/two-step/setup', { password: DEMO_PASSWORD }).expect(409);
  });

  it('le code SMS ne contourne pas la deuxième étape', async () => {
    await enable();
    await c.api().post('/auth/login').send({ mode: 'otp', phone: PHONE });
    const { body } = await c
      .api()
      .post('/auth/otp/verify')
      .send({ phone: PHONE, code: '123456' })
      .expect(201);
    expect(body.twoStepRequired).toBe(true);
    expect(body.accessToken).toBeUndefined();
  });

  it('un compte désactivé entre les deux étapes ne s’ouvre pas', async () => {
    await enable();
    const { challenge } = (await login().expect(201)).body;
    await dbOf(app)
      .update(users)
      .set({ disabledAt: new Date() })
      .where(eq(users.id, ID));
    await second(challenge, await code(1)).expect(401);
  });

  it('un code de secours sert une fois, même deux fois en même temps', async () => {
    const [first] = await enable();
    const { challenge } = (await login()).body;
    const results = await Promise.all([
      second(challenge, first!),
      second(challenge, first!),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 401]);
    const status = await c.api().get('/me/two-step').set(c.as(token));
    expect(status.body).toMatchObject({ enabled: true, recoveryCodesLeft: 9 });
    const log = await dbOf(app)
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'auth.two_step.recovery'));
    expect(log).toHaveLength(1);
  });

  it('bloque après trop d’essais, bon code compris', async () => {
    await enable();
    const { challenge } = (await login()).body;
    for (let i = 0; i < LIMITS.twoStep.max; i++)
      await second(challenge, 'AAAAA-AAAAA').expect(401);
    await second(challenge, await code(1)).expect(429);
  });

  it('se désactive avec un code, et de nouveaux codes remplacent les anciens', async () => {
    const [old, other] = await enable();
    const renewed = await post('/me/two-step/recovery-codes', {
      code: old,
    }).expect(200);
    await post('/me/two-step/disable', { code: other }).expect(400);
    await post('/me/two-step/disable', {
      code: renewed.body.recoveryCodes[0],
    }).expect(200);
    expect((await login()).body.accessToken).toBeTruthy();
  });

  it('la direction débloque un compte de son école, et lui seul', async () => {
    await enable();
    const direction = await c.token('etablissement');
    const list = await c
      .api()
      .get('/two-step-accounts')
      .set(c.as(direction))
      .expect(200);
    expect(list.body.map((a: { id: string }) => a.id)).toEqual([ID]);
    // L'autre école ne le voit pas et ne peut pas le débloquer.
    const other = await c.api().post('/auth/login').send({
      mode: 'password',
      phone: SECOND_SCHOOL_DIRECTOR.phone,
      password: DEMO_PASSWORD,
    });
    const foreign = other.body.accessToken as string;
    const seen = await c.api().get('/two-step-accounts').set(c.as(foreign));
    expect(seen.body).toEqual([]);
    await post('/two-step-accounts/u-2step/reset', {}, foreign).expect(404);
    await post('/two-step-accounts/u-2step/reset').expect(403);
    await post('/two-step-accounts/u-2step/reset', {}, direction).expect(200);
    expect((await login()).body.accessToken).toBeTruthy();
  });

  it('un accès limité de l’école règle le sien mais ne débloque personne', async () => {
    const direction = DEMO_USERS.etablissement;
    const [me] = await dbOf(app)
      .select()
      .from(users)
      .where(eq(users.phone, direction.phone));
    const limited = await createUser(app, {
      id: 'u-rh',
      phone: '+23670665544',
      role: 'etablissement',
      schoolId: me!.schoolId,
    });
    await dbOf(app)
      .insert(schoolAccess)
      .values({
        userId: 'u-rh',
        schoolId: me!.schoolId!,
        profile: 'Responsable RH',
        permissions: ['staff.read'],
      });
    await c.api().get('/me/two-step').set(c.as(limited)).expect(200);
    await c.api().get('/two-step-accounts').set(c.as(limited)).expect(403);
  });
});
