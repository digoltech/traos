# Dashboard

**Purpose:** Role and branch scoped overview of current agency operations.

## End-to-end flow

```mermaid
flowchart TD
    A["Sign in"] --> B["Dashboard overview"]
    B --> C["Review today's bookings and sales"]
    B --> D["Review upcoming departures and fleet"]
    B --> E["Choose quick action or sidebar page"]
    E --> F["Complete work in the selected module"]
    F --> G["Return to dashboard or continue elsewhere"]
```

## Page interactions

- The owner sees the agency-wide overview; branch staff see records permitted by role and branch scope.
- Quick actions lead into booking or the relevant trips, fleet, finance, customer, or team page.
- Selecting an item opens its source record. Use the sidebar to change modules.
- Empty sections show their empty state. Restricted actions are hidden or unavailable.

**Flow summary:** Sign in → Review today's operating position → Open the task or record → Continue in its module.
