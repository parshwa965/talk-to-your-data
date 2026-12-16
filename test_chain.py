import pandas as pd
from src.cleaning import clean_dataframe
from src.llm import generate_sql
from src.validator import validate_sql
from src.query import run_query

df = pd.read_csv("data/sample_sales_dirty.csv")
cleaned_df, report = clean_dataframe(df)
print("Cleaning report:", report)

schema_text = "date DATE, product TEXT, city TEXT, amount INTEGER"
question = "Which city has the highest total sales?"

sql = generate_sql(question, schema_text)
print("Generated SQL:", sql)

is_safe, checked_sql = validate_sql(sql)
print("Safe:", is_safe)

if is_safe:
    result = run_query(cleaned_df, checked_sql)
    print(result)
else:
    print("Blocked:", checked_sql)
