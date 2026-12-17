"""Stateless adapter for the original CSV pipeline."""
import os
import re
from calendar import month_name
from decimal import Decimal
from typing import Literal

import duckdb
import pandas as pd
from fastapi import FastAPI, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlglot import exp, parse_one
from sqlglot.errors import SqlglotError

from backend.columns import date_column, scope_columns, value_column
from src.cleaning import clean_dataframe
from src.forecasting import monthly_totals, forecast_future_months
from src.llm import generate_sql, fix_sql
from src.profiling import profile_dataframe
from src.query import run_query
from src.validator import validate_sql

app = FastAPI(title="Talk to Your Data")
origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip().rstrip("/") for origin in origins if origin.strip()],
    allow_methods=["GET", "POST"], allow_headers=["X-API-Key"],
)


@app.get("/health")
def health():
    return {"status": "ok"}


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
    # Keep the original numeric values for CSV export. Only the UI rounds them.
    rows = df.head(limit).replace([float("inf"), -float("inf")], None).astype(object)
    return dict(columns=list(df.columns), count=len(df),
                rows=rows.where(rows.notna(), None).values.tolist())


@app.post("/upload")
def upload(file: UploadFile):
    raw, df, report = read(file)
    return dict(original=profile_dataframe(raw), cleaned=profile_dataframe(df),
                report=report, preview=table(df, 20))


def series(df):
    date, parsed = date_column(df)
    value = value_column(df)
    if date is None or value is None:
        return None
    data = pd.DataFrame({"date": parsed, "amount": df[value]})
    return monthly_totals(data), value, date


def predict(data, months):
    if data is None:
        raise HTTPException(422, "Forecast needs a date column and a numeric value column.")
    monthly, field, date = data
    if not 1 <= months <= 120:
        raise HTTPException(422, "Choose a horizon from 1 to 120 months.")
    result = forecast_future_months(monthly, months)
    if not result:
        raise HTTPException(422, "Forecast needs at least 12 months of history.")
    return dict(field=field, date_field=date, history=table(monthly, len(monthly)),
                future=table(pd.DataFrame(result["rows"])), mae=result["mae"],
                model=result["model_name"])


@app.post("/forecast")
def forecast(file: UploadFile, months: int = Form(3)):
    return predict(series(read(file)[1]), months)


BLOCKED = "Blocked for safety: only read-only SELECT queries are allowed."


def checked(sql):
    query = sql.strip().rstrip(";")
    # Check statement boundaries with the execution engine. Only mask literal
    # semicolons for the legacy validator, never for parsing or execution.
    if ";" in query:
        try:
            if len(duckdb.extract_statements(query)) != 1:
                return False, BLOCKED
        except duckdb.Error:
            return False, BLOCKED
    check_text = re.sub(r"'(?:''|[^'])*'", lambda m: m[0].replace(";", " "), query)
    safe, _ = validate_sql(check_text)
    if not safe:
        return False, BLOCKED
    # SELECT alone can still read files through DuckDB table functions.
    try:
        tree = parse_one(query, dialect="duckdb")
        if (isinstance(tree, exp.Select) and not tree.find(exp.Anonymous)
                and all(isinstance(t.this, exp.Identifier) and t.name.lower() == "data"
                        and not t.db and not t.catalog for t in tree.find_all(exp.Table))):
            return True, query
    except SqlglotError:
        pass
    return False, BLOCKED


