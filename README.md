# Talk to Your Data

Upload a CSV, ask questions in plain English, get answers as a table +
chart — with the generated SQL shown so every answer can be verified.

Built for non-technical data owners (TPO office, shop owner, HR team) who
have Excel/CSV data but no analyst and no SQL knowledge.

## How it works

1. Upload CSV -> app profiles it and shows a cleaning report
   (safe fixes automatic and logged, judgement calls flagged,
   original file never touched)
2. Ask in English -> LLM converts question + schema into SQL
3. Validator allows only read-only SELECT queries
4. DuckDB executes -> table + auto-chart + explanation + SQL shown
5. ML Insights (later): small forecasting model trained on the uploaded
   time-series data, with train/test split and MAE reported

## Status

Day 1: project scaffold, sample dirty dataset, profiling task.
MVP in progress — see DAY1_TASK.md and LEARNING_LOG.md.

## Run locally

```bash
pip install -r requirements.txt
streamlit run app.py
```

API keys go in `.env` (never committed). See `.env.example`.
