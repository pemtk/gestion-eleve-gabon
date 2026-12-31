import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { eq } from 'drizzle-orm';
import { deflateSync } from 'node:zlib';
import {
  brandingSchema,
  DEMO_SCHOOL_ID,
  SECOND_SCHOOL_ID,
  todayIso,
  type SchoolBranding,
} from '@sge/shared';
import { files, schoolAccess } from '../src/db/schema.js';
import { client, createApp, createUser, dbOf, reset } from './helpers.js';

/** PNG d'un seul pixel, entrelacé ou non (les sommes de contrôle ne sont pas relues). */
function png(interlaced = false): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const size = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    return Buffer.concat([size, Buffer.from(type), data, Buffer.alloc(4)]);
  };
  const header = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, +interlaced]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.from([0, 200, 100, 50]))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** L'école remplace l'identité de Scovia : nom, couleur, logo, page de connexion et documents. */
describe('Identité de l’école (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let school: string;

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    await reset(app);
    school = await c.token('etablissement');
  });

  const get = (path: string, token?: string) => {
    const request = c.api().get(path);
    return token ? request.set(c.as(token)) : request;
  };
  const save = (body: Partial<SchoolBranding>, token = school) =>
    c
      .api()
      .put('/school/branding')
      .set(c.as(token))
      .send({ ...brandingSchema.parse({}), ...body });
  const upload = async (body = png(), token = school) =>
    (
      (
        await c
          .api()
          .post('/files')
          .set(c.as(token))
          .field('kind', 'branding')
          .attach('file', body, 'logo.png')
          .expect(201)
      ).body as { id: string }
    ).id;

  it('montre le logo et la couleur à l’école, et la signature à la direction seule', async () => {
    expect((await get('/me/branding', school).expect(200)).body).toEqual({
      name: 'Lycée Léon Mba',
      palette: 'dore',
      logo: null,
    });
    const [logo, signature] = [await upload(), await upload()];
    await save({
      officialName: 'Lycée d’État Léon Mba',
      palette: 'bleu',
      logo,
      signature,
    }).expect(200);
    const teacher = await c.token('enseignant');
    expect((await get('/me/branding', teacher).expect(200)).body).toEqual({
      name: 'Lycée d’État Léon Mba',
      palette: 'bleu',
      logo,
    });
    await get(`/files/${logo}`, teacher).expect(200);
    await get(`/files/${signature}`, teacher).expect(404);
    await get(`/files/${signature}`, school).expect(200);
    await get('/school/branding', teacher).expect(403);

    // Remplacer une image efface l'ancienne ; garder la même ne change rien.
    const next = await upload();
    await save({ logo: next, signature }).expect(200);
    await save({ logo: next, signature }).expect(200);
    expect(
      await dbOf(app).select().from(files).where(eq(files.id, logo)),
    ).toEqual([]);
    await get(`/files/${next}`, teacher).expect(200);
  });

  it('n’expose publiquement que l’école qui a choisi son adresse, sans ses coordonnées', async () => {
    const [logo, signature] = [await upload(), await upload()];
    await save({
      phone: '+24107000001',
      taxId: 'NIF 1',
      logo,
      signature,
    }).expect(200);
    await get('/public/branding/leon-mba').expect(404);
    await save({ slug: 'leon-mba', taxId: 'NIF 1', logo, signature }).expect(
      200,
    );
    expect((await get('/public/branding/Leon-Mba').expect(200)).body).toEqual({
      name: 'Lycée Léon Mba',
      palette: 'dore',
      slug: 'leon-mba',
      logo,
      banner: null,
    });
    const image = await get('/public/branding/leon-mba/logo').expect(200);
    expect(image.headers['content-type']).toBe('image/png');
    for (const path of ['banner', 'signature'])
      await get(`/public/branding/leon-mba/${path}`).expect(404);
    const other = await createUser(app, {
      id: 'u-dir-b',
      phone: '+24106000098',
      role: 'etablissement',
      schoolId: SECOND_SCHOOL_ID,
    });
    await save({ slug: 'leon-mba' }, other).expect(409);
  });

  it('refuse une image qui ne pourrait pas être imprimée, et le fichier d’un autre', async () => {
    await save({ logo: await upload(png(true)) }).expect(400);
    const other = await createUser(app, {
      id: 'u-dir-b',
      phone: '+24106000098',
      role: 'etablissement',
      schoolId: SECOND_SCHOOL_ID,
    });
    await save({ logo: await upload(png(), other) }).expect(404);
    await save({ palette: 'rose' as 'bleu' }).expect(400);
  });

  it('dessine les documents avec cette identité, et réserve le réglage à la direction', async () => {
    await save({
      logo: await upload(),
      signature: await upload(),
      address: 'Avenue de Cointet',
      signatoryName: 'Pauline Essono',
      footer: 'Établissement agréé',
      palette: 'vert',
    }).expect(200);
    const month = todayIso().slice(0, 7);
    for (const path of [
      '/school/branding/sample.pdf',
      `/school/staff-reports/effectifs/pdf?from=${month}&to=${month}`,
    ]) {
      const file = await get(path, school).expect(200);
      expect(file.headers['content-type']).toBe('application/pdf');
      expect((file.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    }
    const limited = await createUser(app, {
      id: 'u-rh',
      phone: '+24170000300',
      role: 'etablissement',
      schoolId: DEMO_SCHOOL_ID,
    });
    await dbOf(app)
      .insert(schoolAccess)
      .values({
        userId: 'u-rh',
        schoolId: DEMO_SCHOOL_ID,
        profile: 'Responsable RH',
        permissions: ['staff.read'],
      });
    await get('/school/branding', limited).expect(403);
    await save({}, limited).expect(403);
    await get('/me/branding', limited).expect(200);
  });
});
