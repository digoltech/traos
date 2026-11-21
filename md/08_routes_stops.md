# Routes and Stops

**Purpose:** Maintain reusable ordered routes and boarding/drop-off points for normal trips.

## Route creation

```mermaid
flowchart TD
    A["Routes list → Add route"] --> B["Route name, origin, destination, code"]
    B --> C["Add route stops"]
    C --> D["Set stop order and boarding/drop-off options"]
    D --> E["Review route and stop sequence"]
    E --> F{"Valid?"}
    F -->|No| G["Return to route or stop issue"]
    G --> E
    F -->|Yes| H["Save → Route detail"]
    H --> I["Select route in normal trip setup"]
    I --> J["Choose passenger boarding/drop-off points"]
```

## Route and stop maintenance

```mermaid
flowchart LR
    A["Route detail"] --> B["Open stop detail"]
    B --> C{"Edit or delete?"}
    C -->|Edit| D["Update stop → Save → Route detail"]
    C -->|Delete/deactivate| E{"Confirm?"}
    E -->|No| B
    E -->|Yes| F["Apply permitted action"]
    A --> G["Edit route/stops → Review → Save"]
    A --> H["Back to routes list"]
```

Route code may be generated from locations. Stops should remain ordered from origin to destination. Route creation can be launched from trip setup; on successful quick-create, the route is selected in the trip wizard. Cancel create returns to list; cancel edit returns to current route. When modifying a route already used by departures, check the affected trips and bookings before saving. Tour packages maintain their own day-by-day itinerary instead of this passenger stop sequence.
