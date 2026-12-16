BLOCKED_WORDS = [
    "drop", "delete", "update", "insert", "alter",
    "create", "truncate", "copy", "attach", "pragma",
]


def validate_sql(sql):
    cleaned = sql.strip().rstrip(";")
    lowered = cleaned.lower()

    if not lowered.startswith("select"):
        return False, "Only SELECT queries are allowed."

    if ";" in cleaned:
        return False, "Only one query at a time is allowed."

    for word in BLOCKED_WORDS:
        if word in lowered:
            return False, f"Blocked word found: {word}"

    return True, cleaned
