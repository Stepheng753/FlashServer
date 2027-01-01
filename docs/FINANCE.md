# Finance

Code: `backend/app/routers/finance.py`, `backend/app/services/finance/` (`db.py`, `simplefin.py`), `frontend/src/pages/finance/`. Charts use Chart.js, bundled with the app. The page syncs when it opens.

## 1. Database (`backend/data/finance.db`)

WAL mode, created and migrated by `init_db()` on import. `init_db()` is safe to run repeatedly: new columns are added with `ALTER TABLE` when missing, and a deduplication pass runs at the end.

| Table | Purpose |
| :--- | :--- |
| `accounts` | One row per account: institution, name, mask, `account_type`, `balance`, credit limit, vested balance, `is_asset`, `is_manual`, `simplefin_id`, plus `balance_change`, `prev_balance`, `balance_change_at`. |
| `snapshots` | Point-in-time totals (net worth, assets, liabilities, liquid cash, investments, mortgage debt, credit debt, `net_worth_change`). |
| `account_snapshots` | Per-account balance for each snapshot (cascades from `snapshots`). |
| `settings` | Key/value store: claim preview, last sync time, `account_order_<category>` JSON lists. |
| `budget_items` | Income and expense line items (see section 4). |

### Account types and how they are counted

| `account_type` | Counted as |
| :--- | :--- |
| `checking`, `savings` | Liquid cash (asset) |
| `investment`, `retirement` | Investments (asset, with optional `vested_balance`) |
| `property`, `real_estate` | Property value (asset) |
| `mortgage`, `loan` | Mortgage debt (liability, absolute value) |
| `credit` | Credit debt (liability, stored negative; also drives credit utilization) |

`net_worth = liquid_cash + investments + property - (mortgage_debt - credit_debt)`.
`home_equity = property_value - mortgage_debt` and `credit_utilization = debt owed on cards / total_credit_limit * 100`.

A card above zero is a credit: it lowers liabilities. Some feeds send a credit as negative; **This is a credit** in the card's **Edit Details** flips it (`POST /api/finance/account/<id>/credit`), and sync keeps flipping that exact feed value until it changes.

**Transactions** are stored in the `transactions` table and shown by **History** on each account. Every sync fetches the last 44 days (pending ones are replaced). The first sync for an account also walks back in 44-day windows until two are empty (at most 16), and a failed walk is retried another day.

---

## 2. Snapshots and history

`record_snapshot()` totals every account and writes one `snapshots` row and one `account_snapshots` row per account. It returns `None` when there are no accounts. If no `net_worth_change` is passed, the previous snapshot's value is carried forward.

Snapshots are recorded by sync, by adding / editing / deleting an account, and by the "Pre-SimpleFIN baseline" sync.

`get_historical_snapshots(timeframe, account_id=None, groups=None)` accepts `1m` (31 days), `3m` (92), `6m` (183), `1y` (366), or anything else for all history. When the rows span several days it keeps only the latest snapshot of each day and labels points `Mon DD, YYYY`. When they all fall on one day it keeps every point and labels them with the time.

With `account_id` it reads that account's rows from `account_snapshots` and returns the balance in the `net_worth` series. With `groups` (keys of `HISTORY_GROUPS`: `cash`, `credit`, `investment`, `property_mortgage`) it sums each snapshot's account balances by account type and returns them in a `series` object keyed by group. The combined view is unchanged.

---

## 3. Manual accounts

`POST /api/finance/account/add` creates accounts the bridge cannot see (property, private notes, crypto). The `account_type` you send is normalized:

| Input | Stored as | `is_asset` |
| :--- | :--- | :--- |
| `cash`, `savings` | `savings` | 1 |
| `checking` | `checking` | 1 |
| `credit`, `credit_card` | `credit` | 0 |
| `investment(s)`, `retirement` | `investment` | 1 |
| `property_mortgage`, `property`, `real_estate`, `mortgage`, `loan` | `mortgage` if balance < 0, else `property` | 0 / 1 |

IDs look like `manual_<slug>_<unix time>`. Editing an account re-applies the same rules, so flipping a property balance negative turns it into a mortgage.

