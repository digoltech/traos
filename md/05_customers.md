# Customers

**Purpose:** Maintain contacts and tour enquiries, then review tour booking history.

```mermaid
flowchart TD
 A["Customers list"] --> B{"Action"}
 B -->|Add customer| C["Enter first name and valid phone"]
 C --> D["Optional contact, address, lead source, notes, ID reference"]
 D --> E{"Link an interested tour?"}
 E -->|No| H["Save customer"]
 E -->|Yes| F["Search scheduled tours"]
 F --> G["Select tour or quick-create if permitted"]
 G --> H
 H --> I{"Valid?"}
 I -->|No| J["Show error → correct form"]
 J --> H
 I -->|Yes| K["Customer detail: Info / Bookings / Stats"]
 B -->|Open customer| K
 K --> L["Booking PNR → Booking detail"]
 K --> M["Tour code → Tour detail"]
```

Trip interest is an enquiry only; it does not reserve capacity or create a booking. Search the list by name, phone, or email and filter by branch/employee. Bookings can be filtered by status and travel date; open the PNR for booking detail. With existing bookings, name and phone are locked for identity integrity. Cancel create returns to list; cancel edit returns to customer profile. Deleting a customer requires confirmation and leaves existing bookings intact.
