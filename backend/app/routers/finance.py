"""Financial dashboard and SimpleFIN endpoints."""
import json
import re
import time

from fastapi import APIRouter, Depends, Request

from ..deps import json_body
from ..responses import reply
from ..services.finance.db import (
    get_accounts,
    get_account_by_id,
    update_account_metadata,
    upsert_account,
    delete_account,
    get_historical_snapshots,
    HISTORY_GROUPS,
    get_summary,
    record_snapshot,
    get_setting,
    set_setting,
    get_budget_items,
    get_budget_item_by_id,
    upsert_budget_item,
    delete_budget_item,
    toggle_budget_item_active,
    reorder_budget_items,
    get_budget_summary,
    deduplicate_database_accounts,
    set_card_credit,
    get_transactions
)
from ..services.finance.config import (
    SIMPLEFIN_CLAIM_KEY,
    SIMPLEFIN_LAST_SYNC_KEY,
    save_access_url_credential
)
from ..services.finance.simplefin import (
    claim_access_url,
    sync_simplefin_accounts,
    get_stored_access_url
)

router = APIRouter(prefix="/api/finance", tags=["Finance"])


@router.get("/summary")
def api_summary():
    """Returns high-level KPI metrics and categorized accounts."""
    try:
        summary = get_summary()
        return reply({"status": "success", "data": summary})
    except Exception as e:
        return reply({"status": "error", "message": str(e)}, 500)


@router.get("/accounts")
def api_accounts():
    """Returns all individual accounts."""
    try:
        accounts = get_accounts()
        return reply({"status": "success", "accounts": accounts})
    except Exception as e:
        return reply({"status": "error", "message": str(e)}, 500)


@router.get("/history")
def api_history(request: Request):
    """Returns time-series snapshot data for the growth chart."""
    timeframe = request.query_params.get("timeframe", "all")
    account_id = request.query_params.get("account_id") or None
    try:
        groups = [g for g in request.query_params.get("groups", "").split(",") if g in HISTORY_GROUPS]
        history_data = get_historical_snapshots(timeframe=timeframe, account_id=account_id, groups=groups or None)
        return reply({"status": "success", "data": history_data})
    except Exception as e:
        return reply({"status": "error", "message": str(e)}, 500)


@router.post("/sync")
def api_sync():
    """Triggers account synchronization from SimpleFIN Bridge (or updates timestamp)."""
    try:
        result = sync_simplefin_accounts()
        status_code = 200 if result.get("success") else 400
        return reply(result, status_code)
    except Exception as e:
        return reply({"success": False, "error": str(e)}, 500)


@router.post("/claim")
def api_claim(payload: dict = Depends(json_body)):
    """Claims a SimpleFIN access URL using a one-time claim token, or saves an existing Access URL."""
    claim_token = payload.get("claim_token", "").strip()
    access_url = payload.get("access_url", "").strip()

    if access_url:
        save_access_url_credential(access_url)
        return reply({
            "success": True,
            "message": "Saved SimpleFIN Access URL successfully!"
        })

    if not claim_token:
        return reply({"success": False, "error": "Please provide a claim token or access URL."}, 400)

    result = claim_access_url(claim_token)
    if result.get("success"):
        # Auto-trigger first sync
        sync_simplefin_accounts()
    return reply(result, 200 if result.get("success") else 400)


@router.get("/settings")
def api_settings():
    """Returns SimpleFIN connection status and configuration."""
    access_url = get_stored_access_url()
    claim_token = get_setting(SIMPLEFIN_CLAIM_KEY, "")
    last_sync = get_setting(SIMPLEFIN_LAST_SYNC_KEY, "")
    has_token = bool(access_url)

    # Mask access url for security
    masked_url = ""
    if access_url:
        if "@" in access_url:
            parts = access_url.split("@")
            masked_url = f"https://***:***@{parts[-1]}"
        else:
            masked_url = access_url[:12] + "..."

    return reply({
        "connected": has_token,
        "masked_url": masked_url,
        "has_access_url": has_token,
        "claim_token_preview": claim_token,
        "last_sync": last_sync
    })


@router.post("/disconnect")
def api_disconnect():
    """Disconnects SimpleFIN Bridge credentials."""
    save_access_url_credential("")
    set_setting(SIMPLEFIN_CLAIM_KEY, "")
    return reply({"success": True, "message": "SimpleFIN credentials removed."})


