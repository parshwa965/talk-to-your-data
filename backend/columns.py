"""Column choices for the forecast and simulator, without changing the query data."""
import re

import pandas as pd


def value_column(df):
    candidates = [c for c in df.select_dtypes(include="number")
                  if df[c].notna().any() and not re.search(
                      r"(?:^|[\W_])(id|code|zip|year|month|date)$|postal|postcode", c.strip(), re.I)]
    preferred = ("sales", "amount", "revenue", "total")

    def rank(name):
        words = re.findall("[a-z]+", name.lower())
        if len(words) == 1 and words[0] in preferred:
            return preferred.index(words[0])
        return 4 if any(w in preferred for w in words) else 5

    return min(candidates, key=rank, default=None)


def date_column(df):
    for name in sorted(df, key=lambda c: "date" not in c.lower()):
        column = df[name]
        if pd.api.types.is_datetime64_any_dtype(column):
            if column.notna().any():
                return name, column
            continue
        # Avoid interpreting row IDs and prices as Unix timestamps.
        if not pd.api.types.is_string_dtype(column.dtype) and "date" not in name.lower():
            continue
        values = column.dropna().astype(str)
        if values.empty:
            continue
        # Infer slash-date order once so ambiguous days follow the rest of the file.
        day_first = values.str.match(r"^(?:1[3-9]|2\d|3[01])[/.-]").any()
        parsed = pd.to_datetime(values, format="mixed", errors="coerce", dayfirst=day_first)
        if parsed.notna().mean() >= .8:
            return name, parsed
    return None, None
