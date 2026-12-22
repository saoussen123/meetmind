"""Speechmatics additional_vocab: names and words it would otherwise misspell.

Built from DEFAULT_VOCAB (below) and the names the backend sends at the start of a
session (the meeting's participants and the user). Entries are deduplicated
case-insensitively; the sounds_like of duplicates are merged.
"""

from typing import Any, Iterable, Optional, TypedDict


class VocabEntry(TypedDict, total=False):
    content: str
    sounds_like: list[str]


# Always sent: team names and product words
DEFAULT_VOCAB: list[VocabEntry] = [
    {"content": "Saoussen", "sounds_like": ["Sawsen", "Susan", "Sowsen", "Saw sun", "So soon"]},
    {"content": "Feriel", "sounds_like": ["Ferial", "Feryel", "Ferrial"]},
    {"content": "MeetMind"},
    {"content": "Trello"},
]

# Speechmatics accepts up to 1000 entries; one entry stays short
MAX_ENTRIES = 1000
MAX_CONTENT_LENGTH = 100


def build_additional_vocab(
    names: Optional[Iterable[str]] = None,
    defaults: Iterable[VocabEntry] = DEFAULT_VOCAB,
) -> list[dict[str, Any]]:
    """DEFAULT_VOCAB + the given names, without duplicates. Never raises; [] when there is nothing."""
    entries: list[dict[str, Any]] = []
    by_key: dict[str, dict[str, Any]] = {}

    def add(content: object, sounds_like: Optional[Iterable[object]] = None) -> None:
        if not isinstance(content, str):
            return
        value = " ".join(content.split())
        if not value or len(value) > MAX_CONTENT_LENGTH:
            return
        key = value.casefold()
        sounds = [" ".join(s.split()) for s in (sounds_like or []) if isinstance(s, str) and s.strip()]

        entry = by_key.get(key)
        if entry is None:
            if len(entries) >= MAX_ENTRIES:
                return
            entry = {"content": value}
            by_key[key] = entry
            entries.append(entry)
        if sounds:
            known = entry.setdefault("sounds_like", [])
            for sound in sounds:
                if sound.casefold() not in {s.casefold() for s in known}:
                    known.append(sound)

    for default in defaults or []:
        add(default.get("content"), default.get("sounds_like"))
    for name in names or []:
        add(name)
    return entries
