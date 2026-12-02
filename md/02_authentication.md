# Authentication and First Setup

**Purpose:** Set up the owner account and single travel business, then give staff secure access.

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
 G --> L{"Account issue?"}
 L -->|Forgot password| M["Request reset and set new password"]
 M --> G
 L -->|Verification required| C
```

Owner setup establishes the business profile and initial branch. Staff accept an invitation before signing in. Back follows the available account steps; cancel exits the current form. Invalid credentials, verification issues, or reset failures return the user to the relevant account step. Profile and security preferences are available after sign-in.
