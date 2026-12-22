import { ROLE_LABELS, type WorkspaceRole } from '../workspaces/roles';
import type { MailMessage } from './mail.service';
import { COLORS, escapeHtml } from './task-email';

export type InviteEmailData = {
  inviterName: string;
  workspaceName: string;
  role: WorkspaceRole;
  url: string; // FRONTEND_URL/invite/<token>
  expiresAt: Date;
};

// Invite emails are always in English (only the task emails follow the meeting language)
const TEXTS = {
  subject: (inviter: string, workspace: string) =>
    `${inviter} invited you to ${workspace} on MeetMind`,
  intro: (inviter: string, workspace: string, role: string) =>
    `${inviter} invited you to join the workspace "${workspace}" on MeetMind as ${role}.`,
  accept: 'Accept the invite',
  expires: (date: string) => `This link expires on ${date}.`,
  footer:
    'If you did not expect this invite, you can ignore this email: nothing happens until you accept.',
  locale: 'en-US',
} as const;

// Only http(s) links go in an href
const safeUrl = (url: string) => (/^https?:\/\//i.test(url) ? url : '#');

// The invite to a workspace, in the MeetMind colors (inline: email clients ignore stylesheets)
export function inviteEmail(data: InviteEmailData): Omit<MailMessage, 'to'> {
  const t = TEXTS;
  const role = ROLE_LABELS[data.role];
  const expires = new Intl.DateTimeFormat(t.locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(data.expiresAt);
  const subject = t.subject(data.inviterName, data.workspaceName);
  const intro = t.intro(data.inviterName, data.workspaceName, role);
  const url = safeUrl(data.url);

  const text = [
    intro,
    '',
    `${t.accept}: ${url}`,
    t.expires(expires),
    '',
    '—',
    t.footer,
  ].join('\n');

  const e = escapeHtml;
  const font =
    "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(subject)}</title></head>
<body style="margin:0;padding:0;background:${COLORS.page};${font}color:${COLORS.text};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.page};padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${COLORS.card};border-radius:12px;overflow:hidden;border:1px solid ${COLORS.line};">
<tr><td style="background:${COLORS.accent};padding:18px 28px;${font}font-size:20px;font-weight:700;color:#FFFFFF;">MeetMind</td></tr>
<tr><td style="padding:28px;${font}font-size:15px;line-height:1.6;color:${COLORS.text};">
<p style="margin:0 0 20px;">${e(intro)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;">
<tr><td><a href="${e(url)}" style="display:inline-block;background:${COLORS.buttonBg};color:${COLORS.buttonText};${font}font-size:15px;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:8px;">${e(t.accept)}</a></td></tr>
</table>
<p style="margin:0;font-size:14px;color:${COLORS.muted};">${e(t.expires(expires))}</p>
<p style="margin:8px 0 0;font-size:13px;color:${COLORS.muted};word-break:break-all;">${e(url)}</p>
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid ${COLORS.line};${font}font-size:12px;color:${COLORS.muted};">${e(t.footer)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  return { subject, html, text };
}