@router.get("/settings/order")
@router.post("/settings/order")
def api_account_order(request: Request, payload: dict = Depends(json_body)):
    """Gets or sets custom user account display order per category."""
    if request.method == "POST":
        category = payload.get("category")
        order = payload.get("order", [])
        if category and isinstance(order, list):
            set_setting(f"account_order_{category}", json.dumps(order))
            return reply({"success": True, "category": category, "order": order})
        return reply({"success": False, "error": "Invalid order payload"}, 400)
    else:
        categories = ["cash", "credit", "investment", "property_mortgage"]
        result = {}
        for cat in categories:
            raw = get_setting(f"account_order_{cat}", "[]")
            try:
                result[cat] = json.loads(raw)
            except Exception:
                result[cat] = []
        return reply({"success": True, "orders": result})


@router.post("/accounts/add")
@router.post("/account/add")
def api_add_account(payload: dict = Depends(json_body)):
    """Creates a new manual account (e.g. Real Estate, Private Loan Note, Crypto, etc.)."""
    name = (payload.get("name") or "").strip()
    if not name:
        return reply({"success": False, "error": "Account Name is required."}, 400)

    institution = (payload.get("institution") or "Manual Asset").strip()
    raw_type = (payload.get("account_type") or "investment").strip().lower()
    
    try:
        balance = float(payload.get("balance", 0.0))
    except (ValueError, TypeError):
        balance = 0.0

    # Normalize category
    if raw_type in ("cash", "checking", "savings"):
        account_type = "savings" if raw_type == "cash" else raw_type
        is_asset = 1
    elif raw_type in ("credit", "credit_card"):
        account_type = "credit"
        is_asset = 0
    elif raw_type in ("investment", "investments", "retirement"):
        account_type = "investment"
        is_asset = 1
    elif raw_type in ("property_mortgage", "property", "real_estate", "mortgage", "loan"):
        if balance < 0:
            account_type = "mortgage"
            is_asset = 0
        else:
            account_type = "property"
            is_asset = 1
    else:
        account_type = raw_type
        is_asset = 0 if account_type in ("mortgage", "credit", "loan") else 1

    clean_slug = re.sub(r'[^a-zA-Z0-9_]', '_', name.lower())[:20]
    unique_id = f"manual_{clean_slug}_{int(time.time())}"

    account_data = {
        "id": unique_id,
        "institution": institution,
        "name": name,
        "account_number_mask": payload.get("account_number_mask") or "Manual",
        "account_type": account_type,
        "balance": balance,
        "currency": payload.get("currency") or "USD",
        "apy_interest": payload.get("apy_interest") or "",
        "rewards_status": payload.get("rewards_status") or "",
        "credit_limit": float(payload.get("credit_limit", 0.0) or 0.0),
        "vested_balance": float(payload.get("vested_balance", balance) or balance),
        "holdings_summary": payload.get("holdings_summary") or "",
        "is_asset": is_asset,
        "is_manual": 1
    }

    upsert_account(account_data)
    record_snapshot(note=f"Added manual account: {name}")

    return reply({"success": True, "message": "Manual account created successfully.", "account": account_data})


@router.post("/account/{account_id}")
def api_update_account(account_id: str, payload: dict = Depends(json_body)):
    """Updates account details (name, institution, type, metadata, balance)."""
    acc = get_account_by_id(account_id)
    if not acc:
        return reply({"success": False, "error": "Account not found."}, 404)

    name = payload.get("name")
    institution = payload.get("institution")
    raw_type = payload.get("account_type")
    account_number_mask = payload.get("account_number_mask")
    balance = payload.get("balance")
    apy_interest = payload.get("apy_interest")
    rewards_status = payload.get("rewards_status")
    holdings_summary = payload.get("holdings_summary")
    credit_limit = payload.get("credit_limit")
    vested_balance = payload.get("vested_balance")

    simplefin_id = payload.get("simplefin_id")

    account_type = raw_type
    is_asset = None
    if raw_type:
        raw_type = raw_type.strip().lower()
        if raw_type in ("cash", "checking", "savings"):
            account_type = "savings" if raw_type == "cash" else raw_type
            is_asset = 1
        elif raw_type in ("credit", "credit_card"):
            account_type = "credit"
            is_asset = 0
        elif raw_type in ("investment", "investments", "retirement"):
            account_type = "investment"
            is_asset = 1
        elif raw_type in ("property_mortgage", "property", "real_estate", "mortgage", "loan"):
            try:
                bal_val = float(balance) if balance is not None else float(acc["balance"])
            except (ValueError, TypeError):
                bal_val = 0.0
            if bal_val < 0:
                account_type = "mortgage"
                is_asset = 0
            else:
                account_type = "property"
                is_asset = 1

    update_account_metadata(
        account_id,
        name=name,
        institution=institution,
        account_type=account_type,
        account_number_mask=account_number_mask,
        balance=balance,
        apy_interest=apy_interest,
        rewards_status=rewards_status,
        holdings_summary=holdings_summary,
        credit_limit=credit_limit,
        is_asset=is_asset,
        vested_balance=vested_balance,
        simplefin_id=simplefin_id
    )

    # Re-calculate snapshot
    record_snapshot(note=f"Updated account: {account_id}")

    return reply({"success": True, "message": "Account updated successfully."})


