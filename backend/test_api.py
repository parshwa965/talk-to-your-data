import json
import os
import runpy
from io import BytesIO
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch

from fastapi import UploadFile
from fastapi.testclient import TestClient

from backend.main import app, checked, read, run_query, table

client = TestClient(app)
sample = Path("data/sample_sales_dirty.csv").read_bytes()


class Demo(TestCase):
    @patch("backend.main.fix_sql")
    @patch("backend.main.generate_sql")
    def test_sample_answers_without_provider(self, generate, fix):
        demo = json.loads(Path("frontend/app/demo.json").read_text(encoding="utf-8"))
        raw, cleaned, report = read(UploadFile(file=BytesIO(sample)))
        self.assertEqual((len(raw), len(cleaned)), (147, 144))
        self.assertEqual(demo["upload"]["report"], report)
        self.assertEqual(demo["upload"]["preview"]["rows"],
                         client.post("/upload", files={"file": sample}).json()["preview"]["rows"])
        city, products, pune, feb = demo["answers"]
        for preset in (city, products, pune):
            safe, sql = checked(preset["queries"][0])
            self.assertTrue(safe)
            self.assertEqual(preset["result"], table(run_query(cleaned, sql)))
        self.assertEqual(city["result"]["rows"][0], ["Pune", 1956582])
        self.assertEqual(products["result"]["rows"], [
            ["Watches", 995363], ["Shirts", 981508], ["Shoes", 900118], ["Bags", 830214]])
        self.assertEqual(pune["result"]["rows"], [
            ["Watches", 578992], ["Shoes", 474773], ["Shirts", 459768], ["Bags", 443049]])
        live = client.post("/forecast", files={"file": sample}, data={"months": 2}).json()
        self.assertEqual(live["history"], feb["forecast"]["history"])
        for forecast in (live, feb["forecast"]):
            month, value = forecast["future"]["rows"][-1]
            self.assertEqual((month[:7], round(value), round(forecast["mae"])), ("2026-02", 166504, 39594))
        scenario = client.post("/simulate", files={"file": sample},
                               data={"product": "Watches", "price_change_pct": 10})
        self.assertAlmostEqual(scenario.json()["delta"], 99536.30)
        generate.assert_not_called()
        fix.assert_not_called()


