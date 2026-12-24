"""The demo seed leaves a review that POST /resume can continue, like a real extraction (no Gemini, no database)."""

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command

from app.graph import build_graph
from app.schemas import ExtractionResult, ExtractRequest
from scripts.seed_review import seed_review

REQUEST = ExtractRequest(meetingId="demo", language="fr", participants=["Feriel Aouida"])
PROPOSALS = ExtractionResult.model_validate(
    {
        "summary": "Résumé",
        "decisions": [{"text": "D", "sourceQuote": "d"}],
        "tasks": [{"title": "Préparer la démo", "sourceQuote": "a"}, {"title": "B", "sourceQuote": "b"}],
    }
)


def test_the_seeded_review_can_be_resumed_and_seeded_again() -> None:
    checkpointer = InMemorySaver()
    config = {"configurable": {"thread_id": "demo"}}
    graph = build_graph(checkpointer)

    for _ in range(2):  # the second seed starts over after an approval
        seed_review(checkpointer, REQUEST, PROPOSALS)
        state = graph.get_state(config)
        assert state.next == ("human_review",)
        assert state.tasks[0].interrupts[0].value == PROPOSALS.model_dump()

        review = [{"index": 0, "action": "approve"}, {"index": 1, "action": "reject"}]
        final = graph.invoke(Command(resume=review), config)["final"]
        assert [task["title"] for task in final["approved"]] == ["Préparer la démo"]
        assert final["rejected"] == [1]
