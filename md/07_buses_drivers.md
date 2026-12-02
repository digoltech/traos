# Buses and Drivers

**Purpose:** Maintain fleet/driver information and assign resources to tour departures when needed.

```mermaid
flowchart TD
 A["Buses or Drivers list"] --> B{"Add or open record"}
 B -->|Add bus| C["Enter bus, operator, branch, type, capacity"]
 C --> D["Configure coach layout and features"]
 D --> E["Review → save → bus detail"]
 B -->|Add driver| F["Enter identity, contact, branch, licence"]
 F --> G["Review → save → driver detail"]
 B -->|Open/edit| H["Review or update resource"]
 I["Tour setup or detail"] --> J["Select bus/driver if required"]
 J --> K{"Resource available in branch scope?"}
 K -->|No| L["Choose another or correct assignment"]
 L --> J
 K -->|Yes| M["Save tour assignment"]
```

Bus records include capacity and coach details; tours do not use passenger seat booking. Driver records contain identity/contact/licence details. Assign resources during tour setup or later from tour detail. Cancel create returns to list; cancel edit returns to profile. Validation retains the form. Quick-add from tour setup returns to the tour form with the new resource selected. Actions remain permission and branch scoped.
