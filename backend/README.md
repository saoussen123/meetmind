# MeetMind backend

NestJS API used by the MeetMind frontend. It handles accounts (email/password and Google SSO),
workspaces and roles (Project manager, Member, Viewer), meetings, live recording (relayed to the
ai-service), the review of extracted decisions and tasks, Trello export and assignee emails.
Data lives in PostgreSQL and the schema is managed with TypeORM migrations (no `synchronize`).

## Setup

Node.js 22+ and PostgreSQL 16 are required.

```bash
cd backend
npm install
cp .env.example .env      # then fill in the values (never commit .env)
npm run migration:run
```

Every variable is described in [.env.example](.env.example). Google SSO, Trello and email are
optional: when their variables are empty the feature is turned off (Google SSO logs a warning at startup).

## Run

```bash
npm run start:dev         # http://localhost:4000, restarts on change
npm run build && npm run start:prod
```

The ai-service must be running at `AI_SERVICE_URL` for recording and extraction.

## Checks

```bash
npm test                  # unit and integration tests (the integration suite creates and drops a temporary database)
npm run test:e2e
npm run lint
npm run build
```

## Migrations

```bash
npm run migration:show
npm run migration:generate -- src/database/migrations/<Name>
npm run migration:run
npm run migration:revert
```
