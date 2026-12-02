# Branches

**Purpose:** Manage operating locations and review their staff, buses, and tour departures.

```mermaid
flowchart TD
 A["Branches list"] --> B{"Action"}
 B -->|Add branch| C["Enter required name and code"]
 C --> D["Optional contact and location details"]
 D --> E{"Valid?"}
 E -->|No| F["Correct field errors"]
 F --> D
 E -->|Yes| G["Save → branch profile"]
 B -->|Open branch| G
 G --> H["View assigned team"]
 G --> I["Review buses"]
 G --> J["Review tour departures"]
 G --> K["Edit → save or cancel"]
 G --> L["Back to branches list"]
```

Branch name/code are required; contact and location details are optional. Profile summarizes status, team, buses, city/contact, and recent tours. Branch assignment limits staff visibility and resource selection. Cancel create returns to list; cancel edit returns to profile. Deletion requires confirmation and permission.
