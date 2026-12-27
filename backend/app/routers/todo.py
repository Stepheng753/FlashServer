"""To-Do board endpoints."""
from fastapi import APIRouter, Depends, Request

from ..deps import any_body
from ..responses import reply
from ..services.todo.db import (
    init_db,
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
    get_categories_with_status,
    set_category_status,
    get_tasks,
    get_task_by_id,
    add_task,
    update_task,
    reorder_tasks,
    reorder_categories,
    archive_completed_now,
    archive_all,
    restore_task,
    delete_task,
    delete_all
)

router = APIRouter(prefix="/api/todo", tags=["To-Do"])


@router.get("/categories")
def api_get_categories(request: Request):
    """Returns the list of categories with color codes and current status from SQLite."""
    status = request.query_params.get("status", "active")
    categories = get_categories(status=status)
    return reply({"categories": categories})


@router.post("/categories")
def api_add_category(data: dict = Depends(any_body)):
    """Creates a new category with a name and color."""
    name = data.get("name", "").strip()
    color = data.get("color", "#5b95cb").strip()

    if not name:
        return reply({"error": "Category name is required."}, 400)

    try:
        category = add_category(name=name, color=color)
        return reply({"success": True, "category": category}, 201)
    except CategoryArchivedConflict as cac:
        return reply({
            "error": str(cac),
            "conflict": "archived",
            "category": cac.category
        }, 409)
    except ValueError as ve:
        return reply({"error": str(ve)}, 400)
    except Exception as e:
        return reply({"error": str(e)}, 500)


@router.get("/categories/archived-summary")
def api_archived_categories_summary():
    """Returns all archived categories with their archived tasks."""
    try:
        archived = get_archived_categories_with_tasks()
        return reply({"archived_categories": archived})
    except Exception as e:
        return reply({"error": str(e)}, 500)


@router.post("/categories/reorder")
def api_reorder_categories(data: dict = Depends(any_body)):
    """Saves the order of categories. Body: {"names": ["Work", "Home", ...]}."""
    names = data.get("names")
    if not isinstance(names, list) or not all(isinstance(n, str) for n in names):
        return reply({"error": "names list expected."}, 400)
    reorder_categories(names)
    return reply({"success": True})


@router.patch("/categories/status")
@router.put("/categories/status")
@router.post("/categories/status")
def api_update_category_status(data: dict = Depends(any_body)):
    """Updates the status text for a specific category."""
    category = data.get("category", "").strip()
    status = data.get("status", "").strip()
    if not category:
        return reply({"error": "Category name is required."}, 400)

    try:
        updated_cat = set_category_status(category=category, status=status)
        return reply({"success": True, "category": updated_cat})
    except Exception as e:
        return reply({"error": str(e)}, 500)


@router.patch("/categories/{category_id:int}")
@router.put("/categories/{category_id:int}")
def api_update_category(category_id: int, data: dict = Depends(any_body)):
    """Updates category properties: name, color, status, custom_status, or display_order."""
    name = data.get("name")
    color = data.get("color")
    raw_status = data.get("status")
    custom_status = data.get("custom_status")
    status = None
    if raw_status is not None:
        if raw_status.strip().lower() in ("active", "archived"):
            status = raw_status.strip().lower()
        else:
            if custom_status is None:
                custom_status = raw_status.strip()
    display_order = data.get("display_order")

    try:
        category = update_category(
            category_id,
            name=name,
            color=color,
            status=status,
            custom_status=custom_status,
            display_order=display_order
        )
        if not category:
            return reply({"error": "Category not found."}, 404)
        return reply({"success": True, "category": category})
    except ValueError as ve:
        return reply({"error": str(ve)}, 400)
    except Exception as e:
        return reply({"error": str(e)}, 500)


@router.post("/categories/{category_id:int}/archive")
def api_archive_category(category_id: int):
    """Archives a category and cascades to automatically archive its active tasks."""
    try:
        res = archive_category(category_id)
        if not res:
            return reply({"error": "Category not found."}, 404)
        return reply({
            "success": True,
            "category": res["category"],
            "tasks_archived": res["tasks_archived"]
        })
    except Exception as e:
        return reply({"error": str(e)}, 500)


@router.post("/categories/{category_id:int}/restore")
def api_restore_category(category_id: int, data: dict = Depends(any_body)):
    """Restores an archived category to active status without altering historical tasks."""
    color = data.get("color")
    try:
        category = restore_category(category_id, color=color)
        if not category:
            return reply({"error": "Category not found."}, 404)
        return reply({"success": True, "category": category})
    except Exception as e:
        return reply({"error": str(e)}, 500)


