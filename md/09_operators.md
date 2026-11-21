# Operators

**Purpose:** Maintain bus operator records and associate them with fleet vehicles.

## Operator and bus flow

```mermaid
flowchart TD
    A["Operators list"] --> B{"Action"}
    B -->|Add operator| C["Enter operator name and contact details"]
    C --> D["Review and save"]
    D --> E["Operator detail"]
    B -->|Open operator| E
    E --> F["Review associated buses"]
    F --> G["Open bus detail"]
    H["Create/edit bus"] --> I{"Operator exists?"}
    I -->|Yes| J["Select operator"]
    I -->|No| K["Quick-create operator"]
    K --> J
    J --> L["Save bus → Bus detail"]
```

Operator details are selected when creating or editing a bus. Quick-create from the bus form returns the new operator to the form for selection. Operator detail supports viewing associated buses and opening bus profiles. Cancel create returns to list; cancel edit returns to operator detail. Deletion/deactivation requires confirmation and permission.
