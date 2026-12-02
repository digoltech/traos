# Finance

**Purpose:** Trace tour collections, booking payments, refunds, commissions, settlements, ledger entries, and reports.

```mermaid
flowchart TD
 A["Finance overview"] --> B{"Select area"}
 B -->|Payments| C["Find tour booking"]
 C --> D["Review package fare, payments, balance"]
 D --> E["Enter payment amount, method, date, reference"]
 E --> F{"Valid?"}
 F -->|No| G["Correct transaction details"]
 G --> E
 F -->|Yes| H["Save payment → update balance and ledger"]
 B -->|Cancellation/refund| I["Find cancelled tour booking"]
 I --> J["Review cancellation policy and quote"]
 J --> K{"Approve?"}
 K -->|No| L["Record decision"]
 K -->|Yes| M["Record eligible refund"]
 M --> H
 B -->|Commission| N["Review commission and source bookings"]
 N --> O["Prepare and confirm settlement"]
 O --> H
 H --> P["Open voucher, ledger, or report"]
```

Payments and refunds attach to tour bookings and update the ledger. Cancellation refund eligibility follows agency policy. Commission settlements remain traceable to their source booking records. Filter by date, branch, status, or other available scope; export reports or open voucher/settlement detail. Invalid entries stay in the transaction flow for correction. Back from detail returns to the preceding list. Visibility follows role and branch permissions.
