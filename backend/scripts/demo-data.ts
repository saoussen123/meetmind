import { localDay } from '../src/common/dates';
import type { Decision } from '../src/modules/extraction/decision.entity';
import type { Meeting } from '../src/modules/meetings/meeting.entity';
import type { Task } from '../src/modules/tasks/task.entity';
import type { WorkspaceRole } from '../src/modules/workspaces/roles';

// The content of the demo (see seed-demo.ts). Every date is relative to the day of the seed.

export type DemoUserKey = 'pm' | 'dev' | 'eng' | 'jury';

export type DemoUser = {
  key: DemoUserKey;
  // Fixed: the account is found again when DEMO_INBOX changes its email
  id: string;
  email: string;
  firstName: string;
  lastName: string | null;
  jobTitle: string;
  role: WorkspaceRole;
};

const USERS: (Omit<DemoUser, 'email'> & { inboxTag: string })[] = [
  {
    key: 'pm',
    id: 'd3300000-0000-4000-8000-000000000201',
    inboxTag: 'pm',
    firstName: 'Saoussen',
    lastName: 'Mraihi',
    jobTitle: 'Project lead',
    role: 'manager',
  },
  {
    key: 'dev',
    id: 'd3300000-0000-4000-8000-000000000202',
    inboxTag: 'feriel',
    firstName: 'Feriel',
    lastName: 'Aouida',
    jobTitle: 'Developer',
    role: 'member',
  },
  {
    key: 'eng',
    id: 'd3300000-0000-4000-8000-000000000203',
    inboxTag: 'adam',
    firstName: 'Adam',
    lastName: 'adam',
    jobTitle: 'Engineer',
    role: 'member',
  },
  {
    key: 'jury',
    id: 'd3300000-0000-4000-8000-000000000204',
    inboxTag: 'jury',
    firstName: 'Jury',
    lastName: null,
    jobTitle: 'Reviewer',
    role: 'viewer',
  },
];

// inbox (DEMO_INBOX): "me@example.com" → me+pm@example.com, me+feriel@example.com…, so the emails of the
// live demo all arrive in that mailbox. Without it: pm@example.com, dev@example.com…, which receive nothing.
export function demoUsers(inbox: string | null): DemoUser[] {
  const at = inbox?.lastIndexOf('@') ?? -1;
  return USERS.map(({ inboxTag, ...user }) => ({
    ...user,
    email: inbox
      ? `${inbox.slice(0, at)}+${inboxTag}${inbox.slice(at)}`
      : `${user.key}@example.com`,
  }));
}

export type DemoTask = Pick<
  Task,
  'title' | 'description' | 'dueDate' | 'status' | 'sourceQuote'
> & { assignee: DemoUserKey };

export type DemoMeeting = Pick<Meeting, 'title' | 'language'> & {
  status: 'done' | 'to_review';
  startedAt: Date;
  summary: string;
  transcript: { speaker: string; text: string }[];
  decisions: Pick<Decision, 'text' | 'sourceQuote'>[];
  // sourceQuote: a sentence of the transcript, word for word (checked by the seed)
  tasks: DemoTask[];
};

const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

// A Saturday or a Sunday → the Friday before, at the given hour
function workingDay(date: Date, hour: number, minute = 0): Date {
  const weekend = date.getDay() === 6 ? 1 : date.getDay() === 0 ? 2 : 0;
  const day = addDays(date, -weekend);
  day.setHours(hour, minute);
  return day;
}

// A Saturday or a Sunday → the Monday after
const orMonday = (date: Date) =>
  addDays(date, date.getDay() === 6 ? 2 : date.getDay() === 0 ? 1 : 0);

