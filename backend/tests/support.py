"""A TestClient whose requests and responses read like the Flask ones these tests were written for."""
import base64

from fastapi.testclient import TestClient

from app.main import app

from .conftest import TEST_PASSWORD, TEST_USER

BASIC = "Basic " + base64.b64encode(f"{TEST_USER}:{TEST_PASSWORD}".encode()).decode()


class Response:
    def __init__(self, raw):
        self.raw = raw
        self.status_code = raw.status_code
        self.headers = raw.headers
        self.data = raw.content
        self.mimetype = raw.headers.get("content-type", "").split(";")[0]

    def get_json(self):
        return self.raw.json()

    def close(self):
        pass


class Client:
    def __init__(self, authenticated=True):
        self.http = TestClient(app, raise_server_exceptions=False, base_url="https://testserver")
        self.auth = {"Authorization": BASIC} if authenticated else {}

    def request(self, method, url, json=None, data=None, content_type=None, headers=None,
                query_string=None):
        headers = {**self.auth, **(headers or {})}
        if content_type:
            headers["Content-Type"] = content_type
        return Response(self.http.request(method, url, params=query_string, json=json, content=data, headers=headers, follow_redirects=False))

    def get(self, url, **kw):
        return self.request("GET", url, **kw)

    def post(self, url, **kw):
        return self.request("POST", url, **kw)

    def put(self, url, **kw):
        return self.request("PUT", url, **kw)

    def patch(self, url, **kw):
        return self.request("PATCH", url, **kw)

    def delete(self, url, **kw):
        return self.request("DELETE", url, **kw)
