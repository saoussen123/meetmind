"""human_review node: pauses the graph with the proposals (interrupt) until the user's review arrives (resume)."""

from typing import Any

from langgraph.types import interrupt
from pydantic import TypeAdapter

from app.schemas import ReviewItem

_review_adapter = TypeAdapter(list[ReviewItem])


class InvalidReviewError(ValueError):
    """The review does not give exactly one valid action for every proposed task."""


def validate_review(review: Any, task_count: int) -> list[ReviewItem]:
    items = _review_adapter.validate_python(review)
    indexes = [item.index for item in items]
    if len(set(indexes)) != len(indexes):
        raise InvalidReviewError("Each task can only be reviewed once.")
    if set(indexes) != set(range(task_count)):
        raise InvalidReviewError(f"Every proposed task (0 to {task_count - 1}) needs exactly one action.")
    return items


def human_review_node(state: dict[str, Any]) -> dict[str, Any]:
    # LangGraph runs this node again from the top on resume: nothing happens before interrupt()
    proposals = state["proposals"]
    review = interrupt(proposals)
    items = validate_review(review, len(proposals["tasks"]))
    # Only the fields that were sent: an edit changes those and keeps the others
    return {"review": [item.model_dump(mode="json", exclude_unset=True) for item in items]}
