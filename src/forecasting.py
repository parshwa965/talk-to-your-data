import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error


def monthly_totals(df, date_col="date", value_col="amount"):
    data = df.dropna(subset=[date_col, value_col]).copy()
    data["month"] = data[date_col].dt.to_period("M").dt.to_timestamp()
    monthly = data.groupby("month")[value_col].sum().reset_index()
    monthly = monthly.rename(columns={value_col: "total"})
    return monthly.sort_values("month").reset_index(drop=True)

def add_features(monthly):
    data = monthly.copy()
    data["trend"] = range(len(data))
    data["calendar_month"] = data["month"].dt.month
    data["prev_total"] = data["total"].shift(1)
    return data.dropna().reset_index(drop=True)

def train_and_forecast(monthly):
    if len(monthly) < 12:
        return None

    data = add_features(monthly)
    features = ["trend", "calendar_month", "prev_total"]
    split = len(data) - 6
    train, test = data.iloc[:split], data.iloc[split:]

    models = {
        "Linear Regression": LinearRegression(),
        "Random Forest": RandomForestRegressor(n_estimators=200, random_state=42),
    }

    best = None
    for name, model in models.items():
        model.fit(train[features], train["total"])
        predictions = model.predict(test[features])
        mae = mean_absolute_error(test["total"], predictions)
        if best is None or mae < best["mae"]:
            best = {"name": name, "model": model, "mae": mae}

    last = monthly.iloc[-1]
    next_month = last["month"] + pd.DateOffset(months=1)
    next_row = pd.DataFrame([{
        "trend": len(monthly),
        "calendar_month": next_month.month,
        "prev_total": last["total"],
    }])
    forecast = float(best["model"].predict(next_row[features])[0])

    return {
        "model_name": best["name"],
        "mae": float(best["mae"]),
        "next_month": next_month,
        "forecast": forecast,
        "test_actual": test["total"].tolist(),
        "test_months": test["month"].tolist(),
    }


def forecast_future_months(monthly, months_ahead=1):
    if len(monthly) < 12 or months_ahead < 1:
        return None

    data = add_features(monthly)
    features = ["trend", "calendar_month", "prev_total"]
    split = len(data) - 6
    train, test = data.iloc[:split], data.iloc[split:]

    models = {
        "Linear Regression": LinearRegression(),
        "Random Forest": RandomForestRegressor(n_estimators=200, random_state=42),
    }
    best = None
    for name, model in models.items():
        model.fit(train[features], train["total"])
        mae = mean_absolute_error(test["total"], model.predict(test[features]))
        if best is None or mae < best["mae"]:
            best = {"name": name, "model": model, "mae": mae}

    rows = []
    prev_total = float(monthly.iloc[-1]["total"])
    month = monthly.iloc[-1]["month"]
    for step in range(1, months_ahead + 1):
        month = month + pd.DateOffset(months=1)
        row = pd.DataFrame([{
            "trend": len(monthly) + step - 1,
            "calendar_month": month.month,
            "prev_total": prev_total,
        }])
        value = float(best["model"].predict(row[features])[0])
        rows.append({"month": month, "forecast": value})
        prev_total = value

    return {"model_name": best["name"], "mae": float(best["mae"]), "rows": rows}