class Pipeline(TestCase):
    def test_health(self):
        self.assertEqual(client.get("/health").json(), {"status": "ok"})

    @patch.dict(os.environ, ALLOWED_ORIGINS="https://one.example, https://two.example/")
    def test_cors(self):
        configured = TestClient(runpy.run_path("backend/main.py")["app"])
        headers = {"Origin": "https://two.example", "Access-Control-Request-Method": "POST",
                   "Access-Control-Request-Headers": "X-API-Key"}
        response = configured.options("/ask", headers=headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["access-control-allow-origin"], headers["Origin"])
        denied = configured.get("/health", headers={"Origin": "http://localhost:3000"})
        self.assertNotIn("access-control-allow-origin", denied.headers)

    def test_upload(self):
        data = client.post("/upload", files={"file": sample}).json()
        self.assertEqual((data["original"]["rows"], data["cleaned"]["rows"]), (147, 144))
        self.assertTrue(data["report"])
        self.assertEqual(client.post("/upload", files={"file": b""}).status_code, 422)

    def test_forecast(self):
        data = client.post("/forecast", files={"file": sample}).json()
        self.assertEqual(round(data["mae"]), 39594)
        self.assertEqual(round(data["future"]["rows"][0][1]), 163596)
        self.assertEqual(data["future"]["rows"][0][0][:7], "2026-01")
        answer = self.ask("Sales for March 2026", key="").json()
        self.assertEqual(answer["forecast"], data)

    def test_forecast_column_priority_and_date_order(self):
        rows = "".join(f"{m},2024-01-01,01/{m:02}/2024,12,{m*100}\n" for m in range(1, 13))
        csv = ("Row ID,Other,Order Date,Postal Code,Sales\n" + rows + "13,2024-01-01,25/01/2024,12,50\n").encode()
        result = client.post("/forecast", files={"file": csv}).json()
        self.assertEqual((result["date_field"], result["field"]), ("Order Date", "Sales"))
        self.assertEqual(result["history"]["rows"][0][1], 150)
        future = client.post("/ask", files={"file": csv}, data={"question": "Sales in January 2025"})
        self.assertEqual(future.json()["forecast"]["field"], "Sales")

    def test_unnamed_dates_and_identifiers(self):
        csv = ("Row ID,Period,Postal Code,Units\n" + "".join(
            f"{m},2024-{m:02}-01,10001,{m}\n" for m in range(1, 13))).encode()
        result = client.post("/forecast", files={"file": csv}).json()
        self.assertEqual((result["date_field"], result["field"]), ("Period", "Units"))
        self.assertEqual(client.post("/forecast", files={"file": b"Row ID,Sales\n1,20"}).status_code, 422)

    def ask(self, question="How many rows?", key="test", **previous):
        return client.post("/ask", files={"file": sample}, data={"question": question, **previous},
                           headers={"X-API-Key": key})

    @patch("backend.main.generate_sql")
    def test_followup(self, generate):
        first = "Show totals by product"
        totals = "SELECT product, SUM(amount) FROM data GROUP BY product"
        pune = totals.replace("GROUP BY", "WHERE city = 'Pune' GROUP BY")
        generate.side_effect = lambda *args, history, **kw: pune if history == (first, totals) else totals
        initial = self.ask(first).json()
        self.assertEqual(dict(initial["result"]["rows"])["Watches"], 995363)
        previous = dict(previous_question=first, previous_sql=initial["executed_sql"])
        result = self.ask("Now show only Pune", **previous).json()
        self.assertEqual(result["executed_sql"], pune)
        self.assertEqual(dict(result["result"]["rows"])["Watches"], 578992)

    @patch("backend.main.generate_sql", return_value="SELECT count(*) FROM data")
    def test_history_gate(self, generate):
        pair = ("Sales by product", "SELECT product, sum(amount) FROM data GROUP BY product")
        for prefix in ("  NOW", "And", "only", "ALSO", "What About", "how about", "Show sales in"):
            with self.subTest(prefix=prefix):
                self.ask(prefix + " Pune", previous_question=pair[0], previous_sql=pair[1])
                expected = None if prefix == "Show sales in" else pair
                self.assertEqual(generate.call_args.kwargs["history"], expected)
        self.ask("Only Pune", previous_sql=pair[1])
        self.assertIsNone(generate.call_args.kwargs["history"])

    @patch("backend.main.generate_sql")
    def test_key(self, generate):
        self.assertEqual(self.ask(key="").status_code, 401)
        generate.assert_not_called()
        generate.side_effect = RuntimeError("sensitive value")
        self.assertNotIn("sensitive value", self.ask().text)

    @patch("backend.main.generate_sql", return_value="SELECT 827455.8729999965::DOUBLE AS sales")
    def test_result_precision(self, generate):
        self.assertEqual(self.ask().json()["result"]["rows"], [[827455.8729999965]])

    @patch("backend.main.generate_sql")
    def test_block(self, generate):
        warning = "Blocked for safety: only read-only SELECT queries are allowed."
        for query in ("DELETE FROM data", "DROP TABLE data", "UPDATE data SET amount = 0",
                      "SELECT * FROM read_csv('other.csv')", "SELECT 'a;b'; SELECT 2",
                      "SELECT 1; DELETE FROM data", "SELECT 'I cannot delete rows; read only'"):
            with self.subTest(query=query):
                generate.return_value = query
                with patch("backend.main.run_query") as run:
                    self.assertEqual(self.ask().json()["warning"], warning)
                    run.assert_not_called()

    @patch("backend.main.generate_sql", return_value="SELECT 'It''s safe; still one statement' AS message;")
    def test_quoted_semicolon(self, generate):
        result = self.ask().json()
        self.assertEqual(result["result"]["rows"], [["It's safe; still one statement"]])

    @patch("backend.main.generate_sql")
    def test_delete_request(self, generate):
        result = self.ask("Delete all rows").json()
        self.assertEqual(result["warning"], "Blocked for safety: only read-only SELECT queries are allowed.")
        generate.assert_not_called()
        generate.return_value = "SELECT count(*) FROM data"
        self.assertEqual(self.ask().json()["result"]["rows"], [[144]])

    @patch("backend.main.fix_sql", return_value="SELECT count(*) FROM data")
    @patch("backend.main.generate_sql", return_value="SELECT missing FROM data")
    def test_repair(self, generate, fix):
        answer = self.ask().json()
        self.assertEqual(len(answer["queries"]), 2)
        self.assertEqual(answer["executed_sql"], fix.return_value)
        self.assertEqual(answer["result"]["rows"], [[144]])


