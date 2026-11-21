# Finance

**Purpose:** Trace collections, booking payments, refunds, commissions, settlements, ledger entries, and reports.

## Payment and refund paths

```mermaid
flowchart TD
    A["Finance overview"] --> B{"Choose finance area"}
    B -->|Payments| C["Search/filter booking or payment"]
    C --> D["Open booking; review fare and balance"]
    D --> E["Enter amount, method, date, reference"]
    E --> F{"Valid?"}
    F -->|No| G["Correct payment details"]
    G --> E
    F -->|Yes| H["Save payment → update balance and ledger"]
    B -->|Cancellation/refund| I["Open cancellation record"]
    I --> J["Review booking and policy quote"]
    J --> K{"Approve or reject"}
    K -->|Reject| L["Record decision"]
    K -->|Approve| M["Record eligible refund and method"]
    M --> H
```

## Commission, ledger, and reports

```mermaid
flowchart LR
    A["Commission records"] --> B["Review calculation and source bookings"]
    B --> C["Prepare settlement"]
    C --> D["Review amount and period"]
    D --> E{"Confirm?"}
    E -->|No| B
    E -->|Yes| F["Record settlement"]
    F --> G["Linked ledger entry"]
    H["Ledger/report"] --> I["Set date and scope filters"]
    I --> J["Review transactions and totals"]
    J --> K["Open voucher, settlement, or booking"]
    J --> L["Export filtered results"]
```

A saved payment updates the booking balance and ledger trail. Refund eligibility follows cancellation policy. Commission settlement must be traceable to its source bookings and ledger entry. Back from voucher or source detail returns to the preceding list. Filters determine the report scope; permissions and branch assignment control which records are visible. Policy covers tax, commission, cancellation tiers, and booking discounts.
