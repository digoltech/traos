# Branches

**Purpose:** Manage operating locations and review their staff, buses, and trips.

## Branch lifecycle

```mermaid
flowchart TD
    A["Branches list"] --> B{"Action"}
    B -->|Add branch| C["Enter required branch name and code"]
    C --> D["Add optional contact and location details"]
    D --> E["Validate and save"]
    E --> F["Branch profile"]
    B -->|Open branch| F
    F --> G["View team members"]
    F --> H["Review assigned buses"]
    F --> I["Review recent trips"]
    F --> J["Edit → save → profile"]
    F --> K["Back to branches list"]
```

Name and code are required. Email, phone, address, city, state, and country are optional. Branch profile summarizes status, team count, bus count, city, and recent trips. Links open branch team, bus detail, and trip detail. Cancel create returns to list; cancel edit returns to profile. Validation remains on the form with errors identified. Delete requires confirmation and is controlled by permissions and record dependencies.
