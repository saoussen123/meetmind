"""Used by backend/scripts/seed-demo.ts: puts a meeting in the "waiting for review" state without calling Gemini.

The real graph runs from the end of the extract node to the interrupt of human_review, with the real
checkpointer: POST /resume then works exactly as after a real extraction.

stdin (JSON): {"request": ExtractRequest, "proposals": ExtractionResult, "dropThreads": [meetingId, ...]}
Run from ai-service/ with its venv: python -m scripts.seed_review
"""

import json
import sys
from typing import Any

from langgraph.checkpoint.base import BaseCheckpointSaver

from app.graph import build_graph
from app.schemas import ExtractionResult, ExtractRequest


def seed_review(checkpointer: BaseCheckpointSaver, request: ExtractRequest, proposals: ExtractionResult) -> None:
    graph = build_graph(checkpointer)
    config = {"configurable": {"thread_id": request.meetingId}}
    checkpointer.delete_thread(request.meetingId)
    # What POST /extract gives the graph, plus the answer of the extract node
    state: dict[str, Any] = {
        "meeting": request.model_dump(mode="json"),
        "proposals": proposals.model_dump(),
        "review": None,
        "final": None,
    }
    graph.update_state(config, state, as_node="extract")
    graph.invoke(None, config)

    paused = graph.get_state(config)
    if paused.next != ("human_review",) or not any(task.interrupts for task in paused.tasks):
        raise RuntimeError("The graph did not stop for the review.")


def main() -> None:
    from langgraph.checkpoint.postgres import PostgresSaver

    from app.main import _open_checkpointer_pool
    from app.settings import get_settings

    if not get_settings().database_configured:
        sys.exit("DATABASE_URL is not set in ai-service/.env.")
    # Bytes: the Windows console encoding would break the accents
    data = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    request = ExtractRequest.model_validate(data["request"])
    proposals = ExtractionResult.model_validate(data["proposals"])

    with _open_checkpointer_pool() as pool:
        checkpointer = PostgresSaver(pool)  # type: ignore[arg-type]
        checkpointer.setup()
        seed_review(checkpointer, request, proposals)
        for meeting_id in data["dropThreads"]:
            if meeting_id != request.meetingId:
                checkpointer.delete_thread(meeting_id)


if __name__ == "__main__":
    main()
