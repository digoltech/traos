# Tours

**Purpose:** Create, schedule, assign, operate, share, and cancel tour packages.

## Create a tour package

```mermaid
flowchart TD
 A["Tours list → Add tour"] --> B["Select branch and enter package details"]
 B --> C["Set start date, optional return date, duration"]
 C --> D["Add day-by-day itinerary"]
 D --> E["Set pricing categories and discounts"]
 E --> F["Set optional traveller capacity"]
 F --> G{"Single departure or repeat schedule?"}
 G -->|Single| I["Review package"]
 G -->|Repeat| H["Choose dates or weekdays → Preview"]
 H --> I
 I --> J{"Valid?"}
 J -->|No| K["Return to affected step and correct"]
 K --> I
 J -->|Yes| L["Create scheduled tour package(s)"]
 L --> M["Success → Tour detail"]
```

## Tour detail and operations

```mermaid
flowchart TD
 A["Tours list → Open tour"] --> B["Tour detail"]
 B --> C["Info: itinerary, dates, pricing, capacity, status"]
 B --> D["Bookings"]
 B --> E["Stats"]
 B --> F["Cancellations, if permitted"]
 B --> G{"Action"}
 G -->|Add booking| H["Tour booking flow"]
 G -->|Edit| I["Edit package → Save or cancel"]
 G -->|Assign bus, driver, branches| J["Save tour assignments"]
 G -->|Duplicate| K["Review copied details and new date → Create"]
 G -->|Share| L["Public tour link, WhatsApp, or brochure"]
 G -->|Cancel series| N{"Choose one, future, or all departures"}
 N --> O["Confirm and review affected bookings"]
 G -->|Back| P["Tours list"]
```

The itinerary contains travel stops, stays, meals, and activities. Traveller capacity is optional; if set, it limits places available. Repeat preview shows which scheduled tour departures will be created or skipped. Valid creation saves scheduled tour records; there is no separate publish step. During creation, Back/step navigation retains entries. Cancel offers Keep editing, Save as draft, or Remove everything. Editing a tour with bookings may affect travellers. Check customer impact before changing itinerary or dates.
