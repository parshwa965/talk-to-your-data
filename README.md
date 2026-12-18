# Talk to Your Data

Upload a CSV, ask questions in plain English, get exact answers with
visible SQL and auto-charts. Built for non-technical data owners who
have Excel/CSV data but no analyst.

## Demo Mode (v2)

Choose **Try Demo — no API key needed** in the hero or Signal lab.
Review the cleaning report (147 → 144 rows), then try the product totals
and **Now show only for Pune**. The four presets use precomputed sample
answers, including the February estimate. They never contact an AI provider.
The three-month forecast and DECIDE scenarios run live through FastAPI
without a key. Custom demo questions require your own
[free Gemini key](https://aistudio.google.com/apikey) or DeepSeek key.

For a local demo, run `python -m pip install -r backend/requirements.txt`
and `python -m uvicorn backend.main:app --port 8000` from the repository root.
In a second terminal, run `npm ci` and `npm run dev` inside `frontend/`,
then open [localhost:3000](http://localhost:3000).

[Streamlit fallback](https://talk-to-your-data-ef86sct3dpxpx34sz86pqq.streamlit.app)
uses your own provider key for SQL questions.

## Why this is different
Other tools just answer. This app first profiles and cleans dirty data
with a visible cleaning report, then answers with validated, read-only,
visible SQL — so every answer is exact and verifiable. Future questions
are routed to an ML forecasting model instead of SQL.

## How it works
1. Upload CSV -> profile (rows, missing, duplicates, types)
2. Clean dirty data on a copy, every change logged in a report
3. English question -> LLM generates SQL (sees schema only, never rows)
4. Validator allows SELECT only, blocks DELETE/DROP/UPDATE
5. DuckDB executes SQL and calculates the exact answer
6. Result table + auto-chart (bar for categories, line for dates) + SQL shown
7. Follow-up questions use gated history; failed SQL self-corrects once
8. Future month/year question -> ML forecast (estimate + MAE), no API key needed

## ML forecasting
Monthly totals -> features (trend, calendar month, previous month) ->
Linear Regression vs Random Forest, time-ordered split (train earlier
months, test last 6 unseen), lower MAE wins. On the sample dataset:
Linear Regression, MAE 39,594, Jan 2026 forecast 163,596 (estimate with
uncertainty shown, never exact). Under 12 months of history, the app
honestly refuses to forecast. Multi-month forecasts are recursive.

## Evaluation
20 hand-checked questions on a deliberately dirty sample dataset.
First run: 12/20 — history contamination bug found.
After gating follow-up history: 20/20 on full re-run.
Safety: delete request blocked; unknown column (profit) returns
"Not available in this data" instead of inventing a number.

## Tech stack
Python, Streamlit, Pandas, DuckDB, Plotly, Gemini/DeepSeek LLM APIs
(provider-agnostic, visitor key in sidebar), scikit-learn

## Run Streamlit locally
pip install -r requirements.txt
cp .env.example .env   # add your own API key
streamlit run app.py

## Privacy
Data stays in session memory. LLM receives column names/types only,
never actual rows. API key lives in .env or sidebar session, never committed.
