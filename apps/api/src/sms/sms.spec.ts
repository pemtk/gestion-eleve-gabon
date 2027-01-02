import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { smsProviderFromEnv } from './sms-config.js';
import { SMS_LENGTH, toSmsText } from './sms-text.js';
import { SmsGateway } from './sms.gateway.js';

const PHONE = '+23670123456';
const D7 = { SMS_PROVIDER: 'd7', D7_API_TOKEN: 'jeton-secret' };
const BUDGET = {
  SMS_PROVIDER: 'budgetsms',
  BUDGETSMS_USERNAME: 'ecole',
  BUDGETSMS_USERID: '12',
  BUDGETSMS_HANDLE: 'cle-secrete',
};
const BREVO = { SMS_PROVIDER: 'brevo', BREVO_API_KEY: 'cle-brevo' };

const fetchMock = vi.fn<typeof fetch>();
const reply = (status: number, body: unknown) =>
  fetchMock.mockImplementation(
    async () =>
      new Response(typeof body === 'string' ? body : JSON.stringify(body), {
        status,
      }),
  );
const gateway = (env: Record<string, string>) => {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  return new SmsGateway();
};
const sentBody = () => JSON.parse(fetchMock.mock.calls[0]![1]!.body as string);

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('SMS_PROVIDER', '');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  fetchMock.mockReset();
});

describe('texte des SMS', () => {
  it('reste dans l’alphabet GSM, sinon le SMS est facturé plusieurs fois', () => {
    expect(toSmsText('Votre compte est prêt : « Code SMS »… l’école')).toBe(
      'Votre compte est pret : "Code SMS"... l\'école',
    );
    expect(toSmsText('Garçon, cœur, Noël 🎉')).toBe('Garcon, coeur, Noel ');
    expect(SMS_LENGTH).toBe(160);
  });
});

describe('choix de l’opérateur', () => {
  it('aucun par défaut ; refuse un nom inconnu, une clé manquante ou un expéditeur invalide', () => {
    expect(smsProviderFromEnv({})).toBeNull();
    expect(smsProviderFromEnv(D7)?.name).toBe('d7');
    expect(() => smsProviderFromEnv({ SMS_PROVIDER: 'autre' })).toThrow(
      /inconnu/,
    );
    expect(() => smsProviderFromEnv({ SMS_PROVIDER: 'brevo' })).toThrow(
      /BREVO_API_KEY/,
    );
    expect(() =>
      smsProviderFromEnv({ ...D7, SMS_SENDER: 'Nom beaucoup trop long' }),
    ).toThrow(/SMS_SENDER/);
  });
});

describe('envoi', () => {
  it('D7 : numéro international, expéditeur et jeton', async () => {
    reply(200, { status: 'accepted', request_id: 'x' });
    await gateway(D7).send(PHONE, 'Votre compte est prêt');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.d7networks.com/messages/v1/send');
    expect(init!.headers).toMatchObject({
      authorization: 'Bearer jeton-secret',
    });
    expect(sentBody()).toMatchObject({
      messages: [{ recipients: [PHONE], content: 'Votre compte est pret' }],
      message_globals: { originator: 'Scovia' },
    });
  });

  it('Brevo : clé en en-tête, SMS transactionnel', async () => {
    reply(201, { messageId: 1 });
    await gateway(BREVO).send(PHONE, 'Bonjour');
    expect(fetchMock.mock.calls[0]![1]!.headers).toMatchObject({
      'api-key': 'cle-brevo',
    });
    expect(sentBody()).toMatchObject({
      recipient: PHONE,
      type: 'transactional',
    });
  });

  it('BudgetSMS : numéro sans « + », réponse OK', async () => {
    reply(200, 'OK 123');
    await gateway(BUDGET).send(PHONE, 'Bonjour & merci');
    const url = new URL(fetchMock.mock.calls[0]![0] as string);
    expect(url.searchParams.get('to')).toBe('23670123456');
    expect(url.searchParams.get('msg')).toBe('Bonjour & merci');
  });

  it('un refus propre au numéro ne bloque pas les envois suivants', async () => {
    const sms = gateway(D7);
    reply(200, { status: 'rejected' });
    await expect(sms.send(PHONE, 'a')).rejects.toMatchObject({ status: 503 });
    reply(200, { status: 'accepted' });
    await expect(sms.send(PHONE, 'a')).resolves.toBeUndefined();
  });

  it.each([
    ['crédit D7 épuisé', D7, 402, {}],
    ['clé Brevo refusée', BREVO, 401, {}],
    ['crédit BudgetSMS épuisé (HTTP 200)', BUDGET, 200, 'ERR 1001'],
  ] as const)(
    '%s : les demandes sont refusées une minute, puis reprennent',
    async (_, env, status, body) => {
      vi.useFakeTimers();
      const sms = gateway(env);
      reply(status, body);
      await expect(sms.send(PHONE, 'a')).rejects.toMatchObject({ status: 503 });
      expect(() => sms.assertAvailable(PHONE)).toThrow(/ne partent pas/);
      vi.advanceTimersByTime(61_000);
      expect(() => sms.assertAvailable(PHONE)).not.toThrow();
    },
  );

  it('ne journalise ni la clé, ni le numéro complet, ni le code', async () => {
    const sms = gateway(BUDGET);
    const log = vi.spyOn(
      (sms as unknown as { logger: { error(m: string): void } }).logger,
      'error',
    );
    fetchMock.mockRejectedValue(
      new TypeError('fetch failed: handle=cle-secrete'),
    );
    await expect(sms.send(PHONE, 'code 654321')).rejects.toMatchObject({
      status: 503,
    });
    const line = log.mock.calls.flat().join(' ');
    expect(line).toContain('injoignable');
    expect(line).not.toMatch(/cle-secrete|654321|70123456/);
  });

  it('refuse un pays non couvert sans appeler l’opérateur', async () => {
    await expect(gateway(D7).send('+447700900123', 'a')).rejects.toMatchObject({
      status: 400,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sans opérateur : simulé en développement, refusé en production', async () => {
    await expect(gateway({}).send(PHONE, 'a')).resolves.toBeUndefined();
    await expect(
      gateway({ NODE_ENV: 'production' }).send(PHONE, 'a'),
    ).rejects.toMatchObject({
      status: 503,
    });
  });
});
