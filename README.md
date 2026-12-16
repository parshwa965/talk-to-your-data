# Talk to Your Data

Upload a CSV, ask questions in plain English, get exact answers with
visible SQL and auto-charts. Built for non-technical data owners who
have Excel/CSV data but no analyst.

**Live demo:** https://talk-to-your-data-ef86sct3dpxpx34sz86pqq.streamlit.app
(bring your own DeepSeek API key — paste it in the sidebar; it stays in
your session only)

## Why this is different
Other tools just answer. This app first profiles and cleans dirty data
with a visible cleaning report, then answers with validated, read-only,
visible SQL — so every answer is exact and verifiable.

## How it works
1. Upload CSV -> profile (rows, missing, duplicates, types)
2. Clean dirty data on a copy, every change logged in a report
3. English question -> LLM generates SQL (sees schema only, never rows)
4. Validator allows SELECT only, blocks DELETE/DROP/UPDATE
5. DuckDB executes SQL and calculates the exact answer
6. Result table + auto-chart (bar for categories, line for dates) + SQL shown
7. Follow-up questions use gated history; failed SQL self-corrects once

## Evaluation
20 hand-checked questions on a deliberately dirty sample dataset.
First run: 12/20 — history contamination bug found.
After gating follow-up history: 20/20 on full re-run.
Safety: delete request blocked; unknown column (profit) returns
"Not available in this data" instead of inventing a number.

## Tech stack
Python, Streamlit, Pandas, DuckDB, Plotly, DeepSeek LLM API
(provider-agnostic via .env), scikit-learn (forecasting, in progress)

## Run locally
pip install -r requirements.txt
cp .env.example .env   # add your own API key
streamlit run app.py

## Privacy
Data stays in session memory. LLM receives column names/types only,
never actual rows. API key lives in .env, never committed.
