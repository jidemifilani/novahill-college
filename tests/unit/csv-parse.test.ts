import { describe, expect, it } from 'vitest';

import { normaliseHeader, parseCsv } from '@/lib/csv-parse';

describe('CSV reader', () => {
  it('handles quotes, commas and line breaks inside fields, CRLF and the BOM', () => {
    const text =
      '﻿Name,Address,Note\r\n"Okafor, Ada","5 Admiralty Way\nLekki","She said ""hi"""\r\nBola,,\r\n\r\n';
    expect(parseCsv(text)).toEqual([
      ['Name', 'Address', 'Note'],
      ['Okafor, Ada', '5 Admiralty Way\nLekki', 'She said "hi"'],
      ['Bola', '', ''],
    ]);
  });

  it('keeps Yoruba letters intact', () => {
    expect(parseCsv('Ọlámídé,Ṣóyínká')).toEqual([['Ọlámídé', 'Ṣóyínká']]);
  });

  it('compares headers loosely', () => {
    expect(normaliseHeader(' Date of birth ')).toBe('dateofbirth');
    expect(normaliseHeader('date_of_birth')).toBe('dateofbirth');
  });
});
