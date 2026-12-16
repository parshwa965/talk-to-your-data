"""Cleaning: safe fixes automatic + logged, judgement calls flagged.

Rules (from build plan):
- Never modify the user's original file; clean a copy.
- Safe: trim spaces, drop empty rows, exact duplicates, parse numbers
  stored as text ("₹1,20,000"), standardise date formats, normalise
  category case ("Pune" / "pune " / "PUNE").
- Warn, don't silently decide: missing values, near-duplicate categories,
  ambiguous dates, outliers.
- Every action goes into a cleaning report the user can review.

Day 1/2 task: implement clean_dataframe step by step.
"""
import pandas as pd


def clean_dataframe(df: pd.DataFrame):
    """Return (cleaned_df, report_list_of_strings)."""
    cleaned = df.copy()
    report = []

    before = len(cleaned)
    cleaned = df.drop_duplicates()
    after = len(cleaned)
    report.append(f"Removed {before-after} Duplicate rows ")
  

    if "city" in cleaned.columns:
        cleaned["city"] = cleaned["city"].str.strip().str.title()
        report.append("Standardised city names (trimmed spaces, fixed capitalisation)")
    if "amount" in cleaned.columns:
        cleaned["amount"] = pd.to_numeric(
        cleaned["amount"].astype(str).str.replace("₹", "", regex=False).str.replace(",", "", regex=False).str.strip(),
        errors="coerce",
        )
        report.append("Converted amount to numbers (removed ₹ and commas)")
    if "date" in cleaned.columns:
        parsed = pd.to_datetime(cleaned["date"], errors="coerce", format="%Y-%m-%d")
        remaining = parsed.isna()
        parsed[remaining] = pd.to_datetime(
            cleaned.loc[remaining, "date"],
            errors="coerce",
            format="mixed",
            dayfirst=True,
        )
        cleaned["date"] = parsed
        report.append("Standardised dates to one format (day/month/year assumed for slash dates)")
    return cleaned,report

    
