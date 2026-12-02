# Team and Roles

**Purpose:** Invite staff, assign branch scope, and configure permissions for tour operations.

```mermaid
flowchart TD
 A["Team list → Add member"] --> B["Enter identity and contact"]
 B --> C["Assign branch or branches"]
 C --> D["Choose standard/custom role"]
 D --> E{"Access method"}
 E -->|Temporary password| F["Set initial password"]
 E -->|Invitation| G["Send invitation"]
 F --> H["Validate and save member"]
 G --> H
 H --> I["Member accepts invite/signs in"]
 J["Roles → Create role"] --> K["Set name and agency/branch scope"]
 K --> L["Select permissions by resource/action"]
 L --> M["Review and save"]
 M --> N["Assign to member or customize access"]
 N --> O{"Confirm access change?"}
 O -->|No| P["Keep existing access"]
 O -->|Yes| Q["Apply new role/permissions"]
```

Role permissions control which tour, booking, finance, fleet, and customer actions a member can use. Branch assignment scopes operational visibility. Member creation Cancel returns to Team list; edit Cancel returns to profile. Role creation Cancel returns to Roles list. Access changes require confirmation; validation keeps the user in the form.