@router.post("/account/{account_id}/credit")
def api_set_card_credit(account_id: str, payload: dict = Depends(json_body)):
    """Marks a card's negative balance as really being a credit, or undoes that."""
    if not get_account_by_id(account_id):
        return reply({"success": False, "error": "Account not found."}, 404)
    if not set_card_credit(account_id, bool(payload.get("is_credit"))):
        return reply({"success": False, "error": "There is no card balance to change."}, 400)
    record_snapshot(note=f"Changed credit balance sign: {account_id}")
    return reply({"success": True})


@router.get("/account/{account_id}/transactions")
def api_account_transactions(account_id: str):
    """Stored bank transactions for one account, newest first."""
    if not get_account_by_id(account_id):
        return reply({"success": False, "error": "Account not found."}, 404)
    return reply({"success": True, "transactions": get_transactions(account_id)})


@router.post("/deduplicate")
def api_deduplicate():
    """Merges any duplicate accounts in the database and links SimpleFIN IDs."""
    try:
        res = deduplicate_database_accounts()
        return reply({"success": True, "data": res, "message": f"Deduplication complete. Merged {res.get('merged_count', 0)} accounts."})
    except Exception as e:
        return reply({"success": False, "error": str(e)}, 500)


@router.delete("/account/{account_id}")
@router.post("/account/{account_id}/delete")
def api_delete_account(account_id: str):
    """Deletes an account from the database."""
    acc = get_account_by_id(account_id)
    if not acc:
        return reply({"success": False, "error": "Account not found."}, 404)

    delete_account(account_id)
    record_snapshot(note=f"Deleted account: {acc.get('name', account_id)}")

    return reply({"success": True, "message": "Account deleted successfully."})


@router.get("/budget")
def api_get_budget():
    """Returns budget summary, list of incomes, and list of expenses."""
    try:
        data = get_budget_summary()
        return reply({"status": "success", "data": data})
    except Exception as e:
        return reply({"status": "error", "message": str(e)}, 500)


@router.get("/budget/item/{item_id:int}")
def api_get_budget_item(item_id: int):
    """Retrieves an individual budget item with detailed JSON payload (e.g. paystub breakdown)."""
    try:
        item = get_budget_item_by_id(item_id)
        if not item:
            return reply({"status": "error", "message": "Budget item not found."}, 404)
        return reply({"status": "success", "item": item})
    except Exception as e:
        return reply({"status": "error", "message": str(e)}, 500)


@router.post("/budget/item")
def api_save_budget_item(payload: dict = Depends(json_body)):
    """Creates or updates a budget item."""
    name = payload.get("name", "").strip()
    if not name:
        return reply({"success": False, "error": "Name is required."}, 400)

    try:
        item_id = upsert_budget_item(payload)
        return reply({
            "success": True,
            "message": "Budget item saved successfully.",
            "item_id": item_id
        })
    except Exception as e:
        return reply({"success": False, "error": str(e)}, 500)


@router.post("/budget/reorder")
def api_reorder_budget_items(payload: dict = Depends(json_body)):
    """Saves a manual ordering. Body: {"ids": [3, 1, 2]} (ids in desired display order)."""
    ids = payload.get("ids")
    if not isinstance(ids, list) or not all(isinstance(i, int) for i in ids):
        return reply({"success": False, "error": "ids must be a list of integers."}, 400)
    try:
        reorder_budget_items(ids)
        return reply({"success": True, "message": "Order saved."})
    except Exception as e:
        return reply({"success": False, "error": str(e)}, 500)


@router.delete("/budget/item/{item_id:int}")
def api_delete_budget_item(item_id: int):
    """Deletes a budget item."""
    try:
        deleted = delete_budget_item(item_id)
        if not deleted:
            return reply({"success": False, "error": "Item not found."}, 404)
        return reply({"success": True, "message": "Budget item removed."})
    except Exception as e:
        return reply({"success": False, "error": str(e)}, 500)


@router.post("/budget/toggle/{item_id:int}")
def api_toggle_budget_item(item_id: int):
    """Toggles active/inactive state of a budget item."""
    try:
        toggled = toggle_budget_item_active(item_id)
        if not toggled:
            return reply({"success": False, "error": "Item not found."}, 404)
        return reply({"success": True, "message": "Budget item status updated."})
    except Exception as e:
        return reply({"success": False, "error": str(e)}, 500)

