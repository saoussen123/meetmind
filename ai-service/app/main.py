"""MeetMind ai-service: real-time transcription and decision / task extraction for the backend.

Run (from ai-service/, venv active): uvicorn app.main:app --port 8000
"""

import asyncio
import logging
import warnings
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.types import Command
from psycopg import connect
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool
from pydantic import ValidationError
from speechmatics.rt import AuthenticationError

from app.graph import build_graph
from app.nodes.extract import EmptyTranscriptError, ExtractionFailedError
from app.nodes.human_review import InvalidReviewError, validate_review
from app.nodes.transcribe import SpeechmaticsSession
from app.schemas import (
    EndEvent,
    ErrorEvent,
    ExtractionResult,
    ExtractRequest,
    FinalResult,
    ResumeRequest,
    StartedEvent,
    StartMessage,
    StopMessage,
)
from app.settings import get_settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("ai-service")
# The HTTP clients log every request URL at INFO, and Gemini URLs contain the model name (LLM_MODEL stays out of the logs)
for _name in ("httpx", "httpx2", "httpcore", "google_genai"):
    logging.getLogger(_name).setLevel(logging.WARNING)
# Same reason: this langchain-google-genai warning quotes the model name (some models ignore the temperature)
warnings.filterwarnings("ignore", message=r"Model .* uses fixed sampling defaults", category=UserWarning)

settings = get_settings()

# The LangGraph checkpointer keeps its tables in this schema, away from the backend's (TypeORM, "public")
CHECKPOINT_SCHEMA = "langgraph"
# Set at startup when DATABASE_URL is configured and reachable
_checkpointer: Optional[PostgresSaver] = None
_graph: Any = None


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    global _checkpointer, _graph
    pool: Optional[ConnectionPool] = None
    if settings.database_configured:
        try:
            pool = await asyncio.to_thread(_open_checkpointer_pool)
            _checkpointer = PostgresSaver(pool)  # type: ignore[arg-type]
            await asyncio.to_thread(_checkpointer.setup)
            _graph = build_graph(_checkpointer)
            logger.info("extraction graph ready (checkpointer schema %s)", CHECKPOINT_SCHEMA)
        except Exception as error:  # noqa: BLE001 - /extract answers 503 until it is fixed
            # The class only: a connection error can echo the connection string
            logger.error("checkpointer unavailable: %s", type(error).__name__)
    else:
        logger.warning("DATABASE_URL is not set: /extract and /resume are disabled")
    yield
    if pool is not None:
        pool.close()


def _open_checkpointer_pool() -> ConnectionPool:
    # Synchronous psycopg: its async mode does not support the ProactorEventLoop that uvicorn uses on Windows.
    # The sync graph runs in FastAPI's thread pool (the /extract and /resume handlers are plain "def").
    url = settings.database_url.get_secret_value()
    with connect(url, autocommit=True) as conn:
        conn.execute(f'CREATE SCHEMA IF NOT EXISTS "{CHECKPOINT_SCHEMA}"')
    return ConnectionPool(
        conninfo=url,
        min_size=1,
        max_size=4,
        open=True,
        kwargs={
            "autocommit": True,
            "prepare_threshold": 0,
            "row_factory": dict_row,
            "options": f"-c search_path={CHECKPOINT_SCHEMA}",
        },
    )


app = FastAPI(title="MeetMind ai-service", lifespan=lifespan)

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
        "llmConfigured": settings.llm_configured,
        "checkpointerReady": _graph is not None,
    }


# ===== Extraction: POST /extract, POST /resume =====
# Plain "def" handlers: FastAPI runs them in its thread pool (the graph and Gemini calls are blocking).
# Errors: {"detail": {"code": ..., "message": ...}}


def _error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


def require_secret(x_ai_service_secret: Optional[str] = Header(default=None)) -> None:
    if not settings.is_valid_secret(x_ai_service_secret):
        raise _error(401, "unauthorized", "Invalid or missing X-AI-Service-Secret header.")


def _require_graph() -> Any:
    if not settings.llm_configured:
        raise _error(503, "not_configured", "GOOGLE_API_KEY or LLM_MODEL is not set on the ai-service.")
    if _graph is None:
        raise _error(503, "not_configured", "The extraction checkpointer is not available (check DATABASE_URL).")
    return _graph


def _thread(meeting_id: str) -> dict[str, Any]:
    return {"configurable": {"thread_id": meeting_id}}


@app.post("/extract", response_model=ExtractionResult, dependencies=[Depends(require_secret)])
def extract(body: ExtractRequest) -> ExtractionResult:
    """Runs the graph until the human review and returns the proposals."""
    graph = _require_graph()
    # A re-run starts from scratch: the previous proposals of this meeting are dropped
    assert _checkpointer is not None
    _checkpointer.delete_thread(body.meetingId)
    initial = {"meeting": body.model_dump(mode="json"), "proposals": None, "review": None, "final": None}
    try:
        graph.invoke(initial, _thread(body.meetingId))
    except EmptyTranscriptError as error:
        raise _error(400, "empty_transcript", str(error)) from error
    except ExtractionFailedError as error:
        raise _error(502, "llm_failed", str(error)) from error

    state = graph.get_state(_thread(body.meetingId))
    interrupts = [i for task in state.tasks for i in task.interrupts]
    if not interrupts:
        raise _error(500, "no_interrupt", "The graph did not stop for the review.")
    return ExtractionResult.model_validate(interrupts[0].value)


@app.post("/resume", response_model=FinalResult, dependencies=[Depends(require_secret)])
def resume(body: ResumeRequest) -> FinalResult:
    """Gives the user's review to the paused graph and returns the final lists."""
    graph = _require_graph()
    config = _thread(body.meetingId)
    state = graph.get_state(config)
    if "human_review" not in (state.next or ()):
        raise _error(409, "no_pending_review", "No extraction of this meeting is waiting for a review.")

    review = [item.model_dump(mode="json", exclude_unset=True) for item in body.review]
    try:
        validate_review(review, len(state.values["proposals"]["tasks"]))
    except (InvalidReviewError, ValidationError) as error:
        raise _error(400, "invalid_review", str(error)) from error

    result = graph.invoke(Command(resume=review), config)
    return FinalResult.model_validate(result["final"])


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
            vocabulary=start.vocabulary,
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
