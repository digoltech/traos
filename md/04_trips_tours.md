# Trips and Tours

**Purpose:** Create, schedule, assign, operate, share, and cancel normal departures and tour packages.

## Creation flow

```mermaid
flowchart TD
    A["Trips list → Add trip"] --> B{"Choose type"}
    B -->|Normal trip| C["Select branch and route or create route"]
    C --> D["Set travel date and times"]
    D --> E["Optional bus and driver assignment"]
    E --> F["Order route stops and boarding/drop-off"]
    F --> G["Set fare categories and discounts"]
    B -->|Tour package| H["Enter package and location details"]
    H --> I["Set start/return dates and duration"]
    I --> J["Add day-by-day itinerary"]
    J --> K["Set package categories and capacity"]
    G --> L["Choose single or repeat schedule"]
    K --> L
    L --> M["Preview repeated dates when applicable"]
    M --> N["Review"]
    N --> O{"Valid?"}
    O -->|No| P["Return to relevant step and correct"]
    P --> N
    O -->|Yes| Q["Create scheduled departure(s)"]
    Q --> R["Success → Trip detail"]
```

## Detail, maintenance, and exit paths

```mermaid
flowchart TD
    A["Trips list → Open trip code"] --> B["Trip detail"]
    B --> C["Info: route/itinerary, dates, fare, status"]
    B --> D["Bookings tab"]
    B --> E["Stats tab"]
    B --> F["Cancellations tab, if permitted"]
    B --> G{"Action"}
    G -->|Add booking| H["Normal seat or tour-place booking flow"]
    G -->|Edit| I["Edit details/status → Save or cancel to detail"]
    G -->|Assign resources| J["Assign bus, driver, or branches"]
    G -->|Duplicate| K["Review copied values and new date → Create"]
    G -->|Share| L["Copy public link / WhatsApp / brochure"]
    G -->|Cancel| M{"One departure, future repeats, or all?"}
    M --> N["Confirm cancellation and review affected bookings"]
    G -->|Back| O["Trips list"]
```

Normal trips use reusable routes and passenger stop choices. Tour packages use itinerary items such as travel stops, stays, meals, and activities; optional traveller capacity may limit bookings. Repeating schedules create separate scheduled departures and show a preview of created/skipped dates. There is no separate publish screen in this flow: valid creation saves a scheduled record. During create, Back and step selection retain values; Cancel offers Keep editing, Save as draft, or Remove everything. Detail actions follow permissions and branch access. Editing a tour with bookings can affect travellers; review impacts before saving schedule or itinerary changes.
