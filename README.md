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
