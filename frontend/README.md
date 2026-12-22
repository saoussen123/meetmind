# MeetMind frontend

Next.js app for MeetMind: landing page, sign-in, dashboard, meetings with live recording, the
review of extracted decisions and tasks, the task board, settings and workspace invites.
It talks only to the backend API.

## Setup

```bash
cd frontend
npm install
cp .env.example .env.local   # optional: NEXT_PUBLIC_API_URL, defaults to http://localhost:4000
```

## Run

```bash
npm run dev                  # http://localhost:3000
npm run build && npm run start
```

## Checks

```bash
npm run lint
npm run build
```
