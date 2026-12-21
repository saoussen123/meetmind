"""Runs POST /extract on a sample French transcript, then POST /resume with one approve, one edit, one reject.

Usage (from ai-service/, venv active, the ai-service running on port 8000):
    python scripts/test_extract.py [--url http://localhost:8000]

The shared secret is read from ai-service/.env; no key is printed.
"""

import argparse
import json
import sys
import uuid
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.settings import get_settings  # noqa: E402

SAMPLE = {
    "language": "fr",
    "meetingDate": "2026-12-07",  # a Monday
    "participants": ["Adam", "Feriel", "saoussen@example.com"],
    "transcript": [
        {"speaker": "S1", "startTime": 0, "text": "Bonjour à tous, on fait le point sur le lancement du portail client."},
        {"speaker": "S2", "startTime": 6, "text": "Adam, tu envoies les maquettes au client avant vendredi."},
        {"speaker": "S1", "startTime": 12, "text": "On a décidé de lancer le portail le 15 janvier."},
        {"speaker": "S3", "startTime": 18, "text": "Feriel, peux-tu préparer le plan de tests pour la semaine prochaine ?"},
        {"speaker": "S2", "startTime": 25, "text": "Il faudrait aussi mettre à jour la documentation de l'API."},
        {"speaker": "S1", "startTime": 31, "text": "D'accord, on garde Next.js pour le front. Merci à tous."},
    ],
}


def show(title: str, data: object) -> None:
    print(f"\n===== {title} =====")
    print(json.dumps(data, ensure_ascii=False, indent=2))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:8000")
    args = parser.parse_args()

    headers = {"X-AI-Service-Secret": get_settings().ai_service_secret.get_secret_value()}
    meeting_id = f"test-{uuid.uuid4()}"
    with httpx.Client(base_url=args.url, headers=headers, timeout=180) as client:
        extracted = client.post("/extract", json={"meetingId": meeting_id, **SAMPLE})
        if extracted.status_code != 200:
            show(f"/extract failed (HTTP {extracted.status_code})", extracted.json())
            return 1
        proposals = extracted.json()
        show("/extract: proposals", proposals)

        count = len(proposals["tasks"])
        if count < 3:
            print(f"\nOnly {count} task(s) proposed: the resume test needs 3 (approve, edit, reject).")
            return 1
        review = [
            {"index": 0, "action": "approve"},
            {"index": 1, "action": "edit", "title": "Préparer et partager le plan de tests", "assigneeName": "Feriel"},
            {"index": 2, "action": "reject"},
        ] + [{"index": i, "action": "approve"} for i in range(3, count)]
        show("/resume: review sent", review)

        resumed = client.post("/resume", json={"meetingId": meeting_id, "review": review})
        show(f"/resume: final result (HTTP {resumed.status_code})", resumed.json())

        again = client.post("/resume", json={"meetingId": meeting_id, "review": review})
        print(f"\nResuming the same thread again -> HTTP {again.status_code} {again.json()['detail']['code']}")
        return 0 if resumed.status_code == 200 else 1


if __name__ == "__main__":
    sys.exit(main())
