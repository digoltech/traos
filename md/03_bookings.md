# Tour Bookings

**Purpose:** Staff book places on a scheduled tour package, record payment, and issue a ticket.

```mermaid
flowchart TD
 A["Booking list → Add booking"] --> B["Find scheduled tour"]
 B --> C{"Tour open and capacity available?"}
 C -->|No| D["Show unavailable state → choose another tour"]
 D --> B
 C -->|Yes| E["Select tour pricing category and places"]
 E --> F["Enter traveller details"]
 F --> G["Review package, price, and discounts"]
 G --> H["Record payment method and amount"]
 H --> I{"Details valid?"}
 I -->|No| J["Show issue → correct affected step"]
 J --> G
 I -->|Yes| K["Confirm booking"]
 K --> L["Generate PNR and ticket"]
 L --> M["Booking detail"]
 M --> N{"Next action"}
 N -->|Ticket| O["View, export, or share"]
 N -->|Payment| P["Record later payment"]
 N -->|Cancellation| Q["Request/review cancellation → eligible refund"]
```

Back returns to the prior step and retains entered values. Leaving before confirmation does not create a confirmed booking; any temporary place hold expires and releases capacity. Payment methods may include cash, UPI, card, bank transfer, or another permitted offline method. Full, partial, or later payment follows policy. After confirmation, use Booking detail to share the ticket, add payments, or handle cancellation/refund. No bus-seat selection or normal-trip booking path is part of the target flow.
