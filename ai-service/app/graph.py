"""Extraction graph: extract -> human_review (interrupt until the user's review) -> finalize.

One thread per meeting (thread_id = meetingId), saved by the Postgres checkpointer, so the
review can come back hours later and survive a restart of the ai-service.
"""

from typing import Any, Optional, TypedDict

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph

from app.nodes.extract import extract_node
from app.nodes.human_review import human_review_node


class ExtractionState(TypedDict):
    meeting: dict[str, Any]  # ExtractRequest
    proposals: Optional[dict[str, Any]]  # ExtractionResult
    review: Optional[list[dict[str, Any]]]  # ReviewItem[] (only the fields sent)
    final: Optional[dict[str, Any]]  # FinalResult


EDITABLE_FIELDS = ("title", "description", "assigneeName", "assigneeEmail", "dueDate")


def finalize_node(state: ExtractionState) -> dict[str, Any]:
    proposals = state["proposals"] or {}
    tasks = proposals.get("tasks", [])
    approved, rejected = [], []
    for item in sorted(state["review"] or [], key=lambda r: r["index"]):
        index = item["index"]
        if item["action"] == "reject":
            rejected.append(index)
            continue
        task = dict(tasks[index])
        if item["action"] == "edit":
            task.update({field: item[field] for field in EDITABLE_FIELDS if field in item})
        approved.append({**task, "index": index})
    return {
        "final": {
            "summary": proposals.get("summary", ""),
            "decisions": proposals.get("decisions", []),
            "approved": approved,
            "rejected": rejected,
        }
    }


def build_graph(checkpointer: BaseCheckpointSaver) -> Any:
    builder = StateGraph(ExtractionState)
    builder.add_node("extract", extract_node)
    builder.add_node("human_review", human_review_node)
    builder.add_node("finalize", finalize_node)
    builder.add_edge(START, "extract")
    builder.add_edge("extract", "human_review")
    builder.add_edge("human_review", "finalize")
    builder.add_edge("finalize", END)
    return builder.compile(checkpointer=checkpointer)
