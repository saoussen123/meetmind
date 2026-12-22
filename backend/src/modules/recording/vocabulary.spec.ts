import { participantName, transcriptionVocabulary } from './vocabulary';

describe('transcription vocabulary', () => {
  it('turns an email into a name', () => {
    expect(participantName({ name: 'saoussen.mraihi@example.com' })).toBe(
      'Saoussen Mraihi',
    );
    expect(participantName({ name: 'feriel_aouida333@example.com' })).toBe(
      'Feriel Aouida',
    );
    expect(
      participantName({ name: '  Feriel  ', email: 'f@example.com' }),
    ).toBe('Feriel');
    expect(participantName({ name: '1@example.com' })).toBeNull();
  });

  it('keeps each name and each word once (case-insensitive)', () => {
    expect(
      transcriptionVocabulary(
        [
          { name: 'Saoussen' },
          { name: 'saoussen@example.com' },
          { name: 'Feriel Aouida', email: 'feriel@example.com' },
          { name: 'FERIEL' },
        ],
        { firstName: 'Saoussen', lastName: 'Mraihi' },
      ),
    ).toEqual([
      'Saoussen',
      'Feriel Aouida',
      'Feriel',
      'Aouida',
      'Saoussen Mraihi',
      'Mraihi',
    ]);
  });

  it('is empty without names', () => {
    expect(
      transcriptionVocabulary([], { firstName: null, lastName: null }),
    ).toEqual([]);
  });
});
