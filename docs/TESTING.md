# Testing

`./scripts/system.sh --test` installs missing dependencies, runs the front-end tests and build, then the back-end tests.

* **Back end** (`backend/tests`, pytest): `conftest.py` points `FLASH_CONFIG_DIR` and `FLASH_DATA_DIR` at a temporary directory before the app is imported, and gives each test fresh databases. Google, Gmail, Twilio and SimpleFIN are mocked. No real file or credential is touched.
* **Front end** (`frontend/src/test`, Vitest and Testing Library): pure logic (ordering, colour, totals, projection, sanitizing) and each page against a mocked `fetch`.

jsdom does not lay out or draw, so drag positioning, charts and styling need a look in a real browser.
