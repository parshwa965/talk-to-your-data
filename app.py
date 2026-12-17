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
st.html("""
<style>
.stApp, [data-testid="stHeader"] { background: #080f20; color: #f2f6ff; }
[data-testid="stMainBlockContainer"] {
    max-width: 68rem;
    padding: 4.5rem clamp(1rem, 4vw, 4rem) 3rem;
}
[data-testid="stSidebar"], .st-key-upload, .st-key-cleaning, .st-key-forecast, .st-key-ask {
    background: #101c32;
    border-color: #293953;
    color: #f2f6ff;
}
.stApp :is(h1,h2,h3,label,button), .stApp [data-testid="stWidgetLabel"] { color: inherit; }
.stApp :is([data-testid="stFileUploaderDropzoneInstructions"] span, [data-testid="stTooltipIcon"] *,
           [data-testid="stExpandSidebarButton"] *, [data-testid="stCollapseSidebarButton"] *),
.intro { color: #b0bfd9; }
.stApp [data-testid="stCaptionContainer"] { color: #b0bfd9; opacity: 1; }
.stApp :is(.stSelectbox div:has(> input), [data-testid="stTextInputRootElement"], input,
           [data-testid="stFileUploaderDropzone"], [data-testid="stChatInput"] > div, textarea) {
    background: #091427;
    color: #edf4ff;
    border-color: #415473;
}
.stApp [data-testid="stFileUploaderDropzone"] { border-style: dashed; padding: 1.25rem; }
.stApp [data-testid="stFileUploaderDropzone"] button {
    background: #66e4fa;
    color: #071426;
    border: none;
    font-weight: 600;
}
.stApp [data-testid="stFileUploaderDropzone"] button:hover { background: #a2f2ff; }
.stApp h3 { font-size: 1.3rem; padding: .25rem 0; }
.stApp h1 { font-size: clamp(1.65rem, 4vw, 2.5rem); letter-spacing: -.03em; padding: 0; margin: 0; }
.stApp .intro { margin: .4rem 0 1rem; }
.stApp li::marker { color: #66e4fa; }
.stApp [data-testid="stMetricValue"] { color: #66e4fa; font-variant-numeric: tabular-nums; }
.stApp [data-testid="stMetric"] { background: #091427; border-color: #293953; }
.stApp summary { color: #c6f5ff; background: #142641; }
.st-key-ask .stButton button {
    background: #192e49;
    color: #c6f5ff;
    border: 1px solid #395778;
    border-radius: 2rem;
}
.st-key-ask .stButton button:hover { border-color: #66e4fa; }
.stApp textarea::placeholder { color: #aebed6; }
.stApp :focus-visible { outline: 2px solid #66e4fa; outline-offset: 2px; }
.stApp h1::before {
    content: "";
    display: inline-block;
    width: 1.28em;
    height: 1em;
    margin-right: .35em;
    vertical-align: -.12em;
    background: linear-gradient(100deg, #ff51ba, #ab82ff, #39eaff);
    mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 51 40'%3E%3Cpath stroke='black' stroke-width='4' stroke-linecap='round' d='M2 17v6 M10 10v20 M18 2v36 M26 13v14 M34 6v28 M42 12v16 M49 18v4'/%3E%3C/svg%3E") center / contain no-repeat;
}
</style>
<h1>Talk to Your Data</h1>
<p class="intro">Upload a CSV to review changes, forecast trends and ask questions in plain English.</p>
""")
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
upload = st.container(key="upload", border=True)
with upload:
    st.subheader("Upload a CSV", anchor=False)
    uploaded = st.file_uploader("Upload your CSV file", type=["csv"], label_visibility="collapsed")
question = None

if uploaded is not None:
    try:
        df = pd.read_csv(uploaded)
    except Exception as e:
        st.error(f"Could not read this file: {e}")
        st.stop()

    upload.success(f"Loaded {len(df)} rows and {len(df.columns)} columns.")
    upload.dataframe(df.head(20))
    with upload.expander("Data profile (original)"):
        st.write(profile_dataframe(df))
    cleaned_df, cleaning_report = clean_dataframe(df)
    with st.container(key="cleaning", border=True):
        st.subheader("Cleaning report", anchor=False)
        st.metric("Rows after cleaning", f"{len(cleaned_df):,}", border=True)
        st.markdown("\n".join(f"- {change}" for change in cleaning_report))
        preview = cleaned_df.head(20)
        date_format = {}
        if "date" in preview and pd.api.types.is_datetime64_any_dtype(preview["date"]):
            dates = preview["date"].dropna()
            if dates.equals(dates.dt.normalize()):
                date_format["date"] = st.column_config.DatetimeColumn(format="DD MMM YYYY")
        st.dataframe(preview, column_config=date_format)
        with st.expander("Cleaned data profile"):
            st.write(profile_dataframe(cleaned_df))

    forecast = st.container(key="forecast", border=True)
    forecast.subheader("Sales forecast (ML)", anchor=False)
    date_cols = cleaned_df.select_dtypes(include=["datetime64[ns]", "datetime64[us]"]).columns
    numeric_cols = cleaned_df.select_dtypes(include=["number"]).columns
    if len(date_cols) > 0 and len(numeric_cols) > 0:
        monthly = monthly_totals(cleaned_df, date_cols[0], numeric_cols[0])
        forecast_result = train_and_forecast(monthly)
        if forecast_result is None:
            forecast.info("Not enough monthly history to forecast reliably (need at least 12 months).")
        else:
            forecast.write(f"Model: {forecast_result['model_name']}")
            estimate, error = forecast.columns(2)
            estimate.metric(
                f"Forecast for {forecast_result['next_month'].strftime('%b %Y')}",
                f"{forecast_result['forecast']:,.0f}",
                help="Estimate, not exact. MAE shows the typical error.",
                border=True,
            )
            error.metric("Average test error (MAE)", f"{forecast_result['mae']:,.0f}", border=True)
            chart_data = monthly.copy()
            forecast_row = pd.DataFrame([{
                "month": forecast_result["next_month"],
                "total": forecast_result["forecast"],
            }])
            chart_data = pd.concat([chart_data, forecast_row], ignore_index=True)
            forecast.line_chart(chart_data.set_index("month")["total"])
    else:
        forecast.info("Forecast needs one date column and one numeric column.")
    with st.container(key="ask", border=True):
        st.subheader("Ask a question", anchor=False)
        with st.container(horizontal=True):
            for example in ("How many rows are there?", "Show the first 5 rows", "Which columns have missing values?"):
                if st.button(example):
                    question = example
        question = st.chat_input("Ask a question about your data") or question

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
        st.dataframe(pd.DataFrame(future["rows"]), column_config={
            "month": st.column_config.DatetimeColumn(format="MMM YYYY")
        })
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
    guide, examples = st.columns(2)
    with guide:
        st.subheader("How it works", anchor=False)
        st.markdown("""
        1. Upload a CSV and review the cleaning report.
        2. Check the forecast if you have 12 months of data.
        3. Add your API key in Settings to ask questions and inspect the SQL behind each answer.
        """)
    with examples:
        st.subheader("Sample questions", anchor=False)
        st.markdown("""
        - How many rows are in the data?
        - Which city had the highest sales?
        - How did sales change each month?
        """)
