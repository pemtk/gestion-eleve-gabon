import { describe, expect, it } from 'vitest';
import { csvCell } from './staff-csv.js';

describe('csvCell', () => {
  it('protège les séparateurs et les formules de tableur', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell('Ndong; "Serge"')).toBe('"Ndong; ""Serge"""');
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell('+23670123456')).toBe('+23670123456');
  });
});
