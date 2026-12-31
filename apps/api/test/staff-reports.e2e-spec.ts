import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types.js';
import { strFromU8, unzipSync } from 'fflate';
import {
  DEMO_SCHOOL_ID,
  STAFF_REPORT_KINDS,
  sumMoney,
  todayIso,
  type SchoolPermission,
  type StaffReport,
} from '@sge/shared';
import { schoolAccess, staffContracts } from '../src/db/schema.js';
import { client, createApp, createUser, dbOf, reset } from './helpers.js';

const month = todayIso().slice(0, 7);
const period = `from=${month}&to=${month}`;

/** Rapports du personnel : mêmes chiffres à l'écran et en fichier, chacun selon ses droits. */
describe('Rapports du personnel (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let c: ReturnType<typeof client>;
  let a: string;

  beforeAll(async () => {
    app = await createApp();
    c = client(app);
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    await reset(app);
    a = await c.token('etablissement');
    await dbOf(app)
      .update(staffContracts)
      .set({ startDate: '2025-01-01', endDate: null });
  });

  const get = (path: string, token = a) =>
    c.api().get(`/school/staff-reports/${path}`).set(c.as(token));
  const report = async (kind: string, query = period) =>
    (await get(`${kind}?${query}`).expect(200)).body as StaffReport;
  const post = (path: string, body: object = {}) =>
    c.api().post(`/school/${path}`).set(c.as(a)).send(body).expect(201);

  it('calcule chaque rapport, avec autant de cellules que de colonnes', async () => {
    for (const kind of STAFF_REPORT_KINDS) {
      const result = await report(kind);
      expect(result.columns.length).toBeGreaterThan(1);
      for (const row of [...result.rows, result.totals ?? []])
        if (row.length) expect(row).toHaveLength(result.columns.length);
    }
    const staff = await report('effectifs');
    expect(staff.totals?.at(-1)).toBe(4);
    const annex = await report('effectifs', `${period}&campusId=demo-campus-2`);
    expect(annex.totals?.at(-1)).toBe(1);
    expect(annex.scope).toContain('Annexe');
    expect(
      (await report('contrats', `${period}&category=Surveillant`)).rows,
    ).toHaveLength(1);
  });

  it('ne compte dans la masse salariale que les paies validées, au centime près', async () => {
    const { id } = (await post('payroll-periods', { month })).body as {
      id: string;
    };
    expect((await report('masse-salariale')).rows).toEqual([]);
    await post(`payroll-periods/${id}/validate`);
    const [row] = (await report('masse-salariale')).rows;
    const history = await report('remunerations');
    expect(row?.[3]).toBe(sumMoney(history.rows.map((line) => `${line[4]}`)));
    expect(history.totals?.[4]).toBe(row?.[3]);
  });

  it('produit un PDF, un vrai classeur Excel et un CSV', async () => {
    const pdf = await get(`contrats/pdf?${period}`).expect(200);
    expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');
    const xlsx = await get(`contrats/xlsx?${period}`)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    const sheet = strFromU8(
      unzipSync(xlsx.body as Buffer)['xl/worksheets/sheet1.xml']!,
    );
    expect(sheet).toContain('Moussavou Claire');
    const csv = await get(`contrats/csv?${period}`).expect(200);
    expect(csv.text).toContain('Matricule;Nom;Fonction');
    await get(`contrats/docx?${period}`).expect(400);
    await get(`inconnu?${period}`).expect(400);
    await get(`presences?from=2026-05&to=2026-01`).expect(400);
    await get(`presences?from=2020-01&to=2026-01`).expect(400);
  });

  it('demande pour chaque rapport son propre droit', async () => {
    const access = async (n: number, permissions: SchoolPermission[]) => {
      const token = await createUser(app, {
        id: `u-report-${n}`,
        phone: `+2417000020${n}`,
        role: 'etablissement',
        schoolId: DEMO_SCHOOL_ID,
      });
      await dbOf(app)
        .insert(schoolAccess)
        .values({
          userId: `u-report-${n}`,
          schoolId: DEMO_SCHOOL_ID,
          profile: 'Responsable RH',
          permissions,
          campusId: n === 2 ? 'demo-campus-2' : null,
        });
      return token;
    };
    const reader = await access(1, ['staff.read']);
    await get(`effectifs?${period}`, reader).expect(200);
    for (const kind of [
      'masse-salariale',
      'remunerations',
      'avances',
      'conges',
    ])
      await get(`${kind}?${period}`, reader).expect(403);
    const campus = await access(2, ['staff.read']);
    const seen = (await get(`contrats?${period}`, campus).expect(200))
      .body as StaffReport;
    expect(seen.rows).toHaveLength(1);
    // Un autre campus demandé dans l'adresse n'élargit pas l'accès.
    const other = (
      await get(`contrats?${period}&campusId=demo-campus-1`, campus).expect(200)
    ).body as StaffReport;
    expect(other.rows).toEqual([]);
    const censor = await access(3, ['hours.validate']);
    await get(`heures?${period}`, censor).expect(200);
    await get(`effectifs?${period}`, censor).expect(403);
  });
});
