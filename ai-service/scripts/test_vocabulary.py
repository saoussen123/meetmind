"""Checks build_additional_vocab (Speechmatics additional_vocab). No server, no API key needed.

Usage (from ai-service/, venv active):
    python scripts/test_vocabulary.py
Also runs with pytest:  pytest scripts/test_vocabulary.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.schemas import StartMessage  # noqa: E402
from app.vocabulary import DEFAULT_VOCAB, build_additional_vocab  # noqa: E402


def contents(vocab: list[dict]) -> list[str]:
    return [entry["content"] for entry in vocab]


def test_names_without_duplicates() -> None:
    vocab = build_additional_vocab(["Saoussen", "Feriel"])
    # Both names are already in the defaults: no duplicate, the sounds_like are kept
    assert contents(vocab) == ["Saoussen", "Feriel", "MeetMind", "Trello"], contents(vocab)
    saoussen = vocab[0]
    assert saoussen["sounds_like"] == ["Sawsen", "Susan", "Sowsen", "Saw sun", "So soon"]
    assert vocab[1]["sounds_like"] == ["Ferial", "Feryel", "Ferrial"]


def test_dedup_is_case_insensitive_and_trims() -> None:
    vocab = build_additional_vocab(["  saoussen ", "FERIEL", "Adam  Smith", "adam smith", "Adam"])
    assert contents(vocab) == ["Saoussen", "Feriel", "MeetMind", "Trello", "Adam Smith", "Adam"], contents(vocab)
    keys = [c.casefold() for c in contents(vocab)]
    assert len(keys) == len(set(keys))


def test_never_crashes_on_empty_or_bad_input() -> None:
    assert build_additional_vocab([], defaults=[]) == []
    assert build_additional_vocab(None, defaults=[]) == []
    assert contents(build_additional_vocab(None)) == [e["content"] for e in DEFAULT_VOCAB]
    assert build_additional_vocab(["", "   ", "x" * 101], defaults=[]) == []


def test_start_message_vocabulary_is_optional() -> None:
    assert StartMessage.model_validate({"type": "start", "meetingId": "m1"}).vocabulary == []
    start = StartMessage.model_validate({"type": "start", "meetingId": "m1", "vocabulary": ["Saoussen", "Feriel"]})
    assert start.vocabulary == ["Saoussen", "Feriel"]


if __name__ == "__main__":
    tests = [value for name, value in sorted(globals().items()) if name.startswith("test_") and callable(value)]
    for test in tests:
        test()
        print(f"ok  {test.__name__}")
    print(f"{len(tests)} passed")
