"""Talk to Your Data — Streamlit UI.

Day 1 scope: upload a CSV and preview it.
Later: profiling report, cleaning report, chat, charts, forecasting.
"""
import os
import re
import pandas as pd
import streamlit as st
from src.profiling import profile_dataframe
from src.cleaning import clean_dataframe
from src.llm import generate_sql, fix_sql
from src.validator import validate_sql
from src.query import run_query
from src.charts import make_chart
from src.forecasting import monthly_totals, train_and_forecast, forecast_future_months

st.set_page_config(page_title="Talk to Your Data", layout="wide")
st.title("Talk to Your Data")
st.sidebar.header("Settings")
provider_label = st.sidebar.selectbox(
    "AI provider",
    ["Gemini (free key)", "DeepSeek"],
)
provider = "gemini" if provider_label.startswith("Gemini") else "deepseek"
if provider == "gemini":
    st.sidebar.caption("Free key: aistudio.google.com/apikey → Create API key")
user_api_key = st.sidebar.text_input(
    f"Your {provider_label.split()[0]} API key",
    type="password",
    help="Key stays in this session only, never stored.",
)
st.write("Upload a CSV and ask questions in plain English.")

uploaded = st.file_uploader("Upload your CSV file", type=["csv"])
question = None

if uploaded is not None:
    try:
        df = pd.read_csv(uploaded)
    except Exception as e:
        st.error(f"Could not read this file: {e}")
        st.stop()

    st.success(f"Loaded {len(df)} rows and {len(df.columns)} columns.")
    st.dataframe(df.head(20))


    with st.expander("Data profile (original)"):
        st.write(profile_dataframe(df))
    cleaned_df, cleaning_report = clean_dataframe(df)
    st.subheader("Cleaning report")
    st.write(cleaning_report)
    st.write(f"Rows after cleaning: {len(cleaned_df)}")
    st.dataframe(cleaned_df.head(20))
    with st.expander("Cleaned data profile"):
        st.write(profile_dataframe(cleaned_df))
        
        st.subheader("Sales forecast (ML)")
        date_cols = cleaned_df.select_dtypes(include=["datetime64[ns]", "datetime64[us]"]).columns
        numeric_cols = cleaned_df.select_dtypes(include=["number"]).columns
    if len(date_cols) > 0 and len(numeric_cols) > 0:
        monthly = monthly_totals(cleaned_df, date_cols[0], numeric_cols[0])
        forecast_result = train_and_forecast(monthly)
        if forecast_result is None:
            st.info("Not enough monthly history to forecast reliably (need at least 12 months).")
        else:
            st.write(
                f"Model: {forecast_result['model_name']} | "
                f"Average test error (MAE): {forecast_result['mae']:,.0f}"
            )
            st.metric(
                f"Forecast for {forecast_result['next_month'].strftime('%b %Y')}",
                f"{forecast_result['forecast']:,.0f}",
                help="Estimate, not exact. Typical error shown above.",
            )
            chart_data = monthly.copy()
            forecast_row = pd.DataFrame([{
                "month": forecast_result["next_month"],
                "total": forecast_result["forecast"],
            }])
            chart_data = pd.concat([chart_data, forecast_row], ignore_index=True)
            st.line_chart(chart_data.set_index("month")["total"])
    else:
        st.info("Forecast needs one date column and one numeric column.")
    st.subheader("Ask a question")
    question = st.chat_input("Ask a question about your data")

future_target = None
if question and len(date_cols) > 0 and len(numeric_cols) > 0:
    month_names = {name: i + 1 for i, name in enumerate([
        "january", "february", "march", "april", "may", "june",
        "july", "august", "september", "october", "november", "december",
    ])}
    match = re.search(
        r"\b(" + "|".join(month_names) + r")\s+(20\d\d)\b",
        question.lower(),
    )
    if match:
        target = pd.Timestamp(year=int(match.group(2)), month=month_names[match.group(1)], day=1)
        if target > monthly["month"].max():
            future_target = target

if question and future_target is not None:
    months_ahead = (
        (future_target.year - monthly["month"].max().year) * 12
        + future_target.month - monthly["month"].max().month
    )
    future = forecast_future_months(monthly, months_ahead)
    if future is None:
        st.info("Not enough monthly history to forecast reliably (need at least 12 months).")
    else:
        target_row = future["rows"][-1]
        st.subheader("Forecast answer (ML estimate)")
        st.metric(
            f"Estimated sales for {target_row['month'].strftime('%b %Y')}",
            f"{target_row['forecast']:,.0f}",
        )
        st.write(
            f"Model: {future['model_name']} | Average test error (MAE): {future['mae']:,.0f}. "
            "This is a prediction from past monthly pattern, not an exact value from your data."
        )
        st.dataframe(pd.DataFrame(future["rows"]))
elif question and not user_api_key and not (provider == "deepseek" and os.getenv("LLM_API_KEY")):
    st.warning(f"Enter your {provider_label.split()[0]} API key in sidebar to ask questions.")
    st.stop()
elif question:
        schema_text = ", ".join(
            f"{col} {dtype}" for col, dtype in cleaned_df.dtypes.items()
        )
        q_lower = question.strip().lower()
        followup_starts = ("now", "and", "only", "also", "what about", "how about")
        history = st.session_state.get("last_qa") if q_lower.startswith(followup_starts) else None
        with st.spinner("Thinking... generating SQL"):
            sql = generate_sql(question, schema_text, history=history, api_key=user_api_key or None, provider=provider)
        st.write("Generated SQL:")
        st.code(sql, language="sql")

        is_safe, checked_sql = validate_sql(sql)
        if is_safe:
            try:
                result = run_query(cleaned_df, checked_sql)
            except Exception as e:
                st.warning("First SQL failed. Asking AI to fix it once...")
                fixed_sql = fix_sql(question, schema_text, checked_sql, str(e), api_key=user_api_key or None, provider=provider)
                is_safe2, checked_sql = validate_sql(fixed_sql)
                if not is_safe2:
                    st.error(f"Fixed SQL blocked for safety: {checked_sql}")
                    st.stop()
                st.write("Corrected SQL:")
                st.code(checked_sql, language="sql")
                result = run_query(cleaned_df, checked_sql)
            st.write("Answer:")
            st.dataframe(result)
            st.session_state["last_qa"] = (question, checked_sql)
            chart = make_chart(result)
            if chart is not None:
                st.plotly_chart(chart)
        else:
            st.error(f"Blocked for safety: {checked_sql}")
if uploaded is None:
    st.info("No file yet. Upload a CSV to start.")
