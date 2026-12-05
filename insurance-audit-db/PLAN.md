# Insurance Statutory Audit Database — Build Plan

## Purpose
Prospecting, benchmarking and research on U.S. insurance statutory filers.

## Scope
- Universe: U.S. NAIC statutory filers with **direct premium > $100M** (tested at the legal-entity level).
  - P&C: direct premiums written. Life/Health: total direct premiums and considerations.
- Period: latest annual statement year (refreshed yearly, ~July after June 1 audited-report deadline).
- Output: one Excel workbook with two sheets — `Entities` (one row per legal entity) and `Groups` (rolled up by NAIC group).

## Fields
| Area | Fields |
|---|---|
| Identifiers | Company name, NAIC company code, NAIC group code, FEIN, AM Best #, domicile state, ultimate parent, ownership form, public/private |
| Business | Statement type (P&C / Life-A&H / Health / Title / Fraternal), primary lines |
| People | CFO (signer on annual statement jurat page), CEO, controller, appointed actuary, audit committee chair |
| Audit | Audit firm, engagement partner tenure (Accountant's Letter of Qualifications), partner name if present, statutory audit opinion date, opinion type, auditor changes, non-audit services, Model Audit Rule exemptions |
| Fees | Auditing/actuarial/consulting expense line, legal fees and expenses (annual statement expense exhibit), YoY change |
| Size/health | Admitted assets, surplus, direct & net premiums written, net income, RBC ratio, AM Best rating |

## Rules
- Missing or unavailable values are left blank and flagged in a `Flags` column with the reason; reviewed with the user.
- Audit fee line in the annual statement combines auditing, actuarial and consulting — label accordingly.

## Process
1. Pull structured fields for the full universe (fast).
2. Read PDFs (Accountant's Letter of Qualifications, Audited Financial Report) in batches, largest companies first.
3. Commit progress after each batch so work survives session restarts.
4. Yearly scheduled refresh.

## Status
- Data source: S&P Capital IQ. Claude connector "S&P - Deterministic Retrieval" not yet connected (blocked).
