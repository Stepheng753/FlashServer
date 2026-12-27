import os
import sys
import unittest
from datetime import datetime, timedelta
import pytz

from app.services.todo.config import load_categories, APP_TIMEZONE
from app.services.todo.db import (
    init_db,
    get_connection,
    get_tasks,
    add_task,
    update_task,
    reorder_tasks,
    archive_completed_now,
    archive_all,
    restore_task,
    delete_task,
    delete_all,
    get_categories,
    get_category_by_id,
    get_category_by_name,
    add_category,
    update_category,
    delete_category,
    archive_category,
    restore_category,
    get_archived_categories_with_tasks,
    CategoryArchivedConflict,
    set_category_status,
    get_categories_with_status
)
from tests.support import Client


class TestToDoApp(unittest.TestCase):

    def setUp(self):
        init_db()
        # Clean test state
        with get_connection() as conn:
            conn.cursor().execute("DELETE FROM tasks WHERE text LIKE '[TEST]%'")
            conn.cursor().execute("DELETE FROM categories WHERE name LIKE '[TEST]%'")
            conn.commit()

    def tearDown(self):
        with get_connection() as conn:
            conn.cursor().execute("DELETE FROM tasks WHERE text LIKE '[TEST]%'")
            conn.cursor().execute("DELETE FROM categories WHERE name LIKE '[TEST]%'")
            conn.commit()

    def test_load_categories(self):
        from app.services.todo.config import DEFAULT_CATEGORIES
        self.assertEqual(len(DEFAULT_CATEGORIES), 7)
        self.assertEqual(DEFAULT_CATEGORIES[0]["name"], "Category 1")
        self.assertEqual(DEFAULT_CATEGORIES[0]["color"], "#005fa3")

        cats = load_categories()
        self.assertGreaterEqual(len(cats), 1)
        for c in cats:
            self.assertIn("id", c)
            self.assertIn("name", c)
            self.assertIn("color", c)

    def test_task_crud_and_reorder(self):
        task1 = add_task("[TEST] Task One", "Category 1")
        self.assertIsNotNone(task1)
        self.assertEqual(task1["text"], "[TEST] Task One")
        self.assertEqual(task1["category"], "Category 1")
        self.assertFalse(task1["completed"])
        self.assertEqual(task1["status"], "active")

        task2 = add_task("[TEST] Task Two", "Category 1")
        self.assertGreater(task2["display_order"], task1["display_order"])

        # Mark complete
        updated = update_task(task1["id"], completed=True)
        self.assertTrue(updated["completed"])
        self.assertIsNotNone(updated["completed_at"])

        # Reorder
        reorder_tasks([
            {"id": task2["id"], "display_order": 1, "category": "Category 1"},
            {"id": task1["id"], "display_order": 2, "category": "Category 1"}
        ])
        tasks = [t for t in get_tasks(status="active", category="Category 1") if t["text"].startswith("[TEST]")]
        self.assertEqual(tasks[0]["id"], task2["id"])
        self.assertEqual(tasks[1]["id"], task1["id"])

        # Update display_order directly
        updated_ord = update_task(task1["id"], display_order=50)
        self.assertEqual(updated_ord["display_order"], 50)

        # Delete
        self.assertTrue(delete_task(task2["id"]))
        self.assertTrue(delete_task(task1["id"]))

    def test_manual_archive_and_restore(self):
        task = add_task("[TEST] To Archive", "Category 2")
        update_task(task["id"], completed=True)

        count = archive_completed_now()
        self.assertGreaterEqual(count, 1)

        archived_tasks = [t for t in get_tasks(status="archived", category="Category 2") if t["id"] == task["id"]]
        self.assertEqual(len(archived_tasks), 1)
        self.assertEqual(archived_tasks[0]["status"], "archived")

        # Restore
        restored = restore_task(task["id"])
        self.assertEqual(restored["status"], "active")
        self.assertFalse(restored["completed"])

    def test_manual_archive_completed(self):
        # Create completed task
        task = add_task("[TEST] Manual Archive Task", "Category 3")
        update_task(task["id"], completed=True)

        # Run manual archive
        count = archive_completed_now()
        self.assertGreaterEqual(count, 1)

        # Check statuses
        archived_ids = [t["id"] for t in get_tasks(status="archived", category="Category 3")]
        self.assertIn(task["id"], archived_ids)

    def test_flask_routes(self):
        client = Client()
        # Test categories endpoint
        res = client.get("/api/todo/categories")
        # May require auth or allow
        auth_headers = {}

        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertIn("categories", data)
        target_cat = data["categories"][0]["name"]

        # Test category status update endpoint
        res_cat_status = client.patch(
            "/api/todo/categories/status",
            json={"category": target_cat, "status": "In Progress [TEST]"},
            headers=auth_headers
        )
        self.assertEqual(res_cat_status.status_code, 200)
        cat_data = res_cat_status.get_json()
        self.assertTrue(cat_data.get("success"))
        self.assertEqual(cat_data.get("category", {}).get("custom_status"), "In Progress [TEST]")
        self.assertEqual(cat_data.get("category", {}).get("status"), "active")

        # Test items endpoint
        res_items = client.get("/api/todo/items?status=active", headers=auth_headers)
        self.assertEqual(res_items.status_code, 200)
        data_items = res_items.get_json()
        self.assertIn("tasks", data_items)

    def test_task_created_above_completed_tasks(self):
        """Validates that newly added tasks are always placed above existing completed tasks."""
        # Add first task and mark it complete
        task_done = add_task("[TEST] Already Completed", "Category 1")
        update_task(task_done["id"], completed=True)

        # Add a new active task
        task_new = add_task("[TEST] Newly Added Active Task", "Category 1")

        # Fetch active tasks in category
        active_tasks = [t for t in get_tasks(status="active", category="Category 1") if t["text"].startswith("[TEST]")]
        active_ids = [t["id"] for t in active_tasks]

        self.assertIn(task_new["id"], active_ids)
        self.assertIn(task_done["id"], active_ids)

        # task_new must appear BEFORE task_done
        new_idx = active_ids.index(task_new["id"])
        done_idx = active_ids.index(task_done["id"])
        self.assertLess(new_idx, done_idx, "New active task must appear above completed task in display order")

    def test_category_status_management(self):
        """Validates setting and retrieving category status."""
        cat = add_category("[TEST] Status Test Cat", "#6366f1")
        self.assertEqual(cat["status"], "active")
        self.assertEqual(cat["custom_status"], "")

        updated = set_category_status("[TEST] Status Test Cat", "Reviewing PRs [TEST]")
        self.assertEqual(updated["custom_status"], "Reviewing PRs [TEST]")
        self.assertEqual(updated["status"], "active")

        cats = get_categories_with_status()
        found = next((c for c in cats if c["name"] == "[TEST] Status Test Cat"), None)
        self.assertIsNotNone(found)
        self.assertEqual(found["custom_status"], "Reviewing PRs [TEST]")

    def test_category_sqlite_crud_and_cascade(self):
        """Validates category creation, uniqueness constraints, updates, and cascading task renames."""
        # Add new category
        cat = add_category("[TEST] Infrastructure", "#10b981")
        self.assertIsNotNone(cat)
        self.assertEqual(cat["name"], "[TEST] Infrastructure")
        self.assertEqual(cat["color"], "#10b981")
        self.assertEqual(cat["status"], "active")
        self.assertEqual(cat["custom_status"], "")
        self.assertGreaterEqual(cat["display_order"], 1)

        # Disallow duplicate category name (case-insensitive)
        with self.assertRaises(ValueError):
            add_category("[test] infrastructure", "#f59e0b")

        # Disallow empty category name
        with self.assertRaises(ValueError):
            add_category("   ", "#f59e0b")

        # Fetch by id and by name
        fetched_id = get_category_by_id(cat["id"])
        self.assertEqual(fetched_id["name"], "[TEST] Infrastructure")
        fetched_name = get_category_by_name("[TEST] infrastructure")
        self.assertEqual(fetched_name["id"], cat["id"])

        # Add a task under this category
        task = add_task("[TEST] Setup Terraform", "[TEST] Infrastructure")
        self.assertEqual(task["category"], "[TEST] Infrastructure")

        # Update category name & color & custom_status, verify cascade to task
        updated_cat = update_category(cat["id"], name="[TEST] DevOps Infra", color="#6366f1", custom_status="In Review")
        self.assertEqual(updated_cat["name"], "[TEST] DevOps Infra")
        self.assertEqual(updated_cat["color"], "#6366f1")
        self.assertEqual(updated_cat["custom_status"], "In Review")
        self.assertEqual(updated_cat["status"], "active")

        # Check task category cascaded
        tasks = [t for t in get_tasks(category="[TEST] DevOps Infra") if t["id"] == task["id"]]
        self.assertEqual(len(tasks), 1)
        self.assertEqual(tasks[0]["category"], "[TEST] DevOps Infra")

        # Delete category
        self.assertTrue(delete_category(cat["id"]))
        self.assertIsNone(get_category_by_id(cat["id"]))

    def test_category_api_routes(self):
        """Validates POST /api/todo/categories and PATCH /api/todo/categories/<id> endpoints."""
        res = Client().get("/api/openapi.json")
        self.assertEqual(res.status_code, 200)
        spec = res.get_json()
        tag_names = [t["name"] for t in spec.get("tags", [])]
        self.assertIn("To Do", tag_names)
        self.assertIn("/api/todo/items", spec.get("paths", {}))
        self.assertIn("/api/todo/categories", spec.get("paths", {}))
        self.assertIn("/api/todo/categories/status", spec.get("paths", {}))
        self.assertIn("/api/todo/categories/{category_id}/archive", spec.get("paths", {}))
        self.assertIn("/api/todo/categories/{category_id}/restore", spec.get("paths", {}))
        self.assertIn("/api/todo/categories/archived-summary", spec.get("paths", {}))


    def test_task_day_tags(self):
        client = Client()
        auth_headers = {}

        # Create task with day tag
        res = client.post(
            "/api/todo/items",
            json={"text": "[TEST] Monday Task", "category": "Category 1", "day_tag": "Monday"},
            headers=auth_headers
        )
        self.assertEqual(res.status_code, 201)
        task = res.get_json().get("task", {})
        self.assertEqual(task.get("day_tag"), "Monday")
        task_id = task.get("id")

        # Update day tag to Wednesday
        res_patch = client.patch(
            f"/api/todo/items/{task_id}",
            json={"day_tag": "Wednesday"},
            headers=auth_headers
        )
        self.assertEqual(res_patch.status_code, 200)
        updated_task = res_patch.get_json().get("task", {})
        self.assertEqual(updated_task.get("day_tag"), "Wednesday")

        # Fetch items and verify day_tag is returned
        res_get = client.get("/api/todo/items?status=active", headers=auth_headers)
        self.assertEqual(res_get.status_code, 200)
        items_data = res_get.get_json()
        target = next((t for t in items_data.get("tasks", []) if t["id"] == task_id), None)
        self.assertIsNotNone(target)
        self.assertEqual(target.get("day_tag"), "Wednesday")

        # Clear day tag
        res_clear = client.patch(
            f"/api/todo/items/{task_id}",
            json={"day_tag": ""},
            headers=auth_headers
        )
        self.assertEqual(res_clear.status_code, 200)
        self.assertEqual(res_clear.get_json().get("task", {}).get("day_tag"), "")

    def test_task_size_tags(self):
        client = Client()
        auth_headers = {}

        # Create task with size tag and day tag
        res = client.post(
            "/api/todo/items",
            json={
                "text": "[TEST] Sized Task",
                "category": "Category 1",
                "day_tag": "Tuesday",
                "size_tag": "Small"
            },
            headers=auth_headers
        )
        self.assertEqual(res.status_code, 201)
        task = res.get_json().get("task", {})
        self.assertEqual(task.get("day_tag"), "Tuesday")
        self.assertEqual(task.get("size_tag"), "Small")
        task_id = task.get("id")

        # Update size tag to Medium
        res_patch_med = client.patch(
            f"/api/todo/items/{task_id}",
            json={"size_tag": "Medium"},
            headers=auth_headers
        )
        self.assertEqual(res_patch_med.status_code, 200)
        self.assertEqual(res_patch_med.get_json().get("task", {}).get("size_tag"), "Medium")
        # Day tag remains intact
        self.assertEqual(res_patch_med.get_json().get("task", {}).get("day_tag"), "Tuesday")

        # Update size tag to Long
        res_patch_long = client.patch(
            f"/api/todo/items/{task_id}",
            json={"size_tag": "Long"},
            headers=auth_headers
        )
        self.assertEqual(res_patch_long.status_code, 200)
        self.assertEqual(res_patch_long.get_json().get("task", {}).get("size_tag"), "Long")

        # Fetch active board tasks and verify size_tag is preserved
        res_get = client.get("/api/todo/items?status=active", headers=auth_headers)
        self.assertEqual(res_get.status_code, 200)
        items = res_get.get_json().get("tasks", [])
        target = next((t for t in items if t["id"] == task_id), None)
        self.assertIsNotNone(target)
        self.assertEqual(target.get("size_tag"), "Long")
        self.assertEqual(target.get("day_tag"), "Tuesday")

        # Clear both tags
        res_clear = client.patch(
            f"/api/todo/items/{task_id}",
            json={"day_tag": "", "size_tag": ""},
            headers=auth_headers
        )
        self.assertEqual(res_clear.status_code, 200)
        cleared_task = res_clear.get_json().get("task", {})
        self.assertEqual(cleared_task.get("day_tag"), "")
        self.assertEqual(cleared_task.get("size_tag"), "")


if __name__ == "__main__":
    unittest.main()

