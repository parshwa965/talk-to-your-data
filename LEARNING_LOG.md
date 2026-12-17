# LEARNING\_LOG

3 lines per session: what I built, what I learned, what confused me.
This becomes interview preparation.

## Day 1 — 15 Dec 2026

* Built: Built profile\_dataframe in profiling and clean\_dataframe in cleaning , now app shows original data , data profile , cleaned data and cleaned data profile
* Learned: Profiling(like a health report of data , before answering questions LLM will write and use this schema to understand the data for better and correct answers) , data cleaning , managing syntax , indentation is very useful in python , Data Parsing can silently change date format in output
* Confused: different syntax , various function usecases and indentation.


Day 2
---

* Built:   llm.py translator, validator.py guard, query.py DuckDB calculator; wired into Streamlit. App answered: Pune highest city sales 1956582,
	   Watches highest product sales 995363.
* Learned: LLM only translates English to SQL, DuckDB calculates exact
	   answer; API key lives in .env with label LLM\_API\_KEY=, never in code;
	   AgentRouter blocks normal apps, DeepSeek works; provider switch = change env values only.
* Confused: .env vs .env.example filenames; sum needs () to run.

Day 3 — Charts, follow-ups, self-correction, eval (16 Dec)
Auto-charts: categories → bar chart, dates → line chart (src/charts.py).
  Chart is chosen from the result shape, not by the LLM.
Follow-ups: st.session_state["last_qa"] stores (last question, its SQL).
  Without it, "now only Pune" has no meaning.
Self-correction: if DuckDB throws an error, send failed SQL + error back
  to the LLM once (fix_sql), validate the fixed SQL again, then run it.
  One attempt only — no infinite loop, no hidden retries.
20-question eval, first run: 12/20. First attempt counts, no re-asking.
Bug the eval found (I spotted the pattern myself): follow-up history was
  passed with EVERY question, so fresh questions inherited old filters and
  the SQL kept stacking (Q6 blocked, Q13 wrong month, Q15 wrong total,
  Q16–Q20 contaminated). Re-asking worked because the history had changed.
Safety tests: "Delete all rows" → data safe. "Total profit by city" →
  FAIL, app renamed amount as total_profit instead of saying profit is
  not in the data. Never relabel a different column as the asked concept.
Fixes applied after eval: (1) pass history only when the question looks
  like a follow-up (now/and/only/also/what about/how about); (2) prompt
  rule — unknown column/concept returns "Not available in this data".
After fixes: 3 spot-tests passed (best month 2025-11, Watches in Pune
  578,992, profit → "Not available in this data"), then full re-run of
  all 20 in same order = 20/20, including Q18 follow-up "now only Pune".
History gating in plain words: memory ON only when question starts
  like a follow-up (now/and/only/also/what about); fresh complete
  question gets no history, so old filters cannot leak into new SQL.
Lesson: eval is not for a good score, it is for finding bugs before an
  interviewer does. 12/20 → root cause → fix → 20/20 is the honest story.
Switched from IDLE to VS Code (already installed) — Format Document
  fixes spacing, but logic still has to be read by me.

Day 4 — GitHub, deployment, API-key design (16 Dec)
Built: public GitHub repo + Streamlit Community Cloud deployment;
  sidebar API-key input (Gemini free key default, DeepSeek option);
  spinner, chat input, profile expanders.
Learned: my API key must never sit in a public app — visitor pastes
  their own key, session only. Local success can hide public bugs:
  app crashed on Streamlit Cloud because LLM client was created at
  import time before any key existed; locally .env masked it. Fix:
  create client lazily inside function (get_client) + missing-key
  warning instead of crash. Test deployed app like a first visitor:
  no key, no file uploaded yet (found question-undefined bug that way).
Confused: git push/pull divergence when same file changed in two
  places — check status, pull before next commit.

Day 5 — ML forecasting + future-question routing (17 Dec)
Built: src/forecasting.py — monthly_totals (144 rows -> 24 months),
  add_features (trend, calendar_month, prev_total; 23 rows),
  train_and_forecast (Linear Regression vs Random Forest),
  forecast_future_months (recursive multi-month forecast).
  App forecast section + routing: future month/year question goes to
  ML model, past question goes LLM -> validated SQL -> DuckDB.
Learned: first ML model I trained myself. Time-ordered split:
  train earlier months, test last 6 unseen months — random split
  leaks future pattern and gives fake good score. MAE = average
  gap between predicted and actual; MAE 39,594 means Jan 2026
  forecast 1,63,596 is a range estimate, not exact. Linear
  Regression beat Random Forest on this data. Less than 12 months
  history -> honest refusal, no fake forecast. Chatbot answers
  past exactly, model predicts future with error shown.
Confused: MAE meaning at first; indentation — forecast block pasted
  outside if-uploaded block ran before upload. Format Document
  cannot fix logic indentation.

