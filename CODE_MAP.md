# CODE_MAP — explain this project in an interview

One card per file/function, written in Parshwa's own words as we build.
For each: what it does, input -> output, why this way, what can break.
No syntax memorisation needed — logic and decisions only.

## app.py
- What: Streamlit UI — upload CSV, show preview, later chat + charts.
- In -> Out: uploaded file -> DataFrame shown on screen.
- Why: Streamlit lets a Python person build a web UI without frontend code.
- Can break: wrong file type, empty file — handle with a clear message.

## src/profiling.py — profile_dataframe(df)
- What: (Day 1 task — fill this card after building it)
- In -> Out:input is the data that user insert into the website , and output is a distionary that contains info about rows , columns , missing values , duplicates etc
- Why: so that AI can use its schema to understand the data and give correct answers
- Can break: nothing much , it use to just read the data

## src/cleaning.py — clean_dataframe(df)
- What: used to clean the data , cases , date , missing values , City etc
- In -> Out: dirty DataFrame -> (cleaned DataFrame, report list)
- Why: real user data is messy; report keeps cleaning honest and visible
- Can break: unknown columns, bad dates/amounts become missing, not crash

## src/llm.py — generate_sql(question, schema_text)
- What: translator, English question to SQL text
- In -> Out: question + column names/types -> SQL string
- Why: LLM sees schema only, never full data; temperature 0 for predictability
- Can break: wrong column guess, API down; validator + error handling next

## src/validator.py — validate_sql(sql)
- What: security guard, SELECT-only check
- In -> Out: SQL text -> (True, sql) or (False, reason)
- Why: LLM/user cannot delete or change data
- Can break: tricky SQL wording; improve with parser later

## src/query.py — run_query(df, sql)
- What: DuckDB calculator
- In -> Out: cleaned table + safe SQL -> result table
- Why: exact calculation from every row, no hallucination
- Can break: SQL column mismatch gives DuckDB error; self-correction Day 3

src/charts.py — make_chart(result)
Input: result table from DuckDB. Output: Plotly chart or None.
Logic: text/category + number → bar; date + number → line.
Can break: single-value results get no chart (correct, not a bug).
app.py — follow-up memory

st.session_state["last_qa"] = (question, checked_sql), saved after every
  successful answer. History is sent to the LLM only for follow-up-looking
  questions, otherwise fresh questions get contaminated (eval bug).

src/llm.py — fix_sql(question, schema_text, failed_sql, error_text)
Same translator, but it also sees its failed SQL + DuckDB error.
Output must pass validate_sql again before running. One attempt only.

## src/llm.py — get_client(api_key, provider) [Day 4]
- What: creates LLM client only when a question is asked, using
  visitor's sidebar key (Gemini or DeepSeek), local .env fallback.
- In -> Out: api_key + provider -> OpenAI-compatible client.
- Why: client at import time crashed public app with no key;
  lazy creation + missing-key warning. My key never in public app.
- Can break: wrong/expired visitor key -> API error shown to user.

## src/forecasting.py — monthly_totals / add_features [Day 5]
- What: cleaned orders -> monthly totals; each month gets clues:
  trend (growth), calendar_month (season), prev_total (momentum).
- In -> Out: cleaned DataFrame -> 24 monthly rows -> 23 feature rows
  (first month drops, no previous month).
- Why: model learns monthly pattern, not single orders.
- Can break: no date/numeric column -> app shows info, no forecast.

## src/forecasting.py — train_and_forecast(monthly) [Day 5]
- What: trains Linear Regression + Random Forest, lower MAE wins,
  predicts next month.
- In -> Out: monthly totals -> model name, MAE, next-month forecast.
- Why: time-ordered split (train earlier, test last 6 unseen)
  prevents future leakage; MAE shows honest uncertainty.
  Result on sample: Linear Regression, MAE 39,594,
  Jan 2026 forecast 1,63,596.
- Can break: under 12 months history -> returns None, honest refusal;
  festival spike/crash months raise MAE (shown, not hidden).

## src/forecasting.py — forecast_future_months(monthly, months_ahead)
- What: recursive forecast — Feb uses Jan forecast as prev_total.
- In -> Out: monthly totals + months ahead -> rows of month+forecast,
  model name, MAE.
- Why: user asking future sales gets ML estimate, not empty SQL.
- Can break: error grows further out; MAE label keeps it honest.

## app.py — future-question routing [Day 5]
- What: detects future month/year in question beyond data max date.
- Logic: future -> ML forecast answer (no API key needed);
  past -> LLM SQL -> validator -> DuckDB exact answer.
- Why: chatbot answers past exactly, model predicts future.
- Can break: month written without year, or vague 'next month'
  wording — goes to SQL path currently.