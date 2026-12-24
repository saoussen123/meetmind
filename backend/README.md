# MeetMind backend

NestJS API of MeetMind: accounts, workspaces and roles, meetings, live recording (relayed to the ai-service),
task review, Trello and emails. Data is stored in PostgreSQL.

Installation, environment variables and the demo are in the [root README](../README.md#getting-started).

```powershell
npm install
npm run migration:run     # apply the database migrations
npm run start:dev         # http://localhost:4000, restarts on change
```

| Command | Purpose |
| --- | --- |
| `npm run build`, then `npm run start:prod` | Production build and start |
| `npm test` | Unit and integration tests |
| `npm run test:e2e` | End-to-end test |
| `npm run lint` | Lint |
| `npm run seed:demo` | Load the [demo](../README.md#demo) |
| `npm run migration:generate -- src/database/migrations/<Name>` | Create a migration from entity changes |
| `npm run migration:show`, `npm run migration:revert` | List migrations, undo the last one |
