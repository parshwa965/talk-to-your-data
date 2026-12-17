from pathlib import Path
from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.main import app

client = TestClient(app)
sample = Path("data/sample_sales_dirty.csv").read_bytes()


class Pipeline(TestCase):
    def test_upload(self):
        data = client.post("/upload", files={"file": sample}).json()
        self.assertEqual((data["original"]["rows"], data["cleaned"]["rows"]), (147, 144))
        self.assertTrue(data["report"])
        self.assertEqual(client.post("/upload", files={"file": b""}).status_code, 422)

    def test_forecast(self):
        data = client.post("/forecast", files={"file": sample}).json()
        self.assertEqual(round(data["mae"]), 39594)
        answer = self.ask("Sales for March 2026", key="").json()
        self.assertEqual(answer["forecast"], data)
        self.assertEqual(client.post("/simulate").status_code, 501)

    def ask(self, question="How many rows?", key="test"):
        return client.post("/ask", files={"file": sample}, data={"question": question},
                           headers={"X-API-Key": key})

    @patch("backend.main.generate_sql")
    def test_key(self, generate):
        self.assertEqual(self.ask(key="").status_code, 401)
        generate.assert_not_called()
        generate.side_effect = RuntimeError("sensitive value")
        self.assertNotIn("sensitive value", self.ask().text)

    @patch("backend.main.generate_sql")
    def test_block(self, generate):
        for query in ("DELETE FROM data", "SELECT * FROM read_csv('other.csv')"):
            generate.return_value = query
            self.assertIn("Blocked", self.ask().json()["warning"])

    @patch("backend.main.fix_sql", return_value="SELECT count(*) FROM data")
    @patch("backend.main.generate_sql", return_value="SELECT missing FROM data")
    def test_repair(self, generate, fix):
        answer = self.ask().json()
        self.assertEqual(len(answer["queries"]), 2)
        self.assertEqual(answer["result"]["rows"], [[144]])
