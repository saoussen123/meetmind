"""Due dates and assignees of the extraction: the reference date given to Gemini and the safety net after its answer.

No network: the LLM is replaced by a fake. Usage (from ai-service/, venv active):
    python -m pytest scripts/test_extract_dates.py
"""

import datetime as dt
import logging
import sys
from pathlib import Path
from typing import Any

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.nodes import extract as extract_node  # noqa: E402
from app.schemas import ExtractionResult, ExtractRequest  # noqa: E402

# Monday 2026-12-21, 09:30 in Tunis (UTC+1)
STARTED_AT = "2026-12-21T08:30:00Z"


def meeting(**overrides: Any) -> ExtractRequest:
    data: dict[str, Any] = {
        "meetingId": "meeting-1",
        "language": "en",
        "meetingStartedAt": STARTED_AT,
        "timezone": "Africa/Tunis",
        "participants": ["Saoussen"],
        "transcript": [{"speaker": "S1", "text": "Saoussen, send the mockups before Friday.", "startTime": 0}],
    }
    data.update(overrides)
    return ExtractRequest.model_validate(data)


def task(title: str, due: Any) -> dict[str, Any]:
    return {"title": title, "dueDate": due, "sourceQuote": f"{title}."}


class FakeLlm:
    def __init__(self, answer: Any) -> None:
        self.answer = answer
        self.prompts: list[str] = []

    def invoke(self, prompt: str) -> Any:
        self.prompts.append(prompt)
        return self.answer


@pytest.fixture
def llm(monkeypatch: pytest.MonkeyPatch):
    def use(answer: Any) -> FakeLlm:
        fake = FakeLlm(answer)
        monkeypatch.setattr(extract_node, "get_structured_llm", lambda: fake)
        return fake

    return use


def test_prompt_gives_the_meeting_date_weekday_and_timezone() -> None:
    prompt = extract_node.build_prompt(meeting())
    assert prompt.startswith("Today is Monday, 2026-12-21 (the meeting date, timezone Africa/Tunis).")
    assert "Always output due dates as YYYY-MM-DD with the full 4-digit year." in prompt
    assert '"next Monday" -> 2026-12-28' in prompt


def test_reference_date_is_the_recording_day_in_the_timezone() -> None:
    # 23:30 UTC on Sunday is already Monday in Tunis
    assert extract_node.reference_date(meeting(meetingStartedAt="2026-12-20T23:30:00Z")) == dt.date(2026, 12, 21)
    # Without the start instant: meetingDate (an older backend)
    assert extract_node.reference_date(meeting(meetingStartedAt=None, meetingDate="2026-12-07")) == dt.date(2026, 12, 7)


def test_unknown_timezone_is_refused() -> None:
    with pytest.raises(ValueError):
        meeting(timezone="Mars/Olympus")


def test_wrong_year_is_dropped_and_a_plausible_date_kept(llm, caplog: pytest.LogCaptureFixture) -> None:
    llm(
        ExtractionResult(
            summary="S",
            tasks=[
                task("Wrong year", "2016-12-26"),
                task("Next Monday", "2026-12-28"),
                task("Too far", "2028-01-05"),
                task("Same day", "2026-12-21"),
                task("Not a date", "Friday"),
                task("No date", None),
            ],
        )
    )

    with caplog.at_level(logging.WARNING, logger="ai-service.extract"):
        result = extract_node.extract(meeting())

    assert {t.title: t.dueDate for t in result.tasks} == {
        "Wrong year": None,
        "Next Monday": "2026-12-28",
        "Too far": None,
        "Same day": "2026-12-21",
        "Not a date": None,
        "No date": None,
    }
    warnings = " ".join(record.getMessage() for record in caplog.records)
    assert "'Wrong year'" in warnings and "before the meeting date 2026-12-21" in warnings
    assert "'Too far'" in warnings and "more than a year after" in warnings


def test_a_dict_answer_is_checked_too(llm) -> None:
    llm({"summary": "S", "decisions": [], "tasks": [task("Wrong year", "2016-12-26")]})
    assert extract_node.extract(meeting()).tasks[0].dueDate is None


@pytest.mark.parametrize(
    ("due", "kept"),
    [("2027-12-21", True), ("2027-12-22", False), ("2026-12-20", False), ("2026-02-30", False), ("26-12-28", False)],
)
def test_plausible_due_date_bounds(due: str, kept: bool) -> None:
    value, problem = extract_node.plausible_due_date(due, dt.date(2026, 12, 21))
    assert (value == due) is kept
    assert (problem is None) is kept


def test_prompt_assigns_named_people_who_are_not_participants() -> None:
    prompt = extract_node.build_prompt(meeting())
    assert "even if they are NOT in the\n   participants list" in prompt
    assert "never an email address" in prompt


def test_an_email_as_assignee_name_becomes_a_name(llm) -> None:
    llm(
        ExtractionResult(
            summary="S",
            tasks=[
                {**task("Fix the login bug", None), "assigneeName": "saoussen@gmail.com"},
                {**task("Write the Readme", None), "assigneeName": "Feriel"},
            ],
        )
    )
    first, second = extract_node.extract(meeting()).tasks
    assert (first.assigneeName, first.assigneeEmail) == ("Saoussen", "saoussen@gmail.com")
    assert (second.assigneeName, second.assigneeEmail) == ("Feriel", None)