---

## 4. Budget

`budget_items` rows have a `category` (`income` or `expense`), an `amount` normalized to monthly, an optional `raw_amount` and `frequency`, a `tax_status` (`pre-tax` / `post-tax`), and an optional `details_json` blob (for example a paystub breakdown, returned as `details`).

`get_budget_summary()` only counts active items:

* `total_monthly_income_posttax` / `total_monthly_income_pretax` / `total_income_combined`
* `total_monthly_expenses`
* `net_monthly_cash_flow = post-tax income - expenses`

---

## 5. Secrets

The SimpleFIN Access URL contains credentials, so it lives only in `config/credentials/simplefin.json`. An older copy in the `settings` table is moved there at startup. `GET /api/finance/settings` only returns a masked URL (`https://***:***@host/path`).

---

## SimpleFIN connection and sync

### 1. Connecting

1. Create a SimpleFIN Bridge app token (the "claim token") at the bridge.
2. Paste it into the dashboard's SimpleFIN Settings window, which calls `POST /api/finance/claim` with `{"claim_token": "..."}`.
3. `decode_claim_token()` accepts a claim URL, a base64-encoded claim URL, or a bare token (turned into `https://beta-bridge.simplefin.org/simplefin/claim/<token>`).
4. `claim_access_url()` POSTs to that URL. A `200` response body is the permanent **access URL**, which is stored (see [Secrets](#5-secrets)). The route then runs a first sync.

If you already have an access URL, send `{"access_url": "..."}` instead and it is saved directly. `POST /api/finance/disconnect` clears it.

---

### 2. Sync flow (`sync_simplefin_accounts`)

`POST /api/finance/sync` runs these steps:

1. Run `deduplicate_database_accounts()` so the starting state is clean.
2. **No access URL configured**: record a baseline snapshot, store the sync time, and return `success: true, is_simulated: true`.
3. Otherwise `GET <access_url>/accounts` with HTTP Basic auth taken from the URL (25 second timeout). A non-200 response returns `success: false` with the status. Network errors return `Connection error syncing SimpleFIN`.
4. For each incoming account, find the local row with `match_existing_account()`:
   * **Primary**: `simplefin_id` or `id` equals the bridge ID (or `sf_<id>`).
   * **Fallback**: for rows with no `simplefin_id` yet, `calculate_match_score()` compares institution, name, mask digits and balance. A score of 450 or more links the row. A row can only be matched once per sync.
5. Unmatched accounts become new rows with ID `sf_<bridge id>`. Their type comes from `infer_account_type()` (keyword heuristics on the institution and name, with a balance below -1000 treated as a loan).
6. Matched accounts keep user edits (name, institution, type, APY, rewards, limit, holdings). Only the balance and sync time are refreshed.
7. A positive balance on a `mortgage` account is flipped to negative.
8. **Balance change tracking**:
   * If at least one balance changed, changed accounts store `balance_change = new - old` and every other account is set to `0.0`.
   * If nothing changed, existing `balance_change` values are left alone, so the dashboard does not show `+$0.00` everywhere after a no-op sync.
9. **Net worth change** (the number next to Net Worth on the dashboard): when at least one balance changed, it is the net worth after this sync minus the net worth just before it. A sync where nothing changed keeps the previous value, so the figure always reflects the last two syncs where something moved. It is stored on the snapshot, and edits to manual accounts carry it forward unchanged.
10. Record a snapshot and store `simplefin_last_sync`.

The per-account `last_synced` value is the bridge's `balance-date` when present.

---

### 3. Response shape

```json
{
  "success": true,
  "is_simulated": false,
  "total_checked": 12,
  "refreshed_count": 0,
  "snapshot_id": 41,
  "message": "All 12 accounts verified. ...",
  "synced_at": "2026-10-12T09:00:00-07:00",
  "accounts": [ { "account_id": "sf_ACT-1", "balance": 1200.5, "has_balance_change": true, "bal_diff": 75.25 } ]
}
```

Failures return `{"success": false, "error": "..."}` with HTTP 400 (or 500 for unexpected exceptions).
