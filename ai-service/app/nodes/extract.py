"""extract node: the transcript -> summary, decisions and proposed tasks (Gemini, structured output)."""

import datetime as dt
import logging
from functools import lru_cache
from pathlib import Path
from typing import Any

from langchain_google_genai import ChatGoogleGenerativeAI

from app.schemas import ExtractionResult, ExtractRequest
from app.settings import get_settings

logger = logging.getLogger("ai-service.extract")

PROMPT_FILE = Path(__file__).resolve().parent.parent / "prompts" / "extract_tasks.txt"
LANGUAGE_NAMES = {"en": "English", "fr": "French", "ar": "Arabic"}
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


def build_prompt(meeting: ExtractRequest) -> str:
    template = PROMPT_FILE.read_text(encoding="utf-8")
    day = meeting.meetingDate or dt.date.today()
    lines = [
        f"[{_timestamp(line.startTime)}] {line.speaker or 'Speaker'}: {line.text.strip()}"
        for line in meeting.transcript
        if line.text.strip()
    ]
    return template.format(
        language_name=LANGUAGE_NAMES[meeting.language],
        meeting_date=day.isoformat(),
        weekday=day.strftime("%A"),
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
            return result if isinstance(result, ExtractionResult) else ExtractionResult.model_validate(result)
        except Exception as error:  # noqa: BLE001 - invalid output, API error: retried once
            logger.warning("extraction attempt %d/%d failed: %s: %.300s", attempt, ATTEMPTS, type(error).__name__, _redact(error))
    raise ExtractionFailedError("Gemini did not return a valid extraction.")


def extract_node(state: dict[str, Any]) -> dict[str, Any]:
    meeting = ExtractRequest.model_validate(state["meeting"])
    result = extract(meeting)
    logger.info("meeting %s: %d decisions, %d tasks proposed", meeting.meetingId, len(result.decisions), len(result.tasks))
    return {"proposals": result.model_dump()}
