"""
Runs on the Raspberry Pi at port 8001.
  POST /scan  — triggers an immediate sensor reading
  Background thread runs a reading every 5 minutes automatically.

Start with:
  uvicorn pi_server:app --host 0.0.0.0 --port 8001
"""

import os
import io
import json
import time
import base64
import threading

import board
import busio
import adafruit_ens160
import anthropic
import requests
from picamera2 import Picamera2
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

load_dotenv()

BACKEND_URL = os.environ.get("BACKEND_URL", "http://localhost:8000")
client = anthropic.Anthropic(api_key=os.environ.get("ANTHROPIC_API_KEY"))

i2c = busio.I2C(board.SCL, board.SDA)
ens = adafruit_ens160.ENS160(i2c, address=0x53)

app = FastAPI(title="CognitiveLens Pi Server")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Prevent two scans running at the same time
_scan_lock = threading.Lock()


def _read_air_quality() -> dict:
    return {"eco2": ens.eCO2, "tvoc": ens.TVOC, "aqi": ens.AQI}


def _capture_image_b64() -> str:
    result = {}
    error = {}
    done = threading.Event()

    def _capture():
        cam = Picamera2()
        try:
            cam.configure(cam.create_still_configuration())
            cam.start()
            time.sleep(2)  # warm-up
            stream = io.BytesIO()
            cam.capture_file(stream, format="jpeg")
            stream.seek(0)
            result["data"] = base64.b64encode(stream.read()).decode("utf-8")
        except Exception as e:
            error["exc"] = e
        finally:
            cam.stop()
            cam.close()
            done.set()

    t = threading.Thread(target=_capture, daemon=True)
    t.start()
    if not done.wait(timeout=30):
        raise TimeoutError("Camera capture timed out after 30 seconds")
    if "exc" in error:
        raise error["exc"]
    return result["data"]


def _score_clutter(image_b64: str) -> dict:
    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=100,
        messages=[{
            "role": "user",
            "content": [
                {
                    "type": "image",
                    "source": {"type": "base64", "media_type": "image/jpeg", "data": image_b64},
                },
                {
                    "type": "text",
                    "text": (
                        "Score the clutter level of this workspace 1-10 "
                        "(1=very clean, 10=very cluttered). "
                        'Return ONLY valid JSON: {"clutter_score": <number>, "reason": "<one sentence>"}'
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


def _compute_overall(aqi: int, clutter_score: int) -> int:
    air_score = max(1, min(10, (6 - aqi) * 2))  # AQI 1=best → 10, AQI 5=worst → 2
    clutter_inverted = 11 - clutter_score          # clutter 1=best → 10
    return round((air_score + clutter_inverted) / 2)


def run_scan() -> dict:
    """Collect all sensor data, post to Mac backend, and return the payload."""
    print("\n[pi] Reading ENS160...")
    air = _read_air_quality()
    print(f"[pi] eCO2={air['eco2']} ppm  TVOC={air['tvoc']} ppb  AQI={air['aqi']}")

    print("[pi] Capturing photo...")
    image_b64 = _capture_image_b64()

    print("[pi] Scoring clutter with Claude vision...")
    clutter = _score_clutter(image_b64)
    print(f"[pi] Clutter={clutter['clutter_score']} — {clutter['reason']}")

    overall = _compute_overall(air["aqi"], clutter["clutter_score"])
    print(f"[pi] Overall study space score: {overall}/10")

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
        print(f"[pi] Posted to backend — {r.status_code}")
    except Exception as e:
        print(f"[pi] Failed to post to backend: {e}")

    return payload


@app.post("/scan")
def scan():
    """Trigger an immediate sensor reading. Blocks until complete."""
    if not _scan_lock.acquire(blocking=False):
        raise HTTPException(status_code=409, detail="Scan already in progress")
    try:
        result = run_scan()
        return result
    finally:
        _scan_lock.release()


def _background_loop():
    """Auto-scan every 5 minutes."""
    while True:
        time.sleep(300)
        if _scan_lock.acquire(blocking=False):
            try:
                run_scan()
            finally:
                _scan_lock.release()


threading.Thread(target=_background_loop, daemon=True).start()