@app.post("/ask")
def ask(file: UploadFile, question: str = Form(min_length=1, max_length=2000),
        provider: Literal["gemini", "deepseek"] = Form("gemini"),
        previous_question: str = Form(""), previous_sql: str = Form(""),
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

    if re.match(r"^\s*(?:please\s+)?(?:delete|drop|update)\b", question, re.I):
        return dict(queries=[], warning=BLOCKED)

    schema = ", ".join(f"{name} {dtype}" for name, dtype in df.dtypes.items())
    options = dict(api_key=x_api_key.strip(), provider=provider)
    followup_starts = ("now", "and", "only", "also", "what about", "how about")
    history = None
    if previous_question and previous_sql and question.strip().lower().startswith(followup_starts):
        history = (previous_question, previous_sql)
    queries = []
    for attempt in range(2):
        try:
            sql = (generate_sql(question, schema, history=history, **options) if not attempt else
                   fix_sql(question, schema, query, failure, **options))
        except Exception:
            # Provider exceptions can contain credentials.
            raise HTTPException(502, "Provider request failed. Check your key and quota.") from None
        queries.append(sql)
        safe, query = checked(sql)
        if not safe:
            return dict(queries=queries, warning=query)
        try:
            result = run_query(df, query)
        except Exception as exc:
            failure = str(exc)
            continue
        return dict(queries=queries, executed_sql=query, result=table(result))
    return dict(queries=queries, warning="Query failed after one correction.")


@app.post("/simulate")
def simulate(file: UploadFile, price_change_pct: float = Form(0),
             volume_change_pct: float = Form(0), product: str = Form(""),
             city: str = Form(""), stop_selling: bool = Form(False),
             product_field: str = Form(""), city_field: str = Form("")):
    if not -50 <= price_change_pct <= 100:
        raise HTTPException(422, "Choose a price change between -50% and +100%.")
    if stop_selling:
        if not (product and city and volume_change_pct == -100):
            raise HTTPException(422, "Stopping sales requires a product, city and -100% volume.")
    elif not -90 <= volume_change_pct <= 200:
        raise HTTPException(422, "Choose a volume change between -90% and +200%.")

    df = read(file)[1].copy()
    amount = value_column(df)
    if amount is None:
        raise HTTPException(422, "Include a numeric value column to simulate sales.")
    columns = scope_columns(df)
    if any(c and c not in columns for c in (product_field, city_field)):
        raise HTTPException(422, "Choose scope fields from the available categories.")
    # Keep the original product/city form keys for existing clients.
    if not product_field and not city_field:
        if "product" in columns and "city" in columns:
            product_field, city_field = "product", "city"
        elif columns == ["city"]:
            city_field = "city"
        else:
            product_field, city_field = (columns + ["", ""])[:2]
    if product_field and product_field == city_field:
        raise HTTPException(422, "Pick two different scope fields.")
    scope = pd.Series(True, index=df.index)
    for field, value in ((product_field, product), (city_field, city)):
        if value:
            if not field:
                raise HTTPException(422, "Choose a scope field first.")
            scope &= df[field].astype("string").eq(value).fillna(False)
    if not scope.any():
        raise HTTPException(422, "No rows match these filters. Try a wider scope.")
    if not df.loc[scope, amount].notna().any():
        raise HTTPException(422, "No numeric amounts in this scope. Try a wider scope.")

    factor = (1 + Decimal(str(price_change_pct)) / 100) * (1 + Decimal(str(volume_change_pct)) / 100)
    amounts = df[amount].fillna(0).map(lambda value: Decimal(str(value)))
    if not amounts.map(lambda n: n.is_finite() and abs(n) < Decimal("1e290")).all():
        raise HTTPException(422, "Check the amount column for infinite or oversized values.")
    df["before_total"] = amounts
    df["after_total"] = amounts.where(~scope, amounts * factor)

    def grouped(field, key):
        if not field:
            return []
        totals = df.groupby(field, dropna=False)[["before_total", "after_total"]].sum()
        return [{key: None if pd.isna(name) else str(name), **values}
                for name, values in totals.to_dict("index").items()]

    before, after = amounts.sum(), df["after_total"].sum()
    delta = after - before
    return dict(before_total=before, after_total=after, delta=delta,
                delta_pct=100 * delta / before if before else None,
                rows_in_scope=int(scope.sum()), missing_amounts=int(df[amount].isna().sum()),
                field=amount, scope_columns=columns, product_field=product_field, city_field=city_field,
                by_product=grouped(product_field, "product"), by_city=grouped(city_field, "city"),
                assumptions=dict(product=product or None, city=city or None,
                                 price_change_pct=price_change_pct, volume_change_pct=volume_change_pct,
                                 stop_selling=stop_selling),
                note="Arithmetic simulation assuming volume change entered by user; not a demand prediction.")
