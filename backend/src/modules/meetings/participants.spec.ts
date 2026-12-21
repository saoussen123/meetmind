import {
  matchParticipant,
  normalizeName,
  participantFromString,
  toParticipant,
  type Participant,
} from './participants';

describe('participants', () => {
  const participants: Participant[] = [
    { name: 'Saoussen Mraihi', email: 'saoussen@example.com' },
    { name: 'Fériel Aouida', email: 'feriel@example.com' },
    { name: 'Adam' },
  ];

  describe('matchParticipant', () => {
    it('ignores case, spaces and accents', () => {
      expect(
        matchParticipant('  saoussen   MRAIHI ', participants)?.email,
      ).toBe('saoussen@example.com');
      expect(matchParticipant('Feriel Aouida', participants)?.email).toBe(
        'feriel@example.com',
      );
    });

    it('matches a first name alone, both ways', () => {
      expect(matchParticipant('Saoussen', participants)?.name).toBe(
        'Saoussen Mraihi',
      );
      expect(matchParticipant('FERIEL', participants)?.name).toBe(
        'Fériel Aouida',
      );
      expect(matchParticipant('Adam Smith', participants)?.name).toBe('Adam');
    });

    it('matches an email given as the assignee', () => {
      expect(matchParticipant('Feriel@example.com', participants)?.name).toBe(
        'Fériel Aouida',
      );
    });

    it('never guesses: unknown, empty or ambiguous first name → null', () => {
      expect(matchParticipant('Elena', participants)).toBeNull();
      expect(matchParticipant('', participants)).toBeNull();
      expect(matchParticipant(null, participants)).toBeNull();
      expect(
        matchParticipant('Adam', [
          { name: 'Adam Smith' },
          { name: 'Adam Lee' },
        ]),
      ).toBeNull();
      // An exact full name still wins over the ambiguity
      expect(
        matchParticipant('Adam Lee', [
          { name: 'Adam Smith' },
          { name: 'Adam Lee', email: 'lee@example.com' },
        ])?.email,
      ).toBe('lee@example.com');
    });
  });

  it('normalizes names', () => {
    expect(normalizeName('  Élodie   ÇA ')).toBe('elodie ca');
  });

  it('reads the old string format and the new objects', () => {
    expect(participantFromString('Feriel')).toEqual({ name: 'Feriel' });
    expect(participantFromString('Saoussen.Mraihi@example.com')).toEqual({
      name: 'Saoussen Mraihi',
      email: 'saoussen.mraihi@example.com',
    });
    expect(toParticipant({ name: ' Adam ', email: '' })).toEqual({
      name: 'Adam',
    });
    expect(toParticipant(42)).toBeNull();
  });
});
