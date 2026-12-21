"""Schemas of the ai-service (backend <-> ai-service).

/ws/transcribe: the backend sends a StartMessage (JSON), then binary PCM s16le mono chunks,
then a StopMessage; the ai-service answers started, partial / final TranscriptEvent, error, end.

POST /extract and POST /resume: ExtractRequest -> ExtractionResult, ResumeRequest -> FinalResult.
"""

import datetime as dt
from typing import Annotated, Literal, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, Field, field_validator, model_validator

Language = Literal["en", "fr", "ar"]
# Time zone of the meetings: relative dates ("Friday") are resolved in it
DEFAULT_TIMEZONE = "Africa/Tunis"


class StartMessage(BaseModel):
    type: Literal["start"]
    meetingId: str = Field(min_length=1, max_length=64)
    language: Language = "en"
    # Raw PCM signed 16-bit little-endian, mono
    sampleRate: int = Field(default=16000, ge=8000, le=48000)
    # Names to spell right (the meeting's participants and the user): Speechmatics additional_vocab
    vocabulary: list[Annotated[str, Field(max_length=100)]] = Field(default_factory=list, max_length=200)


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


# ===== Extraction (POST /extract, POST /resume) =====


class TranscriptLine(BaseModel):
    speaker: Optional[str] = None
    text: str
    startTime: float = 0


class ExtractRequest(BaseModel):
    meetingId: str = Field(min_length=1, max_length=64)  # also the LangGraph thread_id
    language: Language = "en"
    # Day of the meeting ("YYYY-MM-DD"): the reference day when meetingStartedAt is absent
    meetingDate: Optional[dt.date] = None
    # When the meeting was recorded (ISO): the AI's "today", read in `timezone`
    meetingStartedAt: Optional[dt.datetime] = None
    timezone: str = Field(default=DEFAULT_TIMEZONE, max_length=64)
    participants: list[str] = Field(default_factory=list, max_length=50)
    transcript: list[TranscriptLine] = Field(default_factory=list)

    @field_validator("timezone")
    @classmethod
    def _known_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError) as error:
            raise ValueError(f"unknown time zone: {value}") from error
        return value


# The three models below are also the structured output asked to Gemini:
# the descriptions are part of the instructions it receives.


class Decision(BaseModel):
    text: str = Field(description="The decision, as one short sentence in the meeting language.")
    sourceQuote: str = Field(description="The exact sentence of the transcript where the decision was made.")


class Task(BaseModel):
    title: str = Field(description="Short imperative title of the task, in the meeting language.")
    description: Optional[str] = Field(default=None, description="Extra details that were said, or null.")
    assigneeName: Optional[str] = Field(
        default=None,
        description="The name of the person asked to do it, as spoken (also when not a participant); never an email; null if nobody is named.",
    )
    assigneeEmail: Optional[str] = Field(
        default=None, description="The assignee's email, only when their name matches an email in the participants list."
    )
    dueDate: Optional[str] = Field(
        default=None, description="Due date as YYYY-MM-DD, only if a deadline was said; null otherwise."
    )
    sourceQuote: str = Field(description="The exact sentence of the transcript where the task was given.")

    @field_validator("dueDate")
    @classmethod
    def _iso_date_or_none(cls, value: Optional[str]) -> Optional[str]:
        # A date the model could not express as YYYY-MM-DD is dropped rather than guessed
        if value is None or not value.strip():
            return None
        try:
            return dt.date.fromisoformat(value.strip()).isoformat()
        except ValueError:
            return None


class ExtractionResult(BaseModel):
    summary: str = Field(description="A short summary of the meeting (3 to 5 sentences), in the meeting language.")
    decisions: list[Decision] = Field(default_factory=list)
    tasks: list[Task] = Field(default_factory=list)


ReviewAction = Literal["approve", "edit", "reject"]


class ReviewItem(BaseModel):
    """The user's choice for the proposed task at position `index` (0-based, order of ExtractionResult.tasks)."""

    index: int = Field(ge=0)
    action: ReviewAction
    # Only with "edit": the fields sent replace the proposal's (null clears an optional one)
    title: Optional[str] = Field(default=None, min_length=1, max_length=300)
    description: Optional[str] = Field(default=None, max_length=2000)
    assigneeName: Optional[str] = Field(default=None, max_length=200)
    assigneeEmail: Optional[str] = Field(default=None, max_length=254)
    dueDate: Optional[dt.date] = None

    @model_validator(mode="after")
    def _edit_fields_only_with_edit(self) -> "ReviewItem":
        edited = self.model_fields_set - {"index", "action"}
        if edited and self.action != "edit":
            raise ValueError(f"fields {sorted(edited)} can only be sent with action 'edit'")
        if self.action == "edit" and "title" in self.model_fields_set and self.title is None:
            raise ValueError("an edited task must keep a title")
        return self


class ResumeRequest(BaseModel):
    meetingId: str = Field(min_length=1, max_length=64)
    review: list[ReviewItem]


class FinalTask(Task):
    index: int  # position in the proposals


class FinalResult(BaseModel):
    summary: str
    decisions: list[Decision]
    approved: list[FinalTask]  # approved as proposed or edited
    rejected: list[int]  # indexes of the rejected proposals
