import {
  SmsProviderError,
  type SmsMessage,
  type SmsProvider,
} from '../sms-provider.js';
import { isServiceFailure, requestProvider } from './request.js';

const isAccepted = (body: string) => {
  try {
    return (JSON.parse(body) as { status?: string }).status === 'accepted';
  } catch {
    return false;
  }
};

/** D7 Networks : https://d7networks.com/docs/sms/send-sms/ */
export class D7Provider implements SmsProvider {
  readonly name = 'd7';
  constructor(
    private readonly token: string,
    private readonly sender: string,
  ) {}

  async send({ to, text }: SmsMessage): Promise<void> {
    const { status, body } = await requestProvider(
      'https://api.d7networks.com/messages/v1/send',
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.token}`,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          messages: [
            {
              channel: 'sms',
              recipients: [to],
              content: text,
              msg_type: 'text',
              data_coding: 'text',
            },
          ],
          message_globals: { originator: this.sender },
        }),
      },
    );
    if (status !== 200)
      throw new SmsProviderError(
        isServiceFailure(status) ? 'service' : 'message',
        `HTTP ${status}`,
      );
    // D7 répond 200 même quand il refuse : seul « accepted » vaut envoi.
    if (!isAccepted(body)) throw new SmsProviderError('message', 'refusé');
  }
}
