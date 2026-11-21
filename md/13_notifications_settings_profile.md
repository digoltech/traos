# Notifications, Settings, and Profile

**Purpose:** Review workspace alerts; manage delivery preferences, personal details, account security, and display settings.

## Notification inbox and preferences

```mermaid
flowchart TD
    A["Extra → notification quick view"] --> B{"Choose action"}
    B -->|Open alert| C["Mark read when applicable"]
    C --> D["Open linked workspace record"]
    B -->|Mark read/unread| E["Update alert state"]
    B -->|Mark all read| F["Clear unread count"]
    B -->|View all| G["Inbox: search and filter"]
    G --> H{"Inbox action"}
    H -->|Open| C
    H -->|Delete| I["Confirm → move to Deleted"]
    H -->|Settings| J["Settings → Notifications"]
    J --> K["Set delivery preferences"]
    K --> L{"Browser permission granted?"}
    L -->|Yes| M["Save preferences"]
    L -->|No| N["Allow in browser site settings → return and retry"]
```

## Settings, profile, and security

```mermaid
flowchart TD
    A["Extra → Settings"] --> B{"Select tab"}
    B -->|Profile| C["Update personal details → Save"]
    B -->|Security| D{"Choose security action"}
    D -->|Email| E["Confirm password and verify new email code"]
    D -->|Password| F["Confirm email code and set password"]
    D -->|Two-factor| G["Enable, manage, or disable verification"]
    B -->|UI| H["Set language, theme, and display preferences"]
    B -->|Notifications| J
    B -->|Agency| I["Edit business contact/profile if permitted"]
    C --> K["Saved settings"]
    E --> K
    F --> K
    G --> K
    H --> K
    I --> K
```

The quick view closes back to the current page. The inbox supports search and status, category, branch, and employee filters; older records can be loaded. Opening an alert marks it read when applicable. Delete asks confirmation and moves the alert to Deleted. Settings tabs remain in Settings and are reflected in the URL. Canceling a security dialog leaves the operation incomplete. Browser push must be allowed in site settings before retrying.
