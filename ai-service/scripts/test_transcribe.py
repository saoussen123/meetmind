"""Streams a local WAV file to /ws/transcribe and prints what comes back.

The WAV must be PCM 16-bit mono (any sample rate from 8 to 48 kHz; 16 kHz recommended).
The secret is read from ai-service/.env (AI_SERVICE_SECRET) and never printed.

Usage (from ai-service/, venv active, server running):
    python scripts/test_transcribe.py path/to/audio.wav --language en
"""

import argparse
import asyncio
import json
import sys
import wave
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.settings import get_settings  # noqa: E402

CHUNK_SECONDS = 0.1


async def stream(path: Path, url: str, language: str) -> int:
    with wave.open(str(path), "rb") as wav:
        if wav.getsampwidth() != 2 or wav.getnchannels() != 1:
            print("The WAV must be PCM 16-bit mono.", file=sys.stderr)
            return 2
        sample_rate = wav.getframerate()
        frames_per_chunk = int(sample_rate * CHUNK_SECONDS)
        chunks = []
        while data := wav.readframes(frames_per_chunk):
            chunks.append(data)

    print(f"Streaming {path.name}: {len(chunks) * CHUNK_SECONDS:.1f}s at {sample_rate} Hz, language={language}")
    secret = get_settings().ai_service_secret.get_secret_value()
    received = {"final": 0, "partial": 0}

    async with connect(url, additional_headers={"X-AI-Service-Secret": secret}, max_size=None) as ws:
        await ws.send(json.dumps({"type": "start", "meetingId": "test-script", "language": language, "sampleRate": sample_rate}))

        first = json.loads(await ws.recv())
        print("<-", first)
        if first.get("type") != "started":
            return 1

        async def send_audio() -> None:
            for chunk in chunks:  # real-time pace, like a microphone
                await ws.send(chunk)
                await asyncio.sleep(CHUNK_SECONDS)
            await ws.send(json.dumps({"type": "stop"}))

        # Results are printed while the audio is still being sent
        sender = asyncio.create_task(send_audio())
        try:
            async for raw in ws:
                event = json.loads(raw)
                kind = event.get("type")
                if kind in received:
                    received[kind] += 1
                if kind == "final":
                    print(f"FINAL   [{event['speaker'] or '?'}] {event['startTime']:6.2f}-{event['endTime']:6.2f}  {event['text']}")
                elif kind == "partial":
                    print(f"partial [{event['speaker'] or '?'}] {event['text']}")
                else:
                    print("<-", event)
                if kind in ("end", "error"):
                    break
        finally:
            sender.cancel()

    print(f"Done: {received['final']} final segments, {received['partial']} partials.")
    return 0 if received["final"] else 1


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("wav", type=Path)
    parser.add_argument("--url", default="ws://localhost:8000/ws/transcribe")
    parser.add_argument("--language", default="en", choices=["en", "fr", "ar"])
    args = parser.parse_args()
    return asyncio.run(stream(args.wav, args.url, args.language))


if __name__ == "__main__":
    sys.exit(main())
