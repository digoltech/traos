# Buses and Drivers

**Purpose:** Maintain fleet and driver records, configure seat layouts, and assign resources to departures.

## Resource management

```mermaid
flowchart TD
    A["Buses or Drivers list"] --> B{"Add or open record"}
    B -->|Add bus| C["Bus identity, operator, branch, type, capacity"]
    C --> D["Seat layout and layout items"]
    D --> E["Features/photos → review"]
    E --> F["Save → bus detail"]
    B -->|Add driver| G["Identity, contact, branch, licence"]
    G --> H["Review → save → driver detail"]
    B -->|Open| I["Resource profile"]
    I --> J["View or edit record"]
```

## Trip assignment and form controls

```mermaid
flowchart LR
    A["Trip setup or trip detail"] --> B["Select bus and driver"]
    B --> C{"Eligible in branch scope?"}
    C -->|No| D["Choose another resource or correct branch assignment"]
    D --> B
    C -->|Yes| E["Save assignment"]
    E --> F["Trip detail shows assigned resources"]
```

Seat layout and capacity must match the bus so normal-trip seat selection can use the correct map. Bus and driver can be assigned during trip creation or later from trip detail. Cancel creation returns to list; cancel editing returns to profile. Validation keeps the form open. Quick-add from trip setup returns the newly created resource to that trip form. Record actions are permission and branch scoped.
