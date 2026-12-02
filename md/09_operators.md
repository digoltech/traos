# Operators

**Purpose:** Maintain bus operator records and associate buses used for tours.

```mermaid
flowchart TD
 A["Operators list"] --> B{"Action"}
 B -->|Add operator| C["Enter name and contact details"]
 C --> D["Review → save"]
 D --> E["Operator detail → associated buses"]
 B -->|Open operator| E
 F["Create/edit bus"] --> G{"Operator exists?"}
 G -->|Yes| H["Select operator"]
 G -->|No| I["Quick-create operator"]
 I --> H
 H --> J["Save bus → bus detail"]
 E --> K["Open bus detail"]
```

Operator details are selected when creating or editing a bus. Quick-create returns the saved operator to the bus form. Operator detail lists associated buses. Cancel create returns to list; cancel edit returns to operator detail. Delete/deactivate requires confirmation and permission.