export function demoMeetings(now: Date): DemoMeeting[] {
  const sprintDay = workingDay(addDays(now, -12), 10);
  const clientDay = workingDay(addDays(now, -8), 14, 30);
  const weeklyDay = workingDay(addDays(now, -5), 9, 30);
  const followUpDay = workingDay(addDays(now, -1), 11);

  // This week: Friday, or today during the weekend
  const thisWeek = addDays(now, Math.max(0, 5 - (now.getDay() || 7)));
  const nextMonday = addDays(now, 8 - (now.getDay() || 7));
  const nextWednesday = addDays(nextMonday, 2);
  const nextThursday = addDays(nextMonday, 3);
  const nextMonth = orMonday(
    new Date(now.getFullYear(), now.getMonth() + 1, 15),
  );
  const overdue = workingDay(addDays(now, -2), 0);
  const sprintFix = orMonday(addDays(sprintDay, 2));
  const backups = orMonday(addDays(weeklyDay, 1));

  // "Friday, December 25" · "vendredi 25 décembre": what is said matches the due dates
  const spoken = (locale: string) => (date: Date) =>
    date.toLocaleDateString(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  const en = spoken('en-US');
  const fr = spoken('fr-FR');

  return [
    {
      title: 'Sprint planning',
      language: 'en',
      status: 'done',
      startedAt: sprintDay,
      summary:
        'The team planned the new sprint. The login bug on Safari comes first because it blocks two customers. Adam covers the task board with API tests, and Feriel adds the workspace switcher to the header. Sprints stay two weeks long, with a review at the end of each one.',
      transcript: [
        {
          speaker: 'S1',
          text: "Good morning everyone. Let's plan the next sprint. We have about twenty minutes.",
        },
        {
          speaker: 'S2',
          text: 'Before the new features, there is the login bug on Safari. Two customers cannot sign in at all.',
        },
        {
          speaker: 'S1',
          text: `Right, that one goes first. Feriel, please fix the login bug on Safari before ${en(sprintFix)}.`,
        },
        {
          speaker: 'S2',
          text: 'Sure. I think the cookie is blocked, it should be a small change.',
        },
        {
          speaker: 'S3',
          text: 'On my side the task board works, but nothing tests it yet. I am a bit worried about regressions.',
        },
        {
          speaker: 'S1',
          text: `Good point. Adam, you need to write the API tests for the task board by ${en(thisWeek)}.`,
        },
        {
          speaker: 'S3',
          text: 'Okay, I will cover the filters and the permissions of each role too.',
        },
        {
          speaker: 'S2',
          text: `And I can add the workspace switcher to the header for ${en(nextWednesday)}.`,
        },
        {
          speaker: 'S1',
          text: 'Perfect. About the rhythm, some teams moved to one-week sprints. What do you think?',
        },
        {
          speaker: 'S3',
          text: 'One week is too short for us, we would spend our time in meetings.',
        },
        {
          speaker: 'S1',
          text: 'Agreed. We keep two-week sprints, with a review at the end of each one.',
        },
        {
          speaker: 'S1',
          text: 'I will prepare the slides for the sprint review myself. Thank you all!',
        },
      ],
      decisions: [
        {
          text: 'Keep two-week sprints with a review at the end of each one.',
          sourceQuote:
            'We keep two-week sprints, with a review at the end of each one.',
        },
      ],
      tasks: [
        {
          title: 'Fix the login bug on Safari',
          description:
            'Two customers cannot sign in; the cookie is probably blocked.',
          assignee: 'dev',
          dueDate: localDay(sprintFix),
          status: 'done',
          sourceQuote: `Feriel, please fix the login bug on Safari before ${en(sprintFix)}.`,
        },
        {
          title: 'Write the API tests for the task board',
          description: 'Cover the filters and the permissions of each role.',
          assignee: 'eng',
          dueDate: localDay(thisWeek),
          status: 'in_progress',
          sourceQuote: `Adam, you need to write the API tests for the task board by ${en(thisWeek)}.`,
        },
        {
          title: 'Add the workspace switcher to the header',
          description: null,
          assignee: 'dev',
          dueDate: localDay(nextWednesday),
          status: 'todo',
          sourceQuote: `And I can add the workspace switcher to the header for ${en(nextWednesday)}.`,
        },
        {
          title: 'Prepare the slides for the sprint review',
          description: null,
          assignee: 'pm',
          dueDate: null,
          status: 'done',
          sourceQuote:
            'I will prepare the slides for the sprint review myself.',
        },
      ],
    },
    {
      title: 'Client call – Website redesign',
      language: 'en',
      status: 'done',
      startedAt: clientDay,
      summary:
        'The team prepared the website redesign with the feedback of the client. The second homepage design was chosen because it is easier to read on a phone. The site launches in English and French only, Arabic comes later. Feriel sends the final mockups, Adam estimates the blog migration and Saoussen organises a user testing session.',
      transcript: [
        {
          speaker: 'S1',
          text: 'Hello, thanks for joining. The client sent their feedback on the two homepage designs yesterday.',
        },
        {
          speaker: 'S2',
          text: 'They liked both, but the second one is much easier to read on a phone.',
        },
        {
          speaker: 'S1',
          text: "Most of their visitors are on mobile, so let's go with the second homepage design.",
        },
        {
          speaker: 'S1',
          text: `Feriel, can you send the final mockups to the client by ${en(thisWeek)}?`,
        },
        {
          speaker: 'S2',
          text: 'Yes, I only have the contact page left to finish.',
        },
        {
          speaker: 'S3',
          text: 'What about the languages? They mentioned English, French and Arabic.',
        },
        {
          speaker: 'S1',
          text: 'We talked about it. We decided to launch in English and French only, and add Arabic later.',
        },
        {
          speaker: 'S3',
          text: 'Good, that makes the first version simpler. The old blog has around three hundred articles, though.',
        },
        {
          speaker: 'S1',
          text: `Adam, please estimate the migration of the blog before ${en(nextMonday)}.`,
        },
        {
          speaker: 'S3',
          text: 'Will do. I will check if the images can be moved automatically.',
        },
        {
          speaker: 'S1',
          text: `And I will organise a user testing session with five customers for ${en(nextMonth)}.`,
        },
        {
          speaker: 'S2',
          text: 'Great, we will learn a lot from that. Have a nice day!',
        },
      ],
      decisions: [
        {
          text: 'Go with the second homepage design.',
          sourceQuote:
            "Most of their visitors are on mobile, so let's go with the second homepage design.",
        },
        {
          text: 'Launch in English and French only, and add Arabic later.',
          sourceQuote:
            'We decided to launch in English and French only, and add Arabic later.',
        },
      ],
      tasks: [
        {
          title: 'Send the final mockups to the client',
          description: 'The contact page is still to finish.',
          assignee: 'dev',
          dueDate: localDay(thisWeek),
          status: 'in_progress',
          sourceQuote: `Feriel, can you send the final mockups to the client by ${en(thisWeek)}?`,
        },
        {
          title: 'Estimate the migration of the blog',
          description:
            'Around 300 articles; check if the images can be moved automatically.',
          assignee: 'eng',
          dueDate: localDay(nextMonday),
          status: 'todo',
          sourceQuote: `Adam, please estimate the migration of the blog before ${en(nextMonday)}.`,
        },
        {
          title: 'Organise a user testing session with five customers',
          description: null,
          assignee: 'pm',
          dueDate: localDay(nextMonth),
          status: 'todo',
          sourceQuote: `And I will organise a user testing session with five customers for ${en(nextMonth)}.`,
        },
      ],
    },
    {
      title: 'Weekly sync',
      language: 'fr',
      status: 'done',
      startedAt: weeklyDay,
      summary:
        "L'équipe a fait le point sur la semaine. Le bug de connexion sur Safari est corrigé et les clients concernés sont prévenus. La documentation de l'API n'est plus à jour : Adam s'en occupe. Feriel configure les sauvegardes automatiques de la base de données.",
      transcript: [
        {
          speaker: 'S1',
          text: 'Bonjour à tous, on commence le point de la semaine. Feriel, tu veux démarrer ?',
        },
        {
          speaker: 'S2',
          text: 'Oui. Le bug de connexion sur Safari est corrigé, les deux clients ont confirmé que tout fonctionne.',
        },
        { speaker: 'S1', text: 'Super nouvelle, merci. Adam, de ton côté ?' },
        {
          speaker: 'S3',
          text: "J'avance sur les tests. Par contre, la documentation de l'API ne correspond plus au code.",
        },
        {
          speaker: 'S1',
          text: `C'est gênant pour les nouveaux. Adam, il faut mettre à jour la documentation de l'API avant ${fr(overdue)}.`,
        },
        {
          speaker: 'S3',
          text: "D'accord, je commence par les routes des réunions et des tâches.",
        },
        {
          speaker: 'S2',
          text: "Autre sujet : on n'a toujours pas de sauvegarde automatique de la base de données.",
        },
        {
          speaker: 'S1',
          text: `Tu as raison, c'est risqué. Feriel, tu peux configurer les sauvegardes pour ${fr(backups)} ?`,
        },
        { speaker: 'S2', text: "Oui, je m'en occupe dès cet après-midi." },
        {
          speaker: 'S1',
          text: 'Parfait. Bonne semaine à tous, on se retrouve pour la réunion de suivi.',
        },
      ],
      decisions: [],
      tasks: [
        {
          title: "Mettre à jour la documentation de l'API",
          description: 'Commencer par les routes des réunions et des tâches.',
          assignee: 'eng',
          dueDate: localDay(overdue),
          status: 'todo',
          sourceQuote: `Adam, il faut mettre à jour la documentation de l'API avant ${fr(overdue)}.`,
        },
        {
          title: 'Configurer les sauvegardes de la base de données',
          description: null,
          assignee: 'dev',
          dueDate: localDay(backups),
          status: 'done',
          sourceQuote: `Feriel, tu peux configurer les sauvegardes pour ${fr(backups)} ?`,
        },
      ],
    },
    {
      title: 'Réunion de suivi',
      language: 'fr',
      status: 'to_review',
      startedAt: followUpDay,
      summary:
        "L'équipe a préparé la présentation finale de MeetMind. La démonstration se fera en direct, avec une vidéo de secours en cas de problème de réseau. Feriel prépare le scénario de la démonstration, Adam corrige l'affichage du tableau de bord sur mobile et Saoussen envoie l'invitation au jury.",
      transcript: [
        {
          speaker: 'S1',
          text: "Bonjour, merci d'être là. Aujourd'hui on prépare la présentation finale.",
        },
        {
          speaker: 'S2',
          text: "La grande question, c'est la démonstration : en direct ou en vidéo ?",
        },
        {
          speaker: 'S3',
          text: "En direct, c'est plus convaincant, mais on dépend du réseau de la salle.",
        },
        {
          speaker: 'S1',
          text: 'Alors on décide de faire la démonstration en direct, avec une vidéo de secours.',
        },
        {
          speaker: 'S1',
          text: `Feriel, peux-tu préparer le scénario de la démonstration pour ${fr(nextMonday)} ?`,
        },
        {
          speaker: 'S2',
          text: "Oui, je montrerai l'enregistrement, la validation des tâches et l'envoi vers Trello.",
        },
        {
          speaker: 'S3',
          text: "J'ai aussi remarqué que le tableau de bord s'affiche mal sur un petit écran.",
        },
        {
          speaker: 'S1',
          text: `Adam, tu dois corriger l'affichage du tableau de bord sur mobile avant ${fr(nextWednesday)}.`,
        },
        {
          speaker: 'S3',
          text: 'Pas de problème, ce sont surtout les tableaux qui débordent.',
        },
        {
          speaker: 'S1',
          text: `De mon côté, j'envoie l'invitation au jury au plus tard ${fr(nextThursday)}.`,
        },
        {
          speaker: 'S2',
          text: 'Très bien, on est prêts. Merci et bonne journée !',
        },
      ],
      decisions: [
        {
          text: 'Faire la démonstration en direct, avec une vidéo de secours.',
          sourceQuote:
            'Alors on décide de faire la démonstration en direct, avec une vidéo de secours.',
        },
      ],
      tasks: [
        {
          title: 'Préparer le scénario de la démonstration',
          description:
            "Montrer l'enregistrement, la validation des tâches et l'envoi vers Trello.",
          assignee: 'dev',
          dueDate: localDay(nextMonday),
          status: 'proposed',
          sourceQuote: `Feriel, peux-tu préparer le scénario de la démonstration pour ${fr(nextMonday)} ?`,
        },
        {
          title: "Corriger l'affichage du tableau de bord sur mobile",
          description: 'Les tableaux débordent sur un petit écran.',
          assignee: 'eng',
          dueDate: localDay(nextWednesday),
          status: 'proposed',
          sourceQuote: `Adam, tu dois corriger l'affichage du tableau de bord sur mobile avant ${fr(nextWednesday)}.`,
        },
        {
          title: "Envoyer l'invitation au jury",
          description: null,
          assignee: 'pm',
          dueDate: localDay(nextThursday),
          status: 'proposed',
          sourceQuote: `De mon côté, j'envoie l'invitation au jury au plus tard ${fr(nextThursday)}.`,
        },
      ],
    },
  ];
}
