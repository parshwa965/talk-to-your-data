import pandas as pd
import plotly.express as px


def make_chart(result):
    if result is None or len(result) < 2 or len(result.columns) < 2:
        return None

    x_col = result.columns[0]
    y_col = result.columns[1]

    if not pd.api.types.is_numeric_dtype(result[y_col]):
        return None

    if pd.api.types.is_datetime64_any_dtype(result[x_col]):
        return px.line(result, x=x_col, y=y_col, markers=True)

    return px.bar(result, x=x_col, y=y_col)
