# Customers

**Purpose:** Maintain customer contacts and enquiries, then review linked bookings and customer statistics.

## Add customer and record interest

```mermaid
flowchart TD
    A["Customers list"] --> B{"Action"}
    B -->|Add customer| C["Enter first name and valid phone"]
    C --> D["Optional contact, address, lead source, notes, ID reference"]
    D --> E{"Link interested trip?"}
    E -->|No| H["Save customer"]
    E -->|Yes| F["Search scheduled normal trips or tours"]
    F --> G["Select trip or quick-create if permitted"]
    G --> H
    H --> I{"Valid?"}
    I -->|No| J["Show field error; correct form"]
    J --> H
    I -->|Yes| K["Customer detail"]
    B -->|Open customer| K
```

## Detail and return paths

```mermaid
flowchart LR
    A["Customer detail"] --> B["Info: contact, lead, notes, interest"]
    A --> C["Bookings: filter and search"]
    C --> D["PNR → Booking detail"]
    C --> E["Trip code → Trip detail"]
    A --> F["Stats: value, volume, status, trends"]
    A --> G{"Edit or delete"}
    G -->|Edit| H["Change permitted fields → Save"]
    H --> A
    G -->|Delete| I{"Confirm?"}
    I -->|No| A
    I -->|Yes| J["Remove customer profile; bookings remain"]
```

Trip interest does not reserve inventory or create a booking. Bookings tab filters by status, trip type, and date. With existing bookings, first/last name and phone are locked for identity integrity. Cancel new form returns to list; cancel edit returns to profile. Delete requires confirmation and leaves existing booking records intact. The optional document fields record type/reference and selected file name in notes; this form does not store an uploaded document file.
