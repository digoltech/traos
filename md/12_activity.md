# Activity

**Purpose:** Review operational changes across tours, bookings, finance, fleet, customers, and staff.

```mermaid
flowchart TD
 A["Activity page"] --> B["Search or filter history"]
 B --> C["Open event"]
 C --> D["Review actor, action, time, affected record"]
 D --> E{"Related record available?"}
 E -->|Yes| F["Open tour, booking, bus, team, or finance record"]
 F --> G["Review current state or take permitted action"]
 G --> H["Back to Activity"]
 E -->|No| I["Remain in event history"]
```

Activity is a review trail. Search and filters narrow events within role/branch access. Corrections are made from the source module, not the event entry. Clear filters to broaden results. Back from the source record returns to Activity.