@router.patch("/categories/{category_name:path}/status")
@router.put("/categories/{category_name:path}/status")
@router.post("/categories/{category_name:path}/status")
def api_update_category_status_path(category_name: str, data: dict = Depends(any_body)):
    """Updates the status text for a specific category via URL path."""
    status = data.get("status", "").strip()
    category_name = (category_name or "").strip()
    if not category_name:
        return reply({"error": "Category name is required."}, 400)

    try:
        updated_cat = set_category_status(category=category_name, status=status)
        return reply({"success": True, "category": updated_cat})
    except Exception as e:
        return reply({"error": str(e)}, 500)


@router.get("/items")
def api_get_items(request: Request):
    """
    Returns tasks filtered by status ('active' or 'archived') and optional category.
    Only active categories and their tasks are returned for the main boards.
    """
    status = request.query_params.get("status", "active").lower()
    if status not in ["active", "archived"]:
        status = "active"
    category = request.query_params.get("category")

    active_categories = get_categories(status="active")
    tasks = get_tasks(status=status, category=category)

    if status == "archived":
        # Archive View must only show active categories and their archived tasks
        active_names = {c["name"] for c in active_categories}
        tasks = [t for t in tasks if t["category"] in active_names]

    return reply({
        "status": status,
        "categories": active_categories,
        "tasks": tasks
    })


@router.post("/items")
def api_add_item(data: dict = Depends(any_body)):
    """Creates a new task in a category."""
    text = data.get("text", "").strip()
    category = data.get("category", "Category 1").strip()
    day_tag = data.get("day_tag", "").strip()
    size_tag = data.get("size_tag", "").strip()

    if not text:
        return reply({"error": "Task text is required."}, 400)

    try:
        task = add_task(text=text, category=category, day_tag=day_tag, size_tag=size_tag)
        return reply({"success": True, "task": task}, 201)
    except Exception as e:
        return reply({"error": str(e)}, 500)


@router.patch("/items/{item_id:int}")
@router.put("/items/{item_id:int}")
def api_update_item(item_id: int, data: dict = Depends(any_body)):
    """Updates task properties: text, category, completion state, day tag, or size tag."""
    text = data.get("text")
    category = data.get("category")
    completed = data.get("completed")
    display_order = data.get("display_order")
    day_tag = data.get("day_tag")
    size_tag = data.get("size_tag")

    try:
        updated = update_task(
            item_id,
            text=text,
            category=category,
            completed=completed,
            display_order=display_order,
            day_tag=day_tag,
            size_tag=size_tag
        )
        if not updated:
            return reply({"error": "Task not found."}, 404)
        return reply({"success": True, "task": updated})
    except ValueError as ve:
        return reply({"error": str(ve)}, 400)
    except Exception as e:
        return reply({"error": str(e)}, 500)


@router.delete("/items/{item_id:int}")
def api_delete_item(item_id: int):
    """Permanently deletes a task."""
    deleted = delete_task(item_id)
    if not deleted:
        return reply({"error": "Task not found."}, 404)
    return reply({"success": True, "id": item_id})


@router.post("/items/{item_id:int}/restore")
def api_restore_item(item_id: int):
    """Restores an archived task back to the active list."""
    task = restore_task(item_id)
    if not task:
        return reply({"error": "Task not found."}, 404)
    return reply({"success": True, "task": task})


@router.post("/reorder")
def api_reorder(data: dict = Depends(any_body)):
    """Updates display order and category assignment for a list of items."""
    items = data.get("items", [])
    if not isinstance(items, list):
        return reply({"error": "Items list expected."}, 400)

    reorder_tasks(items)
    return reply({"success": True})


@router.post("/archive-completed")
def api_archive_completed():
    """Immediately archives all crossed-out (completed) active tasks."""
    count = archive_completed_now()
    return reply({"success": True, "archived_count": count})


@router.post("/archive-all")
def api_archive_all(data: dict = Depends(any_body)):
    """Archives all active tasks (or for a specified category)."""
    category = data.get("category")
    count = archive_all(category=category)
    return reply({"success": True, "archived_count": count})


@router.post("/delete-all")
def api_delete_all(data: dict = Depends(any_body)):
    """Permanently deletes all tasks in the current status / category."""
    status = data.get("status", "active").lower()
    category = data.get("category")
    if status not in ["active", "archived"]:
        status = "active"

    count = delete_all(status=status, category=category)
    return reply({"success": True, "deleted_count": count})

