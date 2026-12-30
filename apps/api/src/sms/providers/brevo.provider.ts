import {
  SmsProviderError,
  type SmsMessage,
  type SmsProvider,
} from '../sms-provider.js';
import { isServiceFailure, requestProvider } from './request.js';

/** Brevo : https://developers.brevo.com/reference/send-async-transactional-sms */
export class BrevoProvider implements SmsProvider {
  readonly name = 'brevo';
  constructor(
    private readonly apiKey: string,
    private readonly sender: string,
  ) {}

  async send({ to, text }: SmsMessage): Promise<void> {
    const { status } = await requestProvider(
      'https://api.brevo.com/v3/transactionalSMS/send',
      {
        method: 'POST',
        headers: { 'api-key': this.apiKey, 'content-type': 'application/json' },
        body: JSON.stringify({
          sender: this.sender,
          recipient: to,
          content: text,
          type: 'transactional',
        }),
      },
    );
    if (status < 200 || status >= 300)
      throw new SmsProviderError(
        isServiceFailure(status) ? 'service' : 'message',
        `HTTP ${status}`,
      );
  }
}
