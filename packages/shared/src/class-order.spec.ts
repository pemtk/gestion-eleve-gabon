import { describe, expect, it } from 'vitest';
import { compareClassNames } from './class-order.js';

describe('Ordre des classes', () => {
  it('va de la maternelle à la terminale, puis par nom', () => {
    const sorted = ['CE1', 'CM2', 'CP', 'Grande section', '6ème B', '6ème A', '3ème', '2nde C']
      .concat(['Tle D', '1ère D', 'Terminale A', 'CI', 'Atelier 10', 'Atelier 2'])
      .sort(compareClassNames);
    expect(sorted).toEqual(
      ['Grande section', 'CI', 'CP', 'CE1', 'CM2', '6ème A', '6ème B', '3ème', '2nde C'].concat([
        '1ère D',
        'Terminale A',
        'Tle D',
        'Atelier 2',
        'Atelier 10',
      ]),
    );
  });
});
