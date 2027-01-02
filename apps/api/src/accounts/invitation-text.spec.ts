import { describe, expect, it } from 'vitest';
import { SMS_LENGTH } from '../sms/sms-text.js';
import { invitationText } from './invitation-text.js';

const director = {
  name: 'Marie-Bernadette Ngaïssona',
  phone: '+23670123456',
  role: 'etablissement',
};

describe('SMS d’invitation', () => {
  it('cite l’établissement quand il tient dans un SMS', () => {
    const text = invitationText(director, 'Lycée Boganda');
    expect(text).toContain('(Lycée Boganda)');
    expect(text).toContain('"Code SMS"');
    expect(text.length).toBeLessThanOrEqual(SMS_LENGTH);
  });

  it('l’omet sinon : jamais deux SMS', () => {
    const text = invitationText(
      director,
      'Complexe scolaire protestant de la Mission évangélique de Bangui',
    );
    expect(text).not.toContain('Complexe');
    expect(text.length).toBeLessThanOrEqual(SMS_LENGTH);
  });
});
