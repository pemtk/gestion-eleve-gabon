import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import { DEMO_USERS } from '@sge/shared';
import { vi } from 'vitest';
import { SmsGateway } from '../src/sms/sms.gateway.js';
import { classes, students, teachers } from '../src/db/schema.js';
import { client, createApp, dbOf, reset } from './helpers.js';

/** Envoi réel des SMS, avec un faux opérateur à la place de l'API de D7 : ce que voient les écoles et les familles quand il accepte, puis quand il tombe en panne. */
describe('SMS par un opérateur (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let operator: { down: boolean; sent: { to: string; text: string }[] };

  beforeEach(async () => {
    operator = { down: false, sent: [] };
    vi.stubEnv('SMS_PROVIDER', 'd7');
    vi.stubEnv('D7_API_TOKEN', 'jeton');
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      if (operator.down) return new Response('{}', { status: 402 });
      const [message] = (
        JSON.parse(init.body) as {
          messages: { recipients: string[]; content: string }[];
        }
      ).messages;
      operator.sent.push({
        to: message!.recipients[0]!,
        text: message!.content,
      });
      return new Response('{"status":"accepted"}', { status: 200 });
    });
    app = await createApp(); // une application par test : la panne mémorisée ne déborde pas sur le suivant
    c = client(app);
    await reset(app);
  });
  afterEach(async () => {
    await app.close();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  const requestCode = (phone: string) =>
    c.api().post('/auth/otp/request').send({ phone });
  const inviteTeacher = (token: string) =>
    c
      .api()
      .post('/school/teachers/invite')
      .set(c.as(token))
      .send({ name: 'Paul Zowa', phone: '+236 70 11 22 33' })
      .expect(201);

  it('le code part en un seul SMS, au format international', async () => {
    await requestCode(DEMO_USERS.parent.phone).expect(201);
    await vi.waitFor(() => expect(operator.sent).toHaveLength(1));
    expect(operator.sent[0]!.to).toMatch(/^\+241\d+$/);
    expect(operator.sent[0]!.text).toContain('123456');
    expect(operator.sent[0]!.text.length).toBeLessThanOrEqual(160);
  });

  it('opérateur en panne : l’inscription le dit, puis toute demande est refusée, compte ou non', async () => {
    operator.down = true;
    const signup = await c
      .api()
      .post('/auth/signup')
      .send({
        firstName: 'Awa',
        lastName: 'Koyt',
        phone: '+236 72 41 52 63',
        password: 'Bangui2026',
      })
      .expect(503);
    expect(signup.body.code).toBe('SMS_UNAVAILABLE');
    const known = await requestCode(DEMO_USERS.parent.phone).expect(503);
    const unknown = await requestCode('+236 70 99 99 99').expect(503);
    expect(unknown.body).toEqual(known.body);
  });

  it('refuse un numéro hors des pays couverts sans rien envoyer', async () => {
    await requestCode('+44 7700 900123').expect(400);
    expect(operator.sent).toEqual([]);
  });

  it('un enseignant : « non envoyée » en cas de panne, puis « Activé » une fois son code saisi', async () => {
    const school = await c.token('etablissement');
    operator.down = true;
    const { body } = await inviteTeacher(school);
    expect(body).toMatchObject({
      smsSent: false,
      status: 'Invitation non envoyée',
    });

    const statusOf = async () =>
      (
        await dbOf(app).select().from(teachers).where(eq(teachers.id, body.id))
      )[0]!.status;
    expect(await statusOf()).toBe('Invitation non envoyée');

    // Le titulaire active son compte malgré tout : la fiche suit.
    operator.down = false;
    Reflect.set(app.get(SmsGateway), 'outageUntil', 0); // la minute d'attente est écoulée
    await requestCode('+236 70 11 22 33').expect(201);
    await c
      .api()
      .post('/auth/otp/verify')
      .send({ phone: '+236 70 11 22 33', code: '123456' })
      .expect(201);
    expect(await statusOf()).toBe('Activé');
  });

  it('import : chaque fiche indique si son SMS est parti', async () => {
    const school = await c.token('etablissement');
    const [cls] = await dbOf(app)
      .select()
      .from(classes)
      .where(eq(classes.name, '3ème B'));
    expect(cls).toBeDefined();
    const importStudents = (rows: string[]) =>
      c
        .api()
        .post('/school/students/import/confirm')
        .set(c.as(school))
        .send({ csv: ['nom,prénom,téléphone,classe', ...rows].join('\n') })
        .expect(201);
    const smsSent = async (phone: string) =>
      (
        await dbOf(app).select().from(students).where(eq(students.phone, phone))
      )[0]?.smsSent;

    await importStudents([
      'Ndoma,Anne,+236 70 66 00 01,3ème B',
      'Ndoma,Luc,+236 70 66 00 02,3ème B',
    ]);
    await vi.waitFor(async () =>
      expect(await smsSent('+23670660002')).toBe(true),
    );
    expect(await smsSent('+23670660001')).toBe(true);

    operator.down = true;
    await importStudents(['Ndoma,Eve,+236 70 66 00 03,3ème B']);
    expect(await smsSent('+23670660003')).toBe(false);
  });
});
