"""Real-time transcription with Speechmatics (speechmatics-rt SDK).

One SpeechmaticsSession = one Speechmatics real-time session. Results are pushed as
plain dicts (see schemas.py) into an asyncio.Queue that the WebSocket endpoint drains.
The session must always be closed (stop on "stop", close on error or disconnect): the
free tier only allows 2 concurrent sessions.
"""

import asyncio
import logging
from typing import Any, Optional

from speechmatics.rt import (
    AsyncClient,
    AudioEncoding,
    AudioFormat,
    ServerMessageType,
    SpeakerDiarizationConfig,
    TranscriptionConfig,
)

from app.schemas import ErrorEvent, TranscriptEvent
from app.vocabulary import build_additional_vocab

logger = logging.getLogger("ai-service.transcribe")

# Seconds Speechmatics may wait before finalising words (0.7 to 4): lower = faster finals
MAX_DELAY = 1.5
STOP_TIMEOUT_SECONDS = 15


def results_to_segments(results: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Splits the words of an AddTranscript message into one segment per speaker turn.

    Punctuation is glued to the previous word (Speechmatics "attaches_to": "previous").
    """
    segments: list[dict[str, Any]] = []
    current: Optional[dict[str, Any]] = None

    for result in results:
        alternatives = result.get("alternatives") or []
        if not alternatives:
            continue
        content = (alternatives[0].get("content") or "").strip()
        if not content:
            continue
        speaker = alternatives[0].get("speaker")
        start, end = float(result.get("start_time", 0.0)), float(result.get("end_time", 0.0))

        if result.get("type") == "punctuation" and current is not None:
            current["text"] += content
            current["endTime"] = max(current["endTime"], end)
            continue

        if current is None or speaker != current["speaker"]:
            current = {"text": content, "speaker": speaker, "startTime": start, "endTime": end}
            segments.append(current)
        else:
            current["text"] += " " + content
            current["endTime"] = end

    return segments


def _first_speaker(results: list[dict[str, Any]]) -> Optional[str]:
    for result in results:
        alternatives = result.get("alternatives") or []
        if alternatives and alternatives[0].get("speaker"):
            return alternatives[0]["speaker"]
    return None


class SpeechmaticsSession:
    def __init__(
        self,
        *,
        api_key: str,
        url: Optional[str],
        language: str,
        sample_rate: int,
        events: "asyncio.Queue[dict[str, Any]]",
        vocabulary: Optional[list[str]] = None,
    ) -> None:
        self._language = language
        self._sample_rate = sample_rate
        # Team names and product words (DEFAULT_VOCAB) + the names sent by the backend
        self._additional_vocab = build_additional_vocab(vocabulary)
        self._events = events
        self._client = AsyncClient(api_key=api_key, url=url or None)
        self._closed = False
        # Set when Speechmatics reports a fatal Error: the endpoint then stops forwarding audio
        self.failed = False

        # SDK handlers must be synchronous: they only enqueue
        self._client.on(ServerMessageType.ADD_PARTIAL_TRANSCRIPT, self._on_partial)
        self._client.on(ServerMessageType.ADD_TRANSCRIPT, self._on_final)
        self._client.on(ServerMessageType.ERROR, self._on_error)

    async def start(self) -> None:
        await self._client.start_session(
            transcription_config=TranscriptionConfig(
                language=self._language,
                enable_partials=True,
                max_delay=MAX_DELAY,
                diarization="speaker",
                speaker_diarization_config=SpeakerDiarizationConfig(max_speakers=10),
                # None rather than []: no vocabulary means the field is not sent at all
                additional_vocab=self._additional_vocab or None,
            ),
            audio_format=AudioFormat(
                encoding=AudioEncoding.PCM_S16LE,
                sample_rate=self._sample_rate,
                chunk_size=4096,
            ),
        )

    async def send_audio(self, chunk: bytes) -> None:
        await self._client.send_audio(chunk)

    async def stop(self) -> None:
        """EndOfStream, then waits for the last finals (EndOfTranscript) and closes."""
        try:
            await asyncio.wait_for(self._client.stop_session(), timeout=STOP_TIMEOUT_SECONDS)
        finally:
            await self.close()

    async def close(self) -> None:
        """Closes the Speechmatics connection without waiting (safe to call twice)."""
        if self._closed:
            return
        self._closed = True
        try:
            await self._client.close()
        except Exception:  # noqa: BLE001 - closing must never raise
            logger.warning("Error while closing the Speechmatics session", exc_info=True)

    # ===== Speechmatics events =====

    def _on_partial(self, message: dict[str, Any]) -> None:
        metadata = message.get("metadata") or {}
        text = (metadata.get("transcript") or "").strip()
        if not text:
            return
        event = TranscriptEvent(
            type="partial",
            text=text,
            speaker=_first_speaker(message.get("results") or []),
            startTime=float(metadata.get("start_time", 0.0)),
            endTime=float(metadata.get("end_time", 0.0)),
        )
        self._events.put_nowait(event.model_dump())

    def _on_final(self, message: dict[str, Any]) -> None:
        for segment in results_to_segments(message.get("results") or []):
            self._events.put_nowait(TranscriptEvent(type="final", **segment).model_dump())

    def _on_error(self, message: dict[str, Any]) -> None:
        self.failed = True
        code = str(message.get("type") or "transcription_error")
        reason = str(message.get("reason") or "Speechmatics reported an error")
        logger.error("Speechmatics error (%s): %s", code, reason)
        self._events.put_nowait(ErrorEvent(code=code, message=reason).model_dump())
