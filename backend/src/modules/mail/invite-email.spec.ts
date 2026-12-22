import { ROLE_LABELS } from '../workspaces/roles';
import { inviteEmail } from './invite-email';

describe('inviteEmail', () => {
  const data = {
    inviterName: 'Saoussen Mraihi',
    workspaceName: 'Team <Alpha>',
    role: 'member' as const,
    url: 'http://localhost:3000/invite/abc_DEF-123456789012345',
    expiresAt: new Date('2026-12-28T12:00:00Z'),
  };

  it('is in English, with the English role label', () => {
    const mail = inviteEmail(data);
    expect(mail.subject).toBe(
      'Saoussen Mraihi invited you to Team <Alpha> on MeetMind',
    );
    expect(mail.text).toContain(
      'Saoussen Mraihi invited you to join the workspace "Team <Alpha>" on MeetMind as Member.',
    );
    expect(mail.text).toContain(
      'Accept the invite: http://localhost:3000/invite/',
    );
    expect(mail.text).toContain('This link expires on Dec 28, 2026.');
    expect(mail.html).toContain('<html lang="en">');
    // Escaped in the HTML
    expect(mail.html).toContain('Team &lt;Alpha&gt;');
    expect(mail.html).not.toContain('Team <Alpha>');
  });

  it.each([
    ['manager', 'Project manager'],
    ['member', 'Member'],
    ['viewer', 'Viewer'],
  ] as const)('names the %s role "%s"', (role, label) => {
    expect(ROLE_LABELS[role]).toBe(label);
    expect(inviteEmail({ ...data, role }).text).toContain(`as ${label}.`);
  });

  it('never links anything but http(s)', () => {
    const mail = inviteEmail({ ...data, url: 'javascript:alert(1)' });
    expect(mail.html).toContain('href="#"');
    expect(mail.html).not.toContain('javascript:');
  });
});
