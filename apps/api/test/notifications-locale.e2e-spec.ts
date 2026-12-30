import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { App } from 'supertest/types.js';
import { DEMO_USERS } from '@sge/shared';
import { users } from '../src/db/schema.js';
import { client, createApp, dbOf, reset } from './helpers.js';

/**
 * Notifications bilingues : le texte est rendu dans la langue du destinataire
 * (`users.locale` — « fr » ou « sg ») et le modèle (`kind`) est conservé pour la lecture vocale.
 */
describe('Notifications localisées (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(() => reset(app));

  /** Marque Aïcha absente aujourd'hui puis lit les notifications du parent de démonstration. */
  async function absenceNoticeOf(parentToken: string) {
    const prof = await c.token('enseignant');
    const today = new Date().toISOString().slice(0, 10);
    await c
      .api()
      .post('/me/teacher/attendance')
      .set(c.as(prof))
      .send({
        classId: '3b',
        date: today,
        entries: [{ studentId: 's1', status: 'A' }],
      })
      .expect(201);
    const { body } = await c
      .api()
      .get('/notifications')
      .set(c.as(parentToken))
      .expect(200);
    return (body as { kind: string | null; text: string }[]).find(
      (n) => n.kind === 'absence',
    );
  }

  it('rend le texte en français par défaut et conserve le modèle', async () => {
    const parent = await c.token('parent');
    const notice = await absenceNoticeOf(parent);
    expect(notice).toBeDefined();
    expect(notice!.text).toContain('absent');
  });

  it('rend le texte en sango quand le parent préfère « sg »', async () => {
    await dbOf(app)
      .update(users)
      .set({ locale: 'sg' })
      .where(eq(users.id, DEMO_USERS.parent.id));
    const parent = await c.token('parent');
    const notice = await absenceNoticeOf(parent);
    expect(notice).toBeDefined();
    expect(notice!.text).toContain('ekole');
    expect(notice!.text).toContain('ape');
  });

  it('la préférence de langue se lit et se modifie par le profil', async () => {
    const parent = await c.token('parent');
    await c
      .api()
      .put('/me/locale')
      .set(c.as(parent))
      .send({ locale: 'sg' })
      .expect(200);
    const { body } = await c
      .api()
      .get('/me/profile')
      .set(c.as(parent))
      .expect(200);
    expect(body.locale).toBe('sg');
    await c
      .api()
      .put('/me/locale')
      .set(c.as(parent))
      .send({ locale: 'es' })
      .expect(400);
  });
});
