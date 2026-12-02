# Notifications, Settings, and Profile

**Purpose:** Review tour/booking alerts and manage personal profile, sign-in security, and workspace preferences.

## Notification flow

```mermaid
flowchart TD
 A["Extra → quick notifications"] --> B{"Action"}
 B -->|Open alert| C["Mark read when applicable"]
 C --> D["Open linked tour or booking"]
 B -->|Read/unread or mark all| E["Update alert state"]
 B -->|View all| F["Inbox: search and filter"]
 F --> G{"Action"}
 G -->|Open| C
 G -->|Delete| H["Confirm → move to Deleted"]
 G -->|Settings| I["Notification preferences"]
 I --> J{"Browser permission granted?"}
 J -->|Yes| K["Save delivery preferences"]
 J -->|No| L["Allow in browser site settings → retry"]
```

## Settings and profile

```mermaid
flowchart TD
 A["Extra → Settings"] --> B{"Select tab"}
 B -->|Profile| C["Update personal details → save"]
 B -->|Security| D{"Email, password, or two-factor?"}
 D --> E["Verify credentials/code → apply change"]
 B -->|UI| F["Set language, theme, display preferences"]
 B -->|Notifications| I
 B -->|Agency| G["Edit business details if permitted"]
 C --> H["Return to Settings"]
 E --> H
 F --> H
 G --> H
```

Inbox supports status/category/branch/employee filters and older alerts. Quick view Close returns to the current page. Delete requires confirmation. Settings tabs remain in Settings and are reflected in the URL. Cancel a security dialog to leave account settings unchanged. Browser push requires browser permission. Alerts may link to tour, booking, or related operational records.
