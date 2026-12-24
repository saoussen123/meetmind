# MeetMind

**From spoken meeting to assigned tasks: live transcription, AI extraction, human approval.**

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.168-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph-1.3-1C3C3C?logo=langchain&logoColor=white)

[Overview](#overview) · [Features](#features) · [Screenshots](#screenshots) · [Architecture](#architecture) ·
[Tech stack](#tech-stack) · [Roles](#roles-and-permissions) · [Getting started](#getting-started) · [Demo](#demo) ·
[Tests](#tests) · [Structure](#project-structure) · [Security](#security-notes) · [Roadmap](#roadmap) · [Team](#team)

## Overview

MeetMind records a meeting live in the browser and transcribes it in real time with Speechmatics.
An LLM (Gemini, orchestrated by LangGraph) then extracts a summary, the decisions and the tasks.
Nothing goes out automatically: the project manager approves, edits or rejects each task first.
Approved tasks become Trello cards, and their assignees are notified in the app and by email.

![MeetMind dashboard](docs/screenshots/dashboard.png)

## Features

- **Live recording and transcription**: text appears while people speak, with speaker separation. English and French (Arabic can also be selected). Participants' names are added to a custom vocabulary so they are spelled correctly.
- **AI extraction**: summary, decisions and tasks with assignee and due date, each decision and task backed by a quote from the transcript.
- **Human-in-the-loop review**: approve, edit or reject every proposed task. A review can wait for days and survives a restart.
- **Trello**: connect an account, choose a board and list, or create a board with 5 lists (Backlog, To Do, In Progress, In Review, Done).
- **Email notifications**: assignees receive their approved tasks; workspace invites can be emailed too.
- **Workspaces and roles**: Project manager, Member or Viewer, joined through invite links.
- **Notification bell**: a meeting is ready to review, or a task was assigned to you.
- **Google sign-in**, next to email and password.
- **Dashboard**: meetings this month, tasks to review, in progress and overdue, upcoming deadlines.

## Screenshots

| | |
| --- | --- |
| **New meeting**: language and participants, before recording<br>![New meeting form](docs/screenshots/recording.png) | **Extraction**: decisions and proposed tasks with their quotes<br>![Extracted decisions and proposed tasks](docs/screenshots/review.png) |
| **Tasks**: filters, assignees, due dates and status<br>![Task list](docs/screenshots/tasks.png) | **Trello**: approved tasks as cards on a 5-list board<br>![Trello board with approved tasks](docs/screenshots/trello.png) |

## Architecture

```mermaid
flowchart LR
    Browser["Browser<br/>Next.js, port 3000"]
    API["NestJS API, port 4000<br/>JWT, TypeORM"]
    DB[("PostgreSQL")]
    AI["FastAPI ai-service, port 8000<br/>LangGraph"]
    SM["Speechmatics<br/>real-time API"]
    LLM["Gemini"]
    Trello["Trello API"]
    SMTP["SMTP server<br/>e.g. Gmail"]
    Google["Google OAuth"]

    Browser <-->|"REST + socket.io<br/>audio up, transcript down"| API
    API <-->|"app data"| DB
    API <-->|"WebSocket: audio, transcript<br/>HTTP: extract, resume"| AI
    AI <-->|"WebSocket"| SM
    AI <-->|"structured output"| LLM
    AI <-->|"LangGraph checkpoints"| DB
    API -->|"cards, boards"| Trello
    API -->|"emails"| SMTP
    API <-->|"sign-in"| Google
```

**Live recording.** The browser captures the microphone as 16 kHz mono PCM and streams it to the backend over
socket.io. The backend checks the user's role and relays the audio to the ai-service, which holds the real-time
Speechmatics session. Partial and final text comes back the same way; only final segments are saved. The browser
never contacts Speechmatics, Gemini or the ai-service directly, so their keys stay on the server.

**Extraction graph.** When the recording stops, the backend calls `POST /extract` and a LangGraph graph starts:

```mermaid
flowchart LR
    S(["Transcript"]) --> E["extract<br/>Gemini proposes"]
    E --> H{{"human_review<br/>interrupt: graph paused"}}
    H -->|"POST /resume<br/>approve, edit, reject"| F["finalize<br/>applies the review"]
    F --> D(["Approved tasks"])
```

The `extract` node asks Gemini for structured output. The `human_review` node calls `interrupt()`, which pauses the
graph and saves its state in PostgreSQL (one thread per meeting). When the project manager submits the review,
`POST /resume` continues from that exact point. The backend then saves the tasks, creates the Trello cards and
notifies the assignees.

## Tech stack

| Service | Main technologies |
| --- | --- |
| **frontend** | Next.js 16.5.1, React 19.3.0, TypeScript 5.9.3, Tailwind CSS 4.3.3, socket.io-client 4.8.4 |
| **backend** | NestJS 12.1.2, TypeScript 6.0.3, TypeORM 1.1.2, pg 8.23.1, Passport 0.7.0 (JWT, Google OAuth 2.0), NestJS WebSockets 12.6.3 (socket.io), Nodemailer 11.1.0, Jest 30.5.2 |
| **ai-service** | Python 3.13, FastAPI 0.168.4, Uvicorn 0.58.0, LangGraph 1.3.6 with its Postgres checkpointer 3.2.1, langchain-google-genai 4.5.4, speechmatics-rt 1.3.0, Pydantic 2.14.4 |
| **database** | PostgreSQL 16, shared: backend tables in `public`, LangGraph checkpoints in `langgraph` |

## Roles and permissions

Roles are set per workspace: the same person can be a project manager in one and a viewer in another.

| Action | Project manager | Member | Viewer |
| --- | :---: | :---: | :---: |
| See the dashboard, meetings, transcripts and tasks | ✅ | ✅ | ✅ |
| Create, edit, delete and record meetings | ✅ | ❌ | ❌ |
| Review extracted tasks, run the extraction again | ✅ | ❌ | ❌ |
| Change the status of a task | ✅ all tasks | ✅ own tasks | ❌ |
| Edit a task (title, assignee, due date…) | ✅ | ❌ | ❌ |
| Connect Trello, send tasks to Trello, resend emails | ✅ | ❌ | ❌ |
| Invite people, change roles, rename the workspace | ✅ | ❌ | ❌ |
| Leave the workspace | ✅ if another manager remains | ✅ | ✅ |

Anyone signed in can create a workspace and becomes its project manager.

## Getting started

Commands are for Windows PowerShell; bash equivalents are given where they differ.

### 1. Prerequisites

- **Node.js** 22.22.3+ or 24.15+ (developed with 24.18)
- **Python** 3.13
- **PostgreSQL** 16, running locally
- **Git**

| External account | Needed for | How to get it |
| --- | --- | --- |
| Speechmatics | **Required** to record | Create an API key on the [Speechmatics portal](https://portal.speechmatics.com) |
| Gemini | **Required** for extraction and review | Create an API key in [Google AI Studio](https://aistudio.google.com/apikey) |
| Trello | Optional: cards | Create a Power-Up in the [Trello admin](https://trello.com/power-ups/admin), generate its API key and add `http://localhost:3000` to the allowed origins |
| Gmail app password | Optional: emails | Turn on 2-step verification, then create an [app password](https://myaccount.google.com/apppasswords) (any other SMTP server works) |
| Google OAuth | Optional: Google sign-in | [Google Cloud console](https://console.cloud.google.com/apis/credentials) → Credentials → OAuth client ID (web), with redirect URI `http://localhost:4000/auth/google/callback` |

An optional feature is simply off while its variables are empty.

### 2. Clone and create the database

```powershell
git clone https://github.com/saoussen123/meetmind.git
cd meetmind
psql -U postgres -c "CREATE DATABASE meetmind;"
```

If `psql` is not found, create an empty database named `meetmind` in pgAdmin.

The configuration needs a few random secrets. Run this once for each of `JWT_SECRET`, `AI_SERVICE_SECRET` and
`TRELLO_TOKEN_ENC_KEY`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. ai-service (port 8000)

From the repository root:

```powershell
cd ai-service
py -3.13 -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

<details>
<summary>bash</summary>

```bash
cd ai-service
python3.13 -m venv venv
./venv/bin/python -m pip install -r requirements.txt
cp .env.example .env
```

</details>

Fill in `ai-service/.env`:

| Variable | Purpose |
| --- | --- |
| `SPEECHMATICS_API_KEY` | Real-time transcription |
| `SPEECHMATICS_RT_URL` | Optional: regional Speechmatics endpoint |
| `AI_SERVICE_SECRET` | Shared secret: same value as in `backend/.env` |
| `MAX_CONCURRENT_SESSIONS` | Simultaneous recordings allowed (the Speechmatics free tier allows 2) |
| `GOOGLE_API_KEY` | Gemini API key |
| `LLM_MODEL` | Name of a Gemini model available to that key |
| `DATABASE_URL` | PostgreSQL connection string, same database as the backend |

Run:

```powershell
.\venv\Scripts\python.exe -m uvicorn app.main:app --port 8000 --reload
```

In bash: `./venv/bin/python -m uvicorn app.main:app --port 8000 --reload`.

To check it, open <http://localhost:8000/health>: it says whether each key is set and the database is reachable.

### 4. backend (port 4000)

In a second terminal, from the repository root:

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

In bash, use `cp` instead of `Copy-Item`. Fill in `backend/.env`:

| Variable | Purpose |
| --- | --- |
| `PORT` | Port of the API |
| `FRONTEND_URL` | Address of the web app (CORS, links in emails, redirects) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | PostgreSQL connection |
| `DB_MIGRATIONS_RUN` | `true`: pending migrations are applied when the backend starts |
| `DB_SYNCHRONIZE` | Keep `false`: the schema comes from the migrations |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Signing key and lifetime of the login tokens |
| `AI_SERVICE_URL` | WebSocket address of the ai-service |
| `AI_SERVICE_SECRET` | Shared secret: same value as in `ai-service/.env` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | Optional: Google sign-in (all three are needed) |
| `TRELLO_API_KEY` | Optional: API key of the Trello Power-Up |
| `TRELLO_TOKEN_ENC_KEY` | Optional, with Trello: encrypts the stored Trello tokens (32 bytes) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Optional: mail server and sender |
| `DEMO_INBOX` | Optional: receives the emails of the demo accounts (see [Demo](#demo)) |

Apply the migrations and run:

```powershell
npm run migration:run
npm run start:dev
```

### 5. frontend (port 3000)

In a third terminal, from the repository root:

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

In bash, use `cp` instead of `Copy-Item`.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | Address of the backend; can stay empty for `http://localhost:4000` |

Open <http://localhost:3000> and create an account, or load the [demo](#demo).

### Start order

PostgreSQL → **ai-service** (8000) → **backend** (4000) → **frontend** (3000), each in its own terminal.

## Demo

One command fills the database of `backend/.env` with a workspace ready to present: 4 accounts, 4 meetings, tasks,
notifications, and one real review waiting to be approved. PostgreSQL must be running, the migrations applied and
the ai-service installed and configured.

```powershell
cd backend
npm run seed:demo
```

Run it again to start over: only the "MeetMind Demo" workspace is recreated and the four accounts are reset. It
sends no email, creates no Trello card, and refuses to run with `NODE_ENV=production`.

### Accounts

| Name | Job title | Role | Email | With `DEMO_INBOX=you@example.com` |
| --- | --- | --- | --- | --- |
| Saoussen Mraihi | Project lead | Project manager | `pm@example.com` | `you+pm@example.com` |
| Feriel Aouida | Developer | Member | `dev@example.com` | `you+feriel@example.com` |
| Adam adam | Engineer | Member | `eng@example.com` | `you+adam@example.com` |
| Jury | Reviewer | Viewer | `jury@example.com` | `you+jury@example.com` |

Password for all four: `Demo1234!`, or the value of the `DEMO_PASSWORD` environment variable when the seed runs.

### Scenario

Start the three services, then:

1. **Sign in as Saoussen** (project manager). The dashboard shows 1 meeting and 3 tasks to review.
2. **Open "Sprint planning"**: transcript, summary, decision and tasks of a finished meeting.
3. **Review "Réunion de suivi"**: approve, edit or reject the 3 proposed tasks.
4. **Open Tasks**: the approved tasks are there, and an older one is overdue.
5. **Sign in as Feriel** in a private window: new notification, "My tasks", change a status.
6. **Sign in as Jury**: everything in the workspace is visible, nothing can be changed.

### Optional preparation

- **Trello**: connect it as Saoussen in Settings. The connection survives a new seed, but the default board does
  not: choose it again, or pick a board during the review.
- **Real emails**: `@example.com` addresses receive nothing. Set up SMTP and set `DEMO_INBOX` in `backend/.env` to a
  mailbox you can open, then run the seed again. The accounts then use plus-addresses of that mailbox (last column),
  which Gmail and Outlook support. The sign-in emails change too; the seed prints them.
- **SMTP without `DEMO_INBOX`**: approving tasks still sends to `@example.com`, and the sender gets bounce messages.

## Tests

| Service | Command (from its folder) | Result |
| --- | --- | --- |
| backend, unit and integration | `npm test` | 359 tests in 18 suites, all passing |
| backend, end-to-end | `npm run test:e2e` | 1 test, passing |
| ai-service | `.\venv\Scripts\python.exe -m pytest` | 17 tests, all passing |
| frontend | `npm run lint` and `npm run build` | No automated tests: lint, type check and build |

The backend tests need PostgreSQL and `backend/.env`; the integration suite creates and drops its own temporary
database. The ai-service tests need no key or database, only the development requirements:

```powershell
.\venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

In bash, replace `.\venv\Scripts\python.exe` with `./venv/bin/python`.

## Project structure

```text
meetmind/
├── frontend/               Next.js web app
│   ├── public/audio/       microphone capture (AudioWorklet)
│   └── src/
│       ├── app/            pages: landing, sign-in, dashboard, meetings, tasks, settings, invite
│       ├── components/     UI by feature
│       ├── lib/            API client, authentication, live recording
│       └── types/
├── backend/                NestJS API
│   ├── scripts/            demo seed
│   ├── test/               end-to-end test
│   └── src/
│       ├── common/         shared guards and decorators
│       ├── config/         database configuration
│       ├── database/       migrations
│       └── modules/        auth, workspaces, meetings, recording, extraction, tasks, trello, mail…
├── ai-service/             FastAPI service
│   ├── app/                routes, extraction graph
│   │   ├── nodes/          transcribe, extract, human_review
│   │   └── prompts/        extraction prompt
│   └── scripts/            demo review seed, tests
└── docs/screenshots/
```

More detail per service: [frontend](frontend/README.md) · [backend](backend/README.md) · [ai-service](ai-service/README.md)
(endpoints and WebSocket protocol).

## Security notes

- **Secrets** live only in `.env` files, which are ignored by Git. The committed `.env.example` files contain no secret.
- **Passwords** are hashed with bcrypt, and sessions use signed JWTs that expire.
- **Workspace isolation**: every workspace request is checked against the user's membership, and data from another
  workspace is never returned. Role guards on the API enforce the table above, not just the interface.
- **Trello tokens** are encrypted in the database with AES-256-GCM.
- **ai-service**: transcription and extraction calls must carry a secret shared with the backend.
- **Invite links** are random, single-use and expire after 7 days.

**Known limitation.** Emails are sent from a personal Gmail account, so they may land in spam. In production, the fix
is a dedicated domain with SPF, DKIM and DMARC configured.

## Roadmap

- Deploy the three services online
- Send emails from a dedicated domain
- Sync Trello → MeetMind, so moving a card updates the task (today it is one-way)
- More integrations: Jira, Slack
- Mobile app

## Team

| | GitHub |
| --- | --- |
| Saoussen Mraihi | [@saoussen123](https://github.com/saoussen123) |
| Feriel Aouida | [@ferielaouida333](https://github.com/ferielaouida333) |

TEK-UP, "projet de développement", 2026.
