"""Messages of the /ws/transcribe WebSocket (backend <-> ai-service).

Backend -> ai-service: a StartMessage (JSON), then binary PCM s16le mono chunks, then a StopMessage.
ai-service -> backend: started, partial / final TranscriptEvent, error, end (all JSON).
"""

from typing import Literal, Optional

from pydantic import BaseModel, Field

Language = Literal["en", "fr", "ar"]


class StartMessage(BaseModel):
    type: Literal["start"]
    meetingId: str = Field(min_length=1, max_length=64)
    language: Language = "en"
    # Raw PCM signed 16-bit little-endian, mono
    sampleRate: int = Field(default=16000, ge=8000, le=48000)


class StopMessage(BaseModel):
    type: Literal["stop"]


class TranscriptEvent(BaseModel):
    type: Literal["partial", "final"]
    text: str
    speaker: Optional[str] = None  # "S1", "S2"… from speaker diarization, None when unknown
    startTime: float  # seconds from the start of the audio stream
    endTime: float


class StartedEvent(BaseModel):
    type: Literal["started"] = "started"


class ErrorEvent(BaseModel):
    type: Literal["error"] = "error"
    code: str
    message: str


class EndEvent(BaseModel):
    type: Literal["end"] = "end"
