import duckdb


def run_query(df, sql):
    connection = duckdb.connect()
    connection.register("data", df)
    result = connection.execute(sql).fetchdf()
    connection.close()
    return result
