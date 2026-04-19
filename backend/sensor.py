import os
import io
import json
import time
import base64

import board
import busio
import adafruit_ens160
import anthropic
import requests
from picamera2 import Picamera2
from dotenv import load_dotenv

load_dotenv()

BACKEND_URL = os.environ.get("BACKEND_URL", "http://localhost:8000")
client = anthropic.Anthropic(api_key=os.environ.get("ANTHROPIC_API_KEY"))

i2c = busio.I2C(board.SCL, board.SDA)
ens = adafruit_ens160.ENS160(i2c, address=0x53)

picam2 = Picamera2()
picam2.configure(picam2.create_still_configuration())
picam2.start()
time.sleep(2)  # warm-up


def read_air_quality():
    return {
        "eco2": ens.eCO2,
        "tvoc": ens.TVOC,
        "aqi": ens.AQI,
    }


def capture_image_b64() -> str:
    stream = io.BytesIO()
    picam2.capture_file(stream, format="jpeg")
    stream.seek(0)
    return base64.b64encode(stream.read()).decode("utf-8")


def score_clutter(image_b64: str) -> dict:
    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=100,
        messages=[{
            "role": "user",
            "content": [
                {
                    "type": "image",
                    "source": {
                        "type": "base64",
                        "media_type": "image/jpeg",
                        "data": image_b64,
                    },
                },
                {
                    "type": "text",
                    "text": (
                        "Score the clutter level of this workspace 1-10 "
                        "(1=very clean, 10=very cluttered). "
                        "Return ONLY valid JSON: "
                        "{\"clutter_score\": <number>, \"reason\": \"<one sentence>\"}"
                    ),
                },
            ],
        }],
    )
    raw = response.content[0].text.strip()
    if raw.startswith("```"):
        lines = raw.split("\n")
        end = next((i for i, l in enumerate(lines[1:], 1) if l.strip() == "```"), len(lines))
        raw = "\n".join(lines[1:end])
    return json.loads(raw)


def compute_overall_score(aqi: int, clutter_score: int) -> int:
    # AQI 1-5 (1=best). Map to 1-10 higher-is-better.
    air_score = max(1, min(10, (6 - aqi) * 2))
    # Clutter 1-10 (1=best). Invert to higher-is-better.
    clutter_inverted = 11 - clutter_score
    return round((air_score + clutter_inverted) / 2)


def collect_and_send():
    print("\n[sensor] Reading ENS160...")
    air = read_air_quality()
    print(f"[sensor] eCO2={air['eco2']} ppm, TVOC={air['tvoc']} ppb, AQI={air['aqi']}")

    print("[sensor] Capturing photo...")
    image_b64 = capture_image_b64()

    print("[sensor] Scoring clutter with Claude vision...")
    clutter = score_clutter(image_b64)
    print(f"[sensor] Clutter score={clutter['clutter_score']} — {clutter['reason']}")

    overall = compute_overall_score(air["aqi"], clutter["clutter_score"])
    print(f"[sensor] Overall study space score: {overall}/10")

    payload = {
        "eco2": air["eco2"],
        "tvoc": air["tvoc"],
        "aqi": air["aqi"],
        "clutter_score": clutter["clutter_score"],
        "clutter_reason": clutter["reason"],
        "overall_score": overall,
    }

    try:
        r = requests.post(f"{BACKEND_URL}/sensor-data", json=payload, timeout=5)
        r.raise_for_status()
        print(f"[sensor] Posted to backend — status {r.status_code}")
    except Exception as e:
        print(f"[sensor] Failed to post to backend: {e}")


if __name__ == "__main__":
    print("[sensor] CognitiveLens sensor loop started (every 5 minutes)")
    while True:
        collect_and_send()
        time.sleep(300)
