# Activity

**Purpose:** Review workspace changes and navigate to the related operational record.

## Activity review flow

```mermaid
flowchart TD
    A["Sidebar → Activity"] --> B["Search or filter event history"]
    B --> C["Select activity entry"]
    C --> D["Review actor, action, time, affected record"]
    D --> E{"Related record available?"}
    E -->|Yes| F["Open booking, trip, bus, team, or other record"]
    F --> G["Review current record state"]
    G --> H["Back to activity"]
    E -->|No| I["Remain in activity history"]
```

Activity is an audit/review surface. Search and filters narrow events within the user's role and branch scope. If a correction is needed, open the source module and use its permitted actions; the event entry itself is not the editing form. Clear filters to broaden results. Back from related record returns to Activity.
