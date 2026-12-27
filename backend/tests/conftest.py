"""Points config and data at a throwaway directory before the app is imported, so tests never touch real files."""
import json
import os
import shutil
import tempfile

_ROOT = tempfile.mkdtemp(prefix="flashserver-tests-")
os.environ["FLASH_CONFIG_DIR"] = os.path.join(_ROOT, "config")
os.environ["FLASH_DATA_DIR"] = os.path.join(_ROOT, "data")
os.environ["FLASH_ALLOW_MISSING"] = "1"
os.environ.pop("DOCKER_HOST", None)

import pytest  # noqa: E402

from app import settings, startup  # noqa: E402

TEST_USER = "tester"
TEST_PASSWORD = "test-password"


@pytest.fixture(autouse=True)
def clean_dirs():
    """Every test starts with fresh databases and only the test login."""
    shutil.rmtree(_ROOT, ignore_errors=True)
    os.makedirs(settings.CREDENTIALS_DIR)
    os.makedirs(settings.DATA_DIR)
    with open(os.path.join(settings.CREDENTIALS_DIR, "auth.json"), "w") as f:
        json.dump({"username": TEST_USER, "password": TEST_PASSWORD}, f)
    with open(settings.APP_CONFIG_FILE, "w") as f:
        json.dump({}, f)
    startup.init_databases()
    yield


def pytest_sessionfinish(session, exitstatus):
    shutil.rmtree(_ROOT, ignore_errors=True)
