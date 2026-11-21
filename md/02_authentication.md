# Authentication and First Setup

**Purpose:** Create the owner account and business workspace, then provide secure staff access.

## Owner setup and staff access

```mermaid
flowchart TD
    A{"First-time owner or returning user?"} -->|First time| B["Create owner account"]
    B --> C["Verify email"]
    C --> D["Create business profile"]
    D --> E["Create first branch"]
    E --> F["Owner dashboard"]
    A -->|Returning| G["Sign in"]
    G --> H["Dashboard"]
    F --> I["Invite staff"]
    I --> J["Assign role and branch"]
    J --> K["Staff accepts invitation"]
    K --> G
```

## Recovery and exit paths

```mermaid
flowchart LR
    A["Sign-in page"] --> B{"Issue?"}
    B -->|Forgot password| C["Request reset"]
    C --> D["Open reset link and set password"]
    D --> A
    B -->|Verification required| E["Verify email"]
    E --> A
    B -->|Invalid credentials| F["Show error; retry sign-in"]
    F --> A
```

Owner setup establishes one business profile and initial branch. Staff sign in after accepting an invitation. Profile and security settings remain available after sign-in. Back follows the prior account step; exiting an incomplete setup does not create a completed workspace. Errors return to the relevant sign-in, verification, or reset step.
