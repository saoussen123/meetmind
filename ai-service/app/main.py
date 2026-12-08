"""MeetMind ai-service: real-time transcription for the backend.

Run (from ai-service/, venv active): uvicorn app.main:app --port 8000
"""

import asyncio
import logging
from typing import Any, Optional

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from pydantic import ValidationError
from speechmatics.rt import AuthenticationError

from app.nodes.transcribe import SpeechmaticsSession
from app.schemas import EndEvent, ErrorEvent, StartedEvent, StartMessage, StopMessage
from app.settings import get_settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("ai-service")

settings = get_settings()
app = FastAPI(title="MeetMind ai-service")

# The backend authenticates with this header (same value as AI_SERVICE_SECRET in backend/.env)
SECRET_HEADER = "x-ai-service-secret"
START_TIMEOUT_SECONDS = 10
# Close codes: 1008 = policy violation (bad secret), 1011 = server error
CLOSE_NORMAL, CLOSE_POLICY, CLOSE_ERROR = 1000, 1008, 1011

_sessions = asyncio.Semaphore(settings.max_concurrent_sessions)


@app.get("/health")
def health() -> dict[str, Any]:
    # Only says whether the keys are set, never their values
    return {
        "status": "ok",
        "speechmaticsConfigured": settings.speechmatics_configured,
        "secretConfigured": settings.secret_configured,
    }


async def _forward_events(ws: WebSocket, events: "asyncio.Queue[Optional[dict[str, Any]]]") -> None:
    """Single writer of the socket: sends queued events, closes it after "error" or "end"."""
    while True:
        event = await events.get()
        if event is None:
            return
        try:
            await ws.send_json(event)
        except Exception:  # noqa: BLE001 - the backend is gone
            return
        if event["type"] in ("error", "end"):
            await _safe_close(ws, CLOSE_ERROR if event["type"] == "error" else CLOSE_NORMAL)
            return


async def _safe_close(ws: WebSocket, code: int) -> None:
    try:
        await ws.close(code=code)
    except Exception:  # noqa: BLE001 - already closed
        pass


@app.websocket("/ws/transcribe")
async def transcribe(ws: WebSocket) -> None:
    # Rejected before accept: the handshake fails with HTTP 403
    if not settings.is_valid_secret(ws.headers.get(SECRET_HEADER)):
        logger.warning("Rejected /ws/transcribe connection: missing or invalid secret")
        await ws.close(code=CLOSE_POLICY)
        return

    await ws.accept()
    events: "asyncio.Queue[Optional[dict[str, Any]]]" = asyncio.Queue()
    sender = asyncio.create_task(_forward_events(ws, events))
    session: Optional[SpeechmaticsSession] = None
    acquired = False
    meeting_id = "?"

    def fail(code: str, message: str) -> None:
        events.put_nowait(ErrorEvent(code=code, message=message).model_dump())

    try:
        try:
            start = StartMessage.model_validate(
                await asyncio.wait_for(ws.receive_json(), timeout=START_TIMEOUT_SECONDS)
            )
        except (ValidationError, ValueError, asyncio.TimeoutError):
            fail("bad_request", 'The first message must be {"type": "start", "meetingId", "language"}.')
            return
        meeting_id = start.meetingId

        if not settings.speechmatics_configured:
            fail("not_configured", "SPEECHMATICS_API_KEY is not set in ai-service/.env.")
            return

        if _sessions.locked():
            fail("busy", "Too many recordings at the same time. Please try again in a moment.")
            return
        await _sessions.acquire()
        acquired = True

        session = SpeechmaticsSession(
            api_key=settings.speechmatics_api_key.get_secret_value(),
            url=settings.speechmatics_rt_url,
            language=start.language,
            sample_rate=start.sampleRate,
            events=events,
        )
        try:
            await session.start()
        except AuthenticationError:
            fail("speechmatics_auth", "Speechmatics rejected the API key.")
            return
        except Exception as error:  # noqa: BLE001 - connection, quota, timeout…
            logger.warning("Speechmatics session failed to start (meeting %s): %s", meeting_id, error)
            fail("speechmatics_unavailable", "Could not start the Speechmatics session.")
            return

        logger.info("Transcription started (meeting %s, %s, %d Hz)", meeting_id, start.language, start.sampleRate)
        events.put_nowait(StartedEvent().model_dump())

        while not session.failed:
            message = await ws.receive()
            if message["type"] == "websocket.disconnect":
                logger.info("Backend disconnected (meeting %s)", meeting_id)
                break
            if message.get("bytes") is not None:
                await session.send_audio(message["bytes"])
            elif message.get("text") is not None:
                try:
                    StopMessage.model_validate_json(message["text"])
                except ValidationError:
                    continue  # unknown text messages are ignored
                # EndOfStream: the last finals arrive before stop() returns
                await session.stop()
                logger.info("Transcription stopped (meeting %s)", meeting_id)
                events.put_nowait(EndEvent().model_dump())
                break
    except WebSocketDisconnect:
        logger.info("Backend disconnected (meeting %s)", meeting_id)
    except Exception:  # noqa: BLE001
        logger.exception("Transcription failed (meeting %s)", meeting_id)
        fail("transcription_failed", "The transcription stopped unexpectedly.")
    finally:
        # Always free the Speechmatics session, whatever happened
        if session is not None:
            await session.close()
        if acquired:
            _sessions.release()
        events.put_nowait(None)
        try:
            await asyncio.wait_for(sender, timeout=5)
        except asyncio.TimeoutError:
            sender.cancel()
        await _safe_close(ws, CLOSE_NORMAL)
