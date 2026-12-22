import { DEFAULT_TIMEZONE } from '../../common/dates';
import type { MailMessage } from './mail.service';

// The MeetMind palette, inline: email clients ignore stylesheets
export const COLORS = {
  accent: '#5B3FB0',
  buttonBg: '#D4C6FA',
  buttonText: '#2A2245',
  text: '#1E1A2B',
  muted: '#5E587A',
  page: '#F6F3FD',
  card: '#FFFFFF',
  line: '#E4DDF7',
} as const;

export type EmailLanguage = 'en' | 'fr';

export type TaskEmailData = {
  language: EmailLanguage;
  firstName: string | null; // the assignee's
  meetingTitle: string;
  meetingDate: string | Date; // "YYYY-MM-DD" or an instant
  taskTitle: string;
  taskDescription: string | null;
  dueDate: string | null; // "YYYY-MM-DD"
  assignedBy: string;
  trelloCardUrl: string | null;
  tasksUrl: string; // FRONTEND_URL/tasks
};

const TEXTS = {
  en: {
    subject: (title: string) => `New task for you: ${title}`,
    greeting: (name: string | null) => (name ? `Hi ${name},` : 'Hi,'),
    intro: (meeting: string, date: string) =>
      `a new task was assigned to you during the meeting "${meeting}" (${date}).`,
    due: 'Due date',
    noDue: 'No due date',
    assignedBy: (name: string) => `Assigned by ${name}`,
    trello: 'View in Trello',
    meetmind: 'Open in MeetMind',
    footer:
      'You received this because you were a participant in a MeetMind meeting.',
    locale: 'en-US',
  },
  fr: {
    subject: (title: string) => `Nouvelle tâche pour vous : ${title}`,
    greeting: (name: string | null) => (name ? `Bonjour ${name},` : 'Bonjour,'),
    intro: (meeting: string, date: string) =>
      `une nouvelle tâche vous a été attribuée lors de la réunion « ${meeting} » (${date}).`,
    due: 'Échéance',
    noDue: 'Aucune échéance',
    assignedBy: (name: string) => `Attribuée par ${name}`,
    trello: 'Voir dans Trello',
    meetmind: 'Ouvrir dans MeetMind',
    footer:
      'Vous recevez cet e-mail car vous avez participé à une réunion MeetMind.',
    locale: 'fr-FR',
  },
} as const;

// A "YYYY-MM-DD" day is formatted as is (UTC), an instant in the meetings' time zone
function formatDay(
  value: string | Date,
  locale: string,
  options: Intl.DateTimeFormatOptions,
): string {
  const dayOnly =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = dayOnly ? new Date(`${value}T00:00:00Z`) : new Date(value);
  return new Intl.DateTimeFormat(locale, {
    ...options,
    timeZone: dayOnly ? 'UTC' : DEFAULT_TIMEZONE,
  }).format(date);
}

const DAY: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
};

// "Mon, Dec 28, 2026" / "lun. 28 déc. 2026"
export function formatDueDate(
  dueDate: string | null,
  language: EmailLanguage,
): string {
  const t = TEXTS[language];
  return dueDate
    ? formatDay(dueDate, t.locale, { ...DAY, weekday: 'short' })
    : t.noDue;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Only http(s) links go in an href
function safeUrl(url: string | null): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

export function taskAssignedEmail(
  data: TaskEmailData,
): Omit<MailMessage, 'to'> {
  const t = TEXTS[data.language];
  const meetingDate = formatDay(data.meetingDate, t.locale, DAY);
  const due = formatDueDate(data.dueDate, data.language);
  const trelloUrl = safeUrl(data.trelloCardUrl);
  const description = data.taskDescription?.trim() || null;

  const text = [
    t.greeting(data.firstName),
    t.intro(data.meetingTitle, meetingDate),
    '',
    data.taskTitle,
    ...(description ? [description] : []),
    `${t.due}: ${due}`,
    t.assignedBy(data.assignedBy),
    '',
    ...(trelloUrl ? [`${t.trello}: ${trelloUrl}`] : []),
    `${t.meetmind}: ${data.tasksUrl}`,
    '',
    '—',
    t.footer,
  ].join('\n');

  const e = escapeHtml;
  const font =
    "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
  const html = `<!DOCTYPE html>
<html lang="${data.language}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(t.subject(data.taskTitle))}</title></head>
<body style="margin:0;padding:0;background:${COLORS.page};${font}color:${COLORS.text};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.page};padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${COLORS.card};border-radius:12px;overflow:hidden;border:1px solid ${COLORS.line};">
<tr><td style="background:${COLORS.accent};padding:18px 28px;${font}font-size:20px;font-weight:700;color:#FFFFFF;">MeetMind</td></tr>
<tr><td style="padding:28px;${font}font-size:15px;line-height:1.6;color:${COLORS.text};">
<p style="margin:0 0 8px;">${e(t.greeting(data.firstName))}</p>
<p style="margin:0 0 20px;">${e(t.intro(data.meetingTitle, meetingDate))}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${COLORS.line};border-left:4px solid ${COLORS.accent};border-radius:8px;">
<tr><td style="padding:16px 18px;${font}">
<p style="margin:0 0 6px;font-size:17px;font-weight:700;color:${COLORS.text};">${e(data.taskTitle)}</p>
${description ? `<p style="margin:0 0 10px;font-size:14px;color:${COLORS.text};white-space:pre-line;">${e(description)}</p>` : ''}
<p style="margin:0;font-size:14px;color:${COLORS.muted};">${e(t.due)}: <strong style="color:${COLORS.text};">${e(due)}</strong></p>
<p style="margin:4px 0 0;font-size:14px;color:${COLORS.muted};">${e(t.assignedBy(data.assignedBy))}</p>
</td></tr>
</table>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 0;">
<tr>
${trelloUrl ? `<td style="padding-right:16px;"><a href="${e(trelloUrl)}" style="display:inline-block;background:${COLORS.buttonBg};color:${COLORS.buttonText};${font}font-size:15px;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:8px;">${e(t.trello)}</a></td>` : ''}
<td><a href="${e(data.tasksUrl)}" style="${font}font-size:15px;font-weight:600;color:${COLORS.accent};text-decoration:underline;">${e(t.meetmind)}</a></td>
</tr>
</table>
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid ${COLORS.line};${font}font-size:12px;color:${COLORS.muted};">${e(t.footer)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  return { subject: t.subject(data.taskTitle), html, text };
}
