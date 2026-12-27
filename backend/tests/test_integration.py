"""The assembled application: health, routing and error shapes."""
from tests.support import Client


def test_health_is_public():
    response = Client(authenticated=False).get("/api/health")
    assert (response.status_code, response.get_json()) == (200, {"status": "ok"})


def test_summary_and_unknown_routes():
    client = Client()
    assert "total_invoiced" in client.get("/api/invoices/summary").get_json()
    missing = client.get("/api/nope")
    assert missing.status_code == 404 and "error" in missing.get_json()
    for old in ("/InvoiceGenerator/api/invoices", "/Finance/api/finance/summary", "/todo", "/health"):
        assert client.get(old).status_code == 404, old


def test_wrong_method_is_405():
    assert Client().delete("/api/finance/summary").status_code == 405


def test_non_numeric_id_is_404():
    assert Client().get("/api/invoices/abc").status_code == 404


def test_force_json_ignores_content_type():
    response = Client().post("/api/todo/items", data='{"text": "plain"}', content_type="text/plain")
    assert response.status_code == 201
