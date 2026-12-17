"""Stateless adapter for the original CSV pipeline."""
import json
import re
from calendar import month_name
from typing import Literal

import pandas as pd
from fastapi import FastAPI, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlglot import exp, parse_one
from sqlglot.errors import SqlglotError

from src.cleaning import clean_dataframe
from src.forecasting import monthly_totals, forecast_future_months
from src.llm import generate_sql, fix_sql
from src.profiling import profile_dataframe
from src.query import run_query
from src.validator import validate_sql

app = FastAPI(title="Talk to Your Data")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "http://127.0.0.1:3197"],
    allow_methods=["POST"], allow_headers=["X-API-Key"],
)


def read(file):
    if file.size and file.size > 10 * 1024**2:
        raise HTTPException(413, "Choose a CSV under 10 MiB.")
    try:
        raw = pd.read_csv(file.file)
        cleaned, report = clean_dataframe(raw)
        return raw, cleaned, report
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(422, "Check the CSV headers, delimiters and column types.") from None


def table(df, limit=200):
    return dict(columns=list(df.columns), count=len(df),
                rows=json.loads(df.head(limit).to_json(orient="values", date_format="iso")))


@app.post("/upload")
def upload(file: UploadFile):
    raw, df, report = read(file)
    return dict(original=profile_dataframe(raw), cleaned=profile_dataframe(df),
                report=report, preview=table(df, 20))


def series(df):
    dates = df.select_dtypes(include=["datetime"]).columns
    values = df.select_dtypes(include=["number"]).columns
    if not len(dates) or not len(values):
        return None
    return monthly_totals(df, dates[0], values[0]), values[0]


def predict(data, months):
    if data is None:
        raise HTTPException(422, "Forecast needs a date column named date and a numeric column.")
    monthly, field = data
    if not 1 <= months <= 120:
        raise HTTPException(422, "Choose a horizon from 1 to 120 months.")
    result = forecast_future_months(monthly, months)
    if not result:
        raise HTTPException(422, "Forecast needs at least 12 months of history.")
    return dict(field=field, history=table(monthly, len(monthly)),
                future=table(pd.DataFrame(result["rows"])), mae=result["mae"],
                model=result["model_name"])


@app.post("/forecast")
def forecast(file: UploadFile, months: int = Form(3)):
    return predict(series(read(file)[1]), months)


def checked(sql):
    safe, query = validate_sql(sql)
    if not safe:
        return False, query
    # SELECT alone can still read files through DuckDB table functions.
    try:
        tree = parse_one(query, dialect="duckdb")
        if (isinstance(tree, exp.Select) and not tree.find(exp.Anonymous)
                and all(isinstance(t.this, exp.Identifier) and t.name.lower() == "data"
                        and not t.db and not t.catalog for t in tree.find_all(exp.Table))):
            return True, query
    except SqlglotError:
        pass
    return False, "Only supported SELECT expressions on the uploaded data are allowed."


@app.post("/ask")
def ask(file: UploadFile, question: str = Form(min_length=1, max_length=2000),
        provider: Literal["gemini", "deepseek"] = Form("gemini"),
        x_api_key: str = Header(default="")):
    df = read(file)[1]
    months = list(month_name)[1:]
    match = re.search(r"\b(" + "|".join(months) + r")\s+(20\d\d)\b", question, re.I)
    if match and (data := series(df)) and not data[0].empty:
        last = data[0].month.max()
        ahead = (int(match[2]) - last.year) * 12 + months.index(match[1].title()) + 1 - last.month
        if ahead > 0:
            return {"forecast": predict(data, ahead)}
    if not x_api_key.strip():
        raise HTTPException(401, "Enter your provider API key to generate SQL.")

    schema = ", ".join(f"{name} {dtype}" for name, dtype in df.dtypes.items())
    options = dict(api_key=x_api_key.strip(), provider=provider)
    queries = []
    for attempt in range(2):
        try:
            sql = (generate_sql(question, schema, **options) if not attempt else
                   fix_sql(question, schema, query, failure, **options))
        except Exception:
            # Provider exceptions can contain credentials.
            raise HTTPException(502, "Provider request failed. Check your key and quota.") from None
        queries.append(sql)
        safe, query = checked(sql)
        if not safe:
            return dict(queries=queries, warning=f"Blocked for safety: {query}")
        try:
            result = run_query(df, query)
        except Exception as exc:
            failure = str(exc)
            continue
        return dict(queries=queries, result=table(result))
    return dict(queries=queries, warning="Query failed after one correction.")


@app.post("/simulate")
def simulate():
    raise HTTPException(501, "What-if simulation is reserved for the next phase.")
