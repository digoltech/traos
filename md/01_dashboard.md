# Dashboard

**Purpose:** Give staff a role- and branch-scoped view of tour operations.

```mermaid
flowchart TD
 A["Sign in"] --> B["Dashboard"]
 B --> C["Review today's bookings and sales"]
 B --> D["Review upcoming tours and capacity"]
 B --> E["Choose quick action or workspace page"]
 E --> F["Complete work in module"]
 F --> G["Return to dashboard or continue"]
```

The owner sees the agency overview; branch staff see the scope they are permitted to access. Quick actions open tour booking, tour management, customers, fleet, or finance. Selecting an item opens its source record. Use the sidebar to switch modules; empty sections remain visible as empty states and restricted actions are unavailable.

**Flow:** Sign in → Review tours, bookings, and sales → Open a task or record → Continue in its module.
