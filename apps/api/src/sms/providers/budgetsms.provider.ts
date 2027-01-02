import {
  SmsProviderError,
  type SmsMessage,
  type SmsProvider,
} from '../sms-provider.js';
import { requestProvider } from './request.js';

export interface BudgetSmsCredentials {
  username: string;
  userId: string;
  handle: string;
}

/** BudgetSMS : https://www.budgetsms.net/sms-http-api/send-sms/ (réponse « OK <id> » ou « ERR <code> »). */
export class BudgetSmsProvider implements SmsProvider {
  readonly name = 'budgetsms';
  constructor(
    private readonly credentials: BudgetSmsCredentials,
    private readonly sender: string,
  ) {}

  async send({ to, text }: SmsMessage): Promise<void> {
    const query = new URLSearchParams({
      username: this.credentials.username,
      userid: this.credentials.userId,
      handle: this.credentials.handle,
      from: this.sender,
      to: to.replace('+', ''),
      msg: text,
    });
    const { body } = await requestProvider(
      `https://api.budgetsms.net/sendsms/?${query}`,
    );
    if (/^OK\b/.test(body)) return;
    const code = /^ERR\s+(\d+)/.exec(body)?.[1];
    // 2001 à 2999 : message, expéditeur ou numéro refusé. Le reste (compte, crédit, routage, panne) touche tous les envois.
    throw new SmsProviderError(
      code?.startsWith('2') ? 'message' : 'service',
      code ? `erreur ${code}` : 'réponse inattendue',
    );
  }
}
