# Team and Roles

**Purpose:** Invite and manage staff, set branch assignments, and control workspace permissions.

## Member onboarding

```mermaid
flowchart TD
    A["Team list → Add member"] --> B["Enter name and contact details"]
    B --> C["Assign branch or branches"]
    C --> D["Choose standard or custom role"]
    D --> E{"Access method"}
    E -->|Temporary password| F["Set initial password"]
    E -->|Invitation| G["Leave password blank; invite member"]
    F --> H["Validate and save member"]
    G --> H
    H --> I["Member profile → accept invite/sign in"]
```

## Role and permission changes

```mermaid
flowchart TD
    A["Roles list → Create role"] --> B["Set name and agency/branch scope"]
    B --> C["Choose permissions by resource and action"]
    C --> D["Review and save role"]
    D --> E["Role detail → view assigned members"]
    E --> F["Open member → assign role or customize permissions"]
    F --> G["Review access change"]
    G --> H{"Confirm?"}
    H -->|No| E
    H -->|Yes| I["Apply and save access"]
```

Role determines allowed actions; branch assignments scope visible work. A member can inherit a role's permissions or have individual permissions customized. Back/cancel new member returns to Team list; cancel edit returns to member profile. Cancel role creation returns to Roles list. Access changes require confirmation; cancelling keeps existing access. Validation retains the form and identifies the issue.
