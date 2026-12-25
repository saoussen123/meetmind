# MeetMind

MeetMind records a meeting live, transcribes it, extracts its decisions and tasks, lets the
team review and approve them, then sends the approved tasks to Trello and emails the assignees.

| Service | Stack | Port | Docs |
| --- | --- | --- | --- |
| [frontend](frontend) | Next.js | 3000 | [frontend/README.md](frontend/README.md) |
| [backend](backend) | NestJS, TypeORM, PostgreSQL | 4000 | [backend/README.md](backend/README.md) |
| [ai-service](ai-service) | FastAPI, Speechmatics, Gemini | 8000 | [ai-service/README.md](ai-service/README.md) |

Start the ai-service, then the backend, then the frontend. Each service has a `.env.example`
listing its variables; copy it to `.env` (`.env.local` for the frontend) and never commit the copy.

## Demo

Fills the database of `backend/.env` with a workspace ready to present. PostgreSQL must be running, the
migrations applied, and the ai-service set up (its `venv` and `.env`): the seed prepares the review that is
approved live.

```bash
cd backend
npm run seed:demo
```

Run it again to start over, for example after a rehearsal: only the "MeetMind Demo" workspace is deleted and
recreated, and the four accounts below are reset. It refuses to run with `NODE_ENV=production`, sends no
email and creates no Trello card.

| Name | Job title | Role | Email | Email with `DEMO_INBOX=you@example.com` |
| --- | --- | --- | --- | --- |
| Saoussen Mraihi | Project lead | Project manager | `pm@example.com` | `you+pm@example.com` |
| Feriel Aouida | Developer | Member | `dev@example.com` | `you+feriel@example.com` |
| Adam adam | Engineer | Member | `eng@example.com` | `you+adam@example.com` |
| Jury | Reviewer | Viewer | `jury@example.com` | `you+jury@example.com` |

Password of every account: `Demo1234!`, or the value of `DEMO_PASSWORD` when the seed runs.

**Real emails (optional).** The `@example.com` addresses receive nothing. To show the emails arriving during the
demo, set `DEMO_INBOX` in `backend/.env` to a mailbox you can open, then run the seed: the four accounts and the
meeting participants use plus-addresses of it (last column), which all arrive in that mailbox. The provider
must support plus-addresses (Gmail and Outlook do), and SMTP must be set up. The sign-in emails change too;
the seed prints them. Empty it and run the seed again to go back to `@example.com`.

Scenario:

1. Sign in as Saoussen (project manager). The dashboard shows 1 meeting to review and 3 tasks to review.
2. Open "Sprint planning": transcript, summary, decision and tasks.
3. Review "Réunion de suivi": approve, edit or reject the 3 proposed tasks. The ai-service must be running.
4. Open Tasks: the approved ones were added, and one older task is overdue.
5. Sign in as Feriel in a private window: new notification, "My tasks", change a status.
6. Sign in as Jury: everything is visible, nothing can be changed.

To prepare before the presentation:

- **Trello**: connect it in Settings as Saoussen. The connection survives a new seed, the default board
  does not: choose it again, or pick a board during the review.
- **Email**: set `DEMO_INBOX` (above). Without it, approving still sends to `@example.com` when SMTP is set up,
  and the sender gets bounce messages.
