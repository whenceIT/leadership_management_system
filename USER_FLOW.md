# Remuneration Calculation → Approval User Flow

## Overview
End-to-end journey for an administrator: from bulk calculation of all managers' monthly remuneration through to finalised, payroll-ready statements persisted in the database with full audit trail.

---

## 1. Open the Calculator
**Route:** `/remuneration/calculator`

- Page loads the manager registry (staff records + administrator assignments).
- Sidebar shows **Managers in scope** filtered by role/search.
- Header shows **Pay period** selector (defaults to current month) and primary actions.

---

## 2. Calculate All Statements
**Action:** Click **Calculate all statements** (sidebar or empty-state card)

- For each manager in the filtered list:
  1. Fetches measured monthly revenue from the performance API (`revenue-achievement/{officeId}`).
  2. Calls `POST /api/remuneration/calculate` with the manager, period, and performance.
  3. Engine qualifies the tier against approved bands (thresholds, scope, manual overrides).
  4. Produces `RemunerationComputation`: tier, gross, deductions, net, housing, bonus, cost, flags.
- Results stream into the **Calculation results** table row-by-row with live status:
  - **Measured revenue**, **Tier badge**, **Gross/Net/Cost**, **Status** (Calculating → Pending/Error), **Judgement** (demotion warning if unqualified).
- Summary cards show totals: managers calculated, qualified count, total gross, total company cost.
- **Export results** button appears once *all* rows finish (downloads CSV with measured revenue, tier, amounts, status, judgement).

---

## 3. Submit for Approval
**Action:** Click **Submit all for approval** (sidebar or bottom of results)

- Iterates unsaved rows; for each:
  - `POST /api/remuneration/statements` with `status: "pending_approval"`.
  - Server **re-runs the calculation** (so stored figures always match the approved engine) and saves the `RemunerationStatement` with a stable ID.
  - Creates audit entry: `statement.created` (or `statement.recalculated` if updating).
- Row status changes to **Submitted**; notice shows count submitted.
- Statements now exist in the database, visible on the Approvals page.

---

## 4. Open Approvals Workflow
**Route:** `/remuneration/approvals`

- Loads the approval queue: `GET /api/remuneration/statements?status=pending_approval` (or filtered by period/status).
- Sidebar **Queue** lists statements with tier badge, net pay, status.
- Selecting a row opens the **Statement** detail panel (full breakdown, service assessment, audit trail).
- Header shows period selector, status filter, and bulk actions.

---

## 5. Review & Approve (Single or Bulk)

### Single statement
- Open row → verify computation, flags, service assessment.
- **Approve** → `PATCH /api/remuneration/statements/{id}` `{ status: "approved" }`
  - Server validates: no `error` flags, allowed transition.
  - Writes audit: `statement.approved` with actor + timestamp.
  - Syncs to remuneration service: approves assignment + creates monthly assessment.
  - Status badge updates to **Approved**; row moves out of pending queue.

### Bulk approve qualified
- Header **Approve all qualified (n)** — confirms count, warns about non-qualified/errored statements.
- Sequential `PATCH …/approved` for each eligible statement (qualified, pending, no blocking errors).
- Progress bar shows `Approving x/y…`.
- On completion: notice with count approved; failures listed individually.
- Approved statements are **saved to the database** and appear in **Approved statements — saved history** section below the queue.

---

## 6. Saved Approval History (persists across reloads)
**Section:** *Approved statements — saved history*

- Loaded independently via `GET /api/remuneration/statements?status=approved,finalised`.
- Shows every approved/finalised statement with: manager, role, tier, period, net pay, company cost, approved by, approved at.
- Click any row to reopen the full statement detail.
- **Export approved** downloads CSV with approval metadata (approved by, approved at).

---

## 7. Finalise for Payroll (optional)
- On an **Approved** statement: **Finalise for payroll** → `PATCH …/finalised`.
- Same validation + service sync; status becomes **Finalised** (terminal — cannot be changed).
- Finalised statements also appear in the saved history.

---

## 8. Rejection / Return (if needed)
- **Reject** (from pending) → requires reason → `PATCH …/rejected` → audit + reason stored.
- **Return for review** (from rejected) → back to `pending_approval`.
- Rejected statements stay in history for traceability.

---

## Data Persistence Guarantees
| Event | What is saved |
|-------|---------------|
| Calculate | In-memory only (table rows) |
| Submit | `RemunerationStatement` + audit (`created`/`recalculated`) in MySQL |
| Approve | Statement status `approved`, `approvedBy`, `approvedAt` + audit (`approved`) + service sync |
| Recalculate (calculator re-submit) | Figures updated, **status preserved** if already `approved`/`finalised`, audit notes "Status preserved as approved after recalculation" |
| Reload page | Queue + history read from database — nothing lost |

---

## Export Points
| Page | Export | Contents |
|------|--------|----------|
| Calculator | **Export results** | Measured revenue, tier, gross/net/cost, status, judgement |
| Approvals (queue) | **Export qualified** / **Export not qualified** | Split by tier qualification |
| Approvals (history) | **Export approved** | All approved/finalised with approver & timestamp |
| Reports | `GET /api/remuneration/summary?format=csv` | Payroll-ready consolidated export |

---

## Key Rules Enforced
- A statement with an `error` flag (e.g. unqualified tier, missing performance) **cannot be approved** — 409 Conflict with offending flags.
- Recalculation never un-approves: `approved`/`finalised` status and approver record are preserved.
- Every status change writes an immutable audit entry (actor, action, detail, timestamp).
- Remuneration service sync is best-effort: statement approved locally even if service is down; failure logged in audit.