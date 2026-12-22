import { participantName, transcriptionVocabulary } from './vocabulary';

describe('transcription vocabulary', () => {
  it('turns an email into a name', () => {
    expect(participantName('saoussen.mraihi@gmail.com')).toBe(
      'Saoussen Mraihi',
    );
    expect(participantName('feriel_aouida333@x.tn')).toBe('Feriel Aouida');
    expect(participantName('  Feriel  ')).toBe('Feriel');
    expect(participantName('1@x.com')).toBeNull();
  });

  it('keeps each name and each word once (case-insensitive)', () => {
    expect(
      transcriptionVocabulary(
        ['Saoussen', 'saoussen@gmail.com', 'Feriel Aouida', 'FERIEL'],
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