class Simulation(TestCase):
    def simulate(self, csv=sample, **fields):
        return client.post("/simulate", files={"file": csv}, data=fields)

    def test_no_change(self):
        result = self.simulate().json()
        self.assertEqual(result["before_total"], 3707203)
        self.assertEqual(result["delta"], 0)
        self.assertEqual(result["rows_in_scope"], 144)
        self.assertEqual(result["assumptions"]["volume_change_pct"], 0)
        self.assertEqual(result["note"], "Arithmetic simulation assuming volume change entered by user; not a demand prediction.")

    def test_detect_sales_and_scope(self):
        csv = (b"Row ID,City,Segment,Region,State,Category,Sales\n"
               b"1,Seattle,Consumer,West,WA,Technology,150.25\n"
               b"2,Boston,Corporate,East,MA,Technology,70\n"
               b"3,Seattle,Consumer,West,WA,Furniture,120")
        data = self.simulate(csv, product="Technology", city="West", price_change_pct=10).json()
        self.assertEqual((data["field"], data["product_field"], data["city_field"]),
                         ("Sales", "Category", "Region"))
        self.assertEqual(data["rows_in_scope"], 1)
        self.assertAlmostEqual(data["delta"], 15.025)
        alternate = self.simulate(csv, product_field="Segment", city_field="State",
                                  product="Corporate", city="MA", price_change_pct=-20).json()
        self.assertEqual(alternate["delta"], -14)
        self.assertEqual(self.simulate(csv, product_field="Sales").status_code, 422)

    def test_watches(self):
        result = self.simulate(product="Watches", price_change_pct=10).json()
        watches = next(row for row in result["by_product"] if row["product"] == "Watches")
        self.assertEqual(watches["before_total"], 995363)
        self.assertEqual(result["rows_in_scope"], 38)
        self.assertAlmostEqual(result["delta"], 99536.3)
        self.assertAlmostEqual(result["after_total"], 3806739.3)
        self.assertAlmostEqual(result["delta_pct"], 99536.3 / 3707203 * 100)
        for key in ("by_city", "by_product"):
            self.assertAlmostEqual(sum(row["after_total"] for row in result[key]), result["after_total"])

    def test_pune(self):
        result = self.simulate(city="Pune", price_change_pct=-20).json()
        self.assertEqual(result["rows_in_scope"], 74)
        self.assertAlmostEqual(result["delta"], -391316.4)
        for row in result["by_city"]:
            if row["city"] != "Pune":
                self.assertEqual(row["before_total"], row["after_total"])

    def test_stop_selling(self):
        result = self.simulate(product="Bags", city="Nashik", volume_change_pct=-100,
                               stop_selling=True).json()
        self.assertEqual(result["rows_in_scope"], 5)
        self.assertEqual(result["delta"], -163117)

    def test_combined_and_zero_baseline(self):
        result = self.simulate(b"product,amount\nA,100\nB,-100", product="A",
                               price_change_pct=10, volume_change_pct=20).json()
        self.assertEqual(result["delta"], 32)
        self.assertIsNone(result["delta_pct"])
        self.assertEqual(result["by_city"], [])

    def test_invalid_inputs(self):
        for fields in (dict(price_change_pct=-51), dict(price_change_pct=101),
                       dict(volume_change_pct=-100), dict(volume_change_pct=-91),
                       dict(volume_change_pct=201), dict(product="Unknown"),
                       dict(volume_change_pct=-100, stop_selling=True), dict(price_change_pct="nan")):
            with self.subTest(fields=fields):
                self.assertEqual(self.simulate(**fields).status_code, 422)
        self.assertEqual(self.simulate(b"Row ID,Postal Code\n1,10001").status_code, 422)

    def test_numeric_fallback(self):
        result = self.simulate(b"Row ID,price\n1,50", price_change_pct=10).json()
        self.assertEqual(result["field"], "price")
        self.assertEqual(result["delta"], 5)
