# Tour Locations and Itinerary Stops

**Purpose:** Define a tour's locations and ordered day-by-day schedule. This flow replaces the route-and-stop setup for normal scheduled trips.

```mermaid
flowchart TD
 A["Tours → Create or edit package"] --> B["Enter origin and package locations"]
 B --> C["Add itinerary items"]
 C --> D["Choose type: travel stop, hotel, meal, activity, other"]
 D --> E["Set day, place, date, arrival/departure time, notes"]
 E --> F{"Add another item?"}
 F -->|Yes| C
 F -->|No| G["Review day-by-day preview"]
 G --> H{"Valid?"}
 H -->|No| I["Open affected itinerary item and correct"]
 I --> G
 H -->|Yes| J["Save tour package"]
```

The itinerary is ordered by day and sequence and can include stays, meals, activities, and travel stops. Dates and times are constrained by the package schedule when supplied. Reorder or edit entries before review; changes to a booked tour can affect travellers. Back returns to package details or prior itinerary step with entries retained. Cancel exits the wizard using its draft/discard options. The target experience uses tour itinerary locations, not a separate passenger boarding/drop-off stop flow.
