"""Profiling: understand an uploaded table before answering questions.

Why this exists: the LLM needs the schema (column names + types) to write
correct SQL, and the user needs to know if their data has problems
(missing values, duplicates) before trusting any answer.
"""
import pandas as pd


def profile_dataframe(df: pd.DataFrame) -> dict:
    """Return a simple profile of the DataFrame.

    DAY 1 TASK (Parshwa writes this):
    Return a dict with:
      - "rows": number of rows
      - "columns": list of column names
      - "missing_per_column": {column: count of missing values}
      - "duplicate_rows": number of exact duplicate rows
      - "dtypes": {column: type as string}

    Hints (logic you already know, syntax is the only new part):
      - len(df)                -> row count, like COUNT(*) in SQL
      - list(df.columns)       -> column names
      - df.isna().sum()        -> missing count per column
      - df.duplicated().sum()  -> duplicate row count
      - df.dtypes              -> type of each column
    """
    raise NotImplementedError("Day 1 task: implement profile_dataframe")

def profile_dataframe(df):
    return {	
        "rows": len(df),                          			# len(df)
        "columns": list(df.columns),		 			# list(df.columns)
        "missing_per_column": df.isna().sum().to_dict(),  		# df.isna().sum()
        "duplicate_rows": int(df.duplicated().sum()),           				# df.duplicated().sum()
        "dtypes": {col: str(dtype) for col, dtype in df.dtypes.items()},
    }