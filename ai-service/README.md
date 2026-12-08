# MeetMind ai-service

FastAPI service that transcribes meetings in real time with Speechmatics.
The backend streams the meeting audio to it; the browser never talks to it directly.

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

## Run

```powershell
.\venv\Scripts\Activate.ps1
uvicorn app.main:app --port 8000 --reload
```

Check it: `Invoke-RestMethod http://localhost:8000/health` returns `speechmaticsConfigured` and `secretConfigured` (true / false, never the values).

## Endpoints

- `GET /health`
- `WS /ws/transcribe`. Header `X-AI-Service-Secret` (otherwise the handshake is refused). Protocol:
  1. Client sends `{"type": "start", "meetingId": "...", "language": "en" | "fr" | "ar", "sampleRate": 16000}`.
  2. Server answers `{"type": "started"}`. The client then sends binary chunks of raw PCM, signed 16-bit little-endian, mono.
  3. Server sends `{"type": "partial" | "final", "text", "speaker", "startTime", "endTime"}`. Speakers are `S1`, `S2`… from Speechmatics diarization; final segments are split per speaker turn.
  4. Client sends `{"type": "stop"}`. The server sends the last finals, then `{"type": "end"}`, and closes.
  5. On failure the server sends `{"type": "error", "code", "message"}` and closes. Codes: `bad_request`, `not_configured`, `busy`, `speechmatics_auth`, `speechmatics_unavailable`, `transcription_failed`, or a Speechmatics error type such as `quota_exceeded`.

The Speechmatics session is closed on stop, error and disconnect: the free tier only allows 2 at a time.

## Test without the backend

Stream a WAV file (PCM 16-bit mono, 16 kHz recommended) with the server running:

```powershell
python scripts/test_transcribe.py C:\path\to\sample.wav --language en
```

It prints the partials and the final segments as they arrive.
