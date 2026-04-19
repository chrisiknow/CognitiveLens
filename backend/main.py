import os
import json
import time

from typing import Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import anthropic
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="CognitiveLens API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

client = anthropic.Anthropic(api_key=os.environ.get("ANTHROPIC_API_KEY"))


class NotesInput(BaseModel):
    notes_text: str


class SensorData(BaseModel):
    eco2: int
    tvoc: int
    aqi: int
    clutter_score: int
    clutter_reason: str
    overall_score: int


latest_sensor_data: Optional[dict] = None


def parse_json_response(text: str) -> dict:
    """Strip any markdown fences and parse JSON."""
    text = text.strip()
    if text.startswith("```"):
        lines = text.split("\n")
        end = len(lines)
        for i, line in enumerate(lines[1:], start=1):
            if line.strip() == "```":
                end = i
                break
        text = "\n".join(lines[1:end])
    return json.loads(text.strip())


@app.post("/generate")
async def generate(input: NotesInput):
    print(f"\n[POST /generate] Received {len(input.notes_text)} chars of notes")

    prompt = f"""You are an expert study assistant using the Cornell Notes method.

Analyze the following notes and return ONLY a valid JSON object with exactly these fields:
- "cues": array of 4-5 short cue questions or keywords (Cornell left-column style)
- "cornell_notes": array of 6-8 concise bullet points that organize the notes clearly
- "study_recommendations": array of exactly 3 specific, actionable study tips for this material
- "practice_questions": array of exactly 3 practice questions to test understanding
- "future_topics": array of exactly 3 related topics worth exploring next

Return ONLY valid JSON. No markdown fences, no explanation, no extra text.

Notes:
{input.notes_text}"""

    try:
        response = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=1500,
            messages=[{"role": "user", "content": prompt}],
        )
        raw = response.content[0].text
        print(f"[POST /generate] Response received, parsing JSON...")
        data = parse_json_response(raw)
        print(
            f"[POST /generate] Done — cues: {len(data.get('cues', []))}, "
            f"notes: {len(data.get('cornell_notes', []))}"
        )
        return data
    except json.JSONDecodeError as e:
        print(f"[POST /generate] JSON parse error: {e}")
        raise HTTPException(status_code=500, detail="Model returned invalid JSON")
    except Exception as e:
        print(f"[POST /generate] Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/ai_summary")
async def ai_summary(input: NotesInput):
    print(f"\n[POST /ai_summary] Received {len(input.notes_text)} chars of notes")

    prompt = f"""You are an expert study assistant.

Based on the following notes, return ONLY a valid JSON object with exactly these fields:
- "ai_summary": a concise 2-3 sentence summary of the main ideas
- "missed": array of up to 3 key points that are commonly overlooked or likely missed

Return ONLY valid JSON. No markdown fences, no explanation.

Notes:
{input.notes_text}"""

    try:
        response = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=600,
            messages=[{"role": "user", "content": prompt}],
        )
        raw = response.content[0].text
        data = parse_json_response(raw)
        print(f"[POST /ai_summary] Done")
        return data
    except json.JSONDecodeError as e:
        print(f"[POST /ai_summary] JSON parse error: {e}")
        raise HTTPException(status_code=500, detail="Model returned invalid JSON")
    except Exception as e:
        print(f"[POST /ai_summary] Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/sensor-data")
async def post_sensor_data(data: SensorData):
    global latest_sensor_data
    latest_sensor_data = {**data.model_dump(), "scanned_at": time.time()}
    print(f"[POST /sensor-data] eCO2={data.eco2} TVOC={data.tvoc} AQI={data.aqi} "
          f"Clutter={data.clutter_score} Overall={data.overall_score}")
    return {"status": "ok"}


@app.get("/sensor-data")
async def get_sensor_data():
    if latest_sensor_data is None:
        raise HTTPException(status_code=404, detail="No sensor data yet")
    return latest_sensor_data


