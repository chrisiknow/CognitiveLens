# CognitiveLens

A learning-first dashboard that turns raw notes into Cornell-style structure and personalized study guidance using AI.

# Setup


# 2. Configure the backend
```bash
cd backend
cp .env.example .env

```

# 3. Start the backend
```bash
cd backend
source venv/bin/activate
uvicorn main:app --reload
# Runs on http://localhost:8000
# Keep this terminal open — it shows live request logs for demo
```

# 4. Start the frontend (new terminal)
```bash
cd frontend
npm run dev
# Runs on http://localhost:5173
```

Open http://localhost:5173 in your browser.

# Usage

1. Paste or type your raw notes in the **Raw Notes** box
2. Click **Generate Cornell Notes** — the AI structures your notes into:
   - Cue questions / keywords (left column)
   - Organized bullet-point notes (right column)
   - Study recommendations, practice questions, future topics (right panel)
3. Write your own **My Summary** (this is intentionally not AI-generated)
4. Optionally click **Generate AI Summary** to compare your summary with the AI's and see what you might have missed

```

# API Endpoints

| Method | Endpoint       | Description                        |
|--------|----------------|------------------------------------|
| POST   | `/generate`    | Cornell notes + study support      |
| POST   | `/ai_summary`  | AI summary + "what you missed"     |
