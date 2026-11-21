# Bookings

**Purpose:** Staff create normal-trip seat bookings or tour-package place bookings, collect payment, and issue tickets.

## End-to-end booking flow

```mermaid
flowchart TD
    A["Booking list → Add booking"] --> B{"Choose booking type"}
    B -->|Normal trip| C["Find scheduled departure"]
    C --> D["Select available seats and hold"]
    D --> E["Enter passengers and boarding/drop-off"]
    B -->|Tour package| F["Find scheduled package"]
    F --> G["Choose category and number of places"]
    G --> H["Enter traveller details"]
    E --> I["Review fare, discounts, and payment"]
    H --> I
    I --> J{"Details valid and inventory available?"}
    J -->|No| K["Show issue; return to affected step"]
    K --> I
    J -->|Yes| L["Record payment method and amount"]
    L --> M["Confirm booking"]
    M --> N["Generate PNR and ticket"]
    N --> O["Booking detail"]
```

## Back, exit, and after booking

```mermaid
flowchart LR
    A["Booking wizard"] -->|Back| B["Previous step; retain entries"]
    A -->|Exit before confirm| C["Leave flow"]
    C --> D["Unconfirmed hold expires; inventory released"]
    O["Booking detail"] --> E["View, export, or share ticket"]
    O --> F["Record later payment"]
    O --> G["Request cancellation"]
    G --> H["Review policy and decision"]
    H --> I["Record eligible refund"]
```

Normal-trip booking reserves individual seats and records boarding/drop-off for each passenger. Tour booking reserves package places. Payment methods can include cash, UPI, card, bank transfer, or another offline method; full, partial, or later payment depends on policy. Validation, payment-entry, or availability errors keep the booking in progress. Leaving before confirmation does not create a confirmed booking; timed inventory holds expire. After confirmation, use booking detail for additional payment, ticket sharing, cancellation, and refund tracking.
