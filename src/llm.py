import os
from dotenv import load_dotenv
from openai import OpenAI, api_key

load_dotenv()

PROVIDERS = {
    "gemini": {
        "base_url": "https://generativelanguage.googleapis.com/v1beta/openai/",
        "model": "gemini-3.5-flash-lite",
    },
    "deepseek": {
        "base_url": "https://api.deepseek.com",
        "model": "deepseek-flash",
    },
}

def get_client(api_key=None, provider="deepseek"):
    cfg = PROVIDERS.get(provider, PROVIDERS["deepseek"])
    return OpenAI(
        api_key=api_key or os.getenv("LLM_API_KEY"),
        base_url=cfg["base_url"],
    )

def get_model(provider="deepseek"):
    return PROVIDERS.get(provider, PROVIDERS["deepseek"])["model"]


def generate_sql(question, schema_text, history=None, api_key=None, provider="deepseek"):
    history_text = ""
    if history:
        history_text = f"Previous question: {history[0]}\nPrevious SQL: {history[1]}\nIf new question is a follow-up, combine it with previous SQL."
    prompt = f"""
You are a SQL expert for DuckDB.
Table name is: data
Columns:
{schema_text}

Rules:
- Return only one SQL query, nothing else.
- Only SELECT queries allowed.
- No markdown, no explanation, no semicolon at end.
- Use exact column names given above.
- If question asks for a column/concept not in schema (like profit when only amount exists), return exactly: SELECT 'Not available in this data' AS message
- Never rename a different column to pretend it is the asked concept.
{history_text}
Question: {question}
SQL:
"""
    client = get_client(api_key, provider)
    response = client.chat.completions.create(
        model=get_model(provider),
        messages=[{"role": "user", "content": prompt}],
        temperature=0,
    )
    return response.choices[0].message.content.strip()

def fix_sql(question, schema_text, failed_sql, error_text, api_key=None, provider="deepseek"):
    prompt = f"""
You are a SQL expert for DuckDB.
Table name is: data
Columns:
{schema_text}

This SQL failed:
{failed_sql}

DuckDB error:
{error_text}

Original question: {question}
Return only one corrected SELECT query, nothing else.
No markdown, no explanation, no semicolon at end.
SQL:
"""
    client = get_client(api_key, provider)
    response = client.chat.completions.create(
        model=get_model(provider),
        messages=[{"role": "user", "content": prompt}],
        temperature=0,
    )
    return response.choices[0].message.content.strip()
