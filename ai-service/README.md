# MeetMind ai-service

FastAPI service that transcribes meetings in real time with Speechmatics, then extracts their
decisions and tasks with Gemini (LangGraph, with a human review in the middle).
Only the backend talks to it; the browser never does.

## Setup (Windows, PowerShell)

Python 3.9+ is required (3.13 recommended). `python` may only be the Microsoft Store alias: use the `py` launcher.

```powershell
cd ai-service
py -3.13 -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env   # then fill in the values
```

`.env` (never commit it):

| Key | Value |
|---|---|
| `SPEECHMATICS_API_KEY` | Real-time API key from the Speechmatics portal |
| `SPEECHMATICS_RT_URL` | Optional region endpoint, e.g. `wss://eu.rt.speechmatics.com/v2` |
| `AI_SERVICE_SECRET` | Long random string, **same value** as `AI_SERVICE_SECRET` in `backend/.env` |
| `MAX_CONCURRENT_SESSIONS` | `2` on the Speechmatics free tier |
| `GOOGLE_API_KEY` | Gemini API key (Google AI Studio) |
| `LLM_MODEL` | A Gemini model available to that key (Google retires old models for new keys: if `/extract` fails with a 404 in the logs, pick a current one) |
| `DATABASE_URL` | `postgresql://user:password@localhost:5432/meetmind`: the backend's database. The LangGraph checkpointer creates its tables in a separate `langgraph` schema at startup |

## Run

```powershell
.\venv\Scripts\Activate.ps1
uvicorn app.main:app --port 8000 --reload
```

Check it: `Invoke-RestMethod http://localhost:8000/health` returns `speechmaticsConfigured`, `secretConfigured`, `llmConfigured` and `checkpointerReady` (true / false, never the values).

## Endpoints

- `GET /health`
- `WS /ws/transcribe`. Header `X-AI-Service-Secret` (otherwise the handshake is refused). Protocol:
  1. Client sends `{"type": "start", "meetingId": "...", "language": "en" | "fr" | "ar", "sampleRate": 16000}`.
  2. Server answers `{"type": "started"}`. The client then sends binary chunks of raw PCM, signed 16-bit little-endian, mono.
  3. Server sends `{"type": "partial" | "final", "text", "speaker", "startTime", "endTime"}`. Speakers are `S1`, `S2`… from Speechmatics diarization; final segments are split per speaker turn.
  4. Client sends `{"type": "stop"}`. The server sends the last finals, then `{"type": "end"}`, and closes.
  5. On failure the server sends `{"type": "error", "code", "message"}` and closes. Codes: `bad_request`, `not_configured`, `busy`, `speechmatics_auth`, `speechmatics_unavailable`, `transcription_failed`, or a Speechmatics error type such as `quota_exceeded`.

The Speechmatics session is closed on stop, error and disconnect: the free tier only allows 2 at a time.

### Extraction (LangGraph: `extract` → `human_review` → `finalize`)

Both routes need the `X-AI-Service-Secret` header. Errors are `{"detail": {"code", "message"}}`.
One LangGraph thread per meeting (`thread_id` = meeting id), saved by the Postgres checkpointer, so the
review can come back later, even after a restart.

- `POST /extract` `{meetingId, language, meetingDate, participants[], transcript[{speaker, text, startTime}]}`:
  Gemini (structured output, one retry) proposes `{summary, decisions[{text, sourceQuote}], tasks[{title, description, assigneeName, assigneeEmail, dueDate, sourceQuote}]}`,
  then the graph pauses (`interrupt`) and the proposals are returned. A new call for the same meeting starts over.
  Errors: `400 empty_transcript`, `502 llm_failed`, `503 not_configured`.
- `POST /resume` `{meetingId, review[{index, action: approve | edit | reject, title?, description?, assigneeName?, assigneeEmail?, dueDate?}]}`:
  one action per proposed task (`index` = its position in the proposals; the fields only with `edit`).
  Returns `{summary, decisions, approved[...task, index], rejected[index]}`.
  Errors: `400 invalid_review` (the graph stays paused), `409 no_pending_review`.

The prompt is `app/prompts/extract_tasks.txt`. Neither the API key nor the model name is logged.

## Test without the backend

Stream a WAV file (PCM 16-bit mono, 16 kHz recommended) with the server running:

```powershell
python scripts/test_transcribe.py C:\path\to\sample.wav --language en
```

It prints the partials and the final segments as they arrive.

Extraction on a sample French transcript, then a review (approve, edit, reject):

```powershell
python scripts/test_extract.py
```
