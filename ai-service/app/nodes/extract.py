"""extract node: the transcript -> summary, decisions and proposed tasks (Gemini, structured output)."""

import datetime as dt
import logging
import re
from functools import lru_cache
from pathlib import Path
from typing import Any, Optional
from zoneinfo import ZoneInfo

from langchain_google_genai import ChatGoogleGenerativeAI

from app.schemas import ExtractionResult, ExtractRequest, Task
from app.settings import get_settings

logger = logging.getLogger("ai-service.extract")

PROMPT_FILE = Path(__file__).resolve().parent.parent / "prompts" / "extract_tasks.txt"
LANGUAGE_NAMES = {"en": "English", "fr": "French", "ar": "Arabic"}
ISO_DAY = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# One retry when Gemini's answer is missing or does not match ExtractionResult
ATTEMPTS = 2


class EmptyTranscriptError(Exception):
    """Nothing was transcribed: there is nothing to extract."""


class ExtractionFailedError(Exception):
    """Gemini did not return a valid ExtractionResult, even after the retry."""


@lru_cache
def get_structured_llm() -> Any:
    settings = get_settings()
    llm = ChatGoogleGenerativeAI(
        model=settings.llm_model,
        google_api_key=settings.google_api_key,
        temperature=0,
        timeout=90,
        max_retries=1,
    )
    return llm.with_structured_output(ExtractionResult)


def _redact(error: Exception) -> str:
    """The error message without the configured model name or the API key (they stay out of the logs)."""
    settings = get_settings()
    message = str(error)
    for secret in (settings.google_api_key.get_secret_value(), settings.llm_model):
        if secret:
            message = message.replace(secret, "***")
    return message


def _timestamp(seconds: float) -> str:
    total = max(0, int(seconds))
    return f"{total // 60:02d}:{total % 60:02d}"


def reference_date(meeting: ExtractRequest) -> dt.date:
    """The meeting's "today": the day it was recorded in its time zone, else meetingDate, else today there."""
    zone = ZoneInfo(meeting.timezone)
    if meeting.meetingStartedAt is not None:
        started = meeting.meetingStartedAt
        if started.tzinfo is None:  # a naive instant is taken as UTC
            started = started.replace(tzinfo=dt.timezone.utc)
        return started.astimezone(zone).date()
    return meeting.meetingDate or dt.datetime.now(zone).date()


def plausible_due_date(due: Optional[str], reference: dt.date) -> tuple[Optional[str], Optional[str]]:
    """(the due date or None, the reason it was dropped): a wrong year shows up as a date before the meeting or far after it."""
    if due is None:
        return None, None
    if not ISO_DAY.match(due):
        return None, "not a YYYY-MM-DD date"
    try:
        day = dt.date.fromisoformat(due)
    except ValueError:
        return None, "not a valid date"
    if day < reference:
        return None, f"before the meeting date {reference.isoformat()}"
    if day > _one_year_after(reference):
        return None, f"more than a year after the meeting date {reference.isoformat()}"
    return due, None


def _one_year_after(day: dt.date) -> dt.date:
    try:
        return day.replace(year=day.year + 1)
    except ValueError:  # 29 February
        return day.replace(year=day.year + 1, day=28)


def check_due_dates(result: ExtractionResult, reference: dt.date) -> ExtractionResult:
    """Safety net after Gemini: an implausible due date is set to null (with a warning), never guessed."""
    tasks: list[Task] = []
    for task in result.tasks:
        due, problem = plausible_due_date(task.dueDate, reference)
        if problem:
            logger.warning("due date %r dropped for task %r: %s", task.dueDate, task.title[:80], problem)
        tasks.append(task if due == task.dueDate else task.model_copy(update={"dueDate": due}))
    return result.model_copy(update={"tasks": tasks})


def name_from_email(email: str) -> str:
    """saoussen.mraihi@gmail.com -> "Saoussen Mraihi" (the same rule as the backend's participant names)."""
    local = email.split("@", 1)[0]
    words = re.split(r"[._\-+]+", local)
    return " ".join(word[:1].upper() + word[1:] for word in words if word) or email


def check_assignees(result: ExtractionResult) -> ExtractionResult:
    """An email given as the assignee's name becomes a name, the email moves to assigneeEmail."""
    tasks: list[Task] = []
    for task in result.tasks:
        name = (task.assigneeName or "").strip()
        if "@" in name:
            task = task.model_copy(update={"assigneeName": name_from_email(name), "assigneeEmail": task.assigneeEmail or name})
        tasks.append(task)
    return result.model_copy(update={"tasks": tasks})


def build_prompt(meeting: ExtractRequest) -> str:
    template = PROMPT_FILE.read_text(encoding="utf-8")
    day = reference_date(meeting)
    lines = [
        f"[{_timestamp(line.startTime)}] {line.speaker or 'Speaker'}: {line.text.strip()}"
        for line in meeting.transcript
        if line.text.strip()
    ]
    return template.format(
        language_name=LANGUAGE_NAMES[meeting.language],
        reference_date=day.isoformat(),
        weekday=day.strftime("%A"),
        timezone=meeting.timezone,
        participants=", ".join(meeting.participants) if meeting.participants else "(none given)",
        transcript="\n".join(lines),
    )


def extract(meeting: ExtractRequest) -> ExtractionResult:
    if not any(line.text.strip() for line in meeting.transcript):
        raise EmptyTranscriptError("The transcript is empty.")

    prompt = build_prompt(meeting)
    llm = get_structured_llm()
    for attempt in range(1, ATTEMPTS + 1):
        try:
            result = llm.invoke(prompt)
            if result is None:
                raise ValueError("empty answer")
            parsed = result if isinstance(result, ExtractionResult) else ExtractionResult.model_validate(result)
            return check_assignees(check_due_dates(parsed, reference_date(meeting)))
        except Exception as error:  # noqa: BLE001 - invalid output, API error: retried once
            logger.warning("extraction attempt %d/%d failed: %s: %.300s", attempt, ATTEMPTS, type(error).__name__, _redact(error))
    raise ExtractionFailedError("Gemini did not return a valid extraction.")


def extract_node(state: dict[str, Any]) -> dict[str, Any]:
    meeting = ExtractRequest.model_validate(state["meeting"])
    result = extract(meeting)
    logger.info("meeting %s: %d decisions, %d tasks proposed", meeting.meetingId, len(result.decisions), len(result.tasks))
    return {"proposals": result.model_dump()}
