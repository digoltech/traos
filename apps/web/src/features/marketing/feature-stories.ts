import type { MarketingPage } from "./content";

export type FeatureStory = {
  slug: string;
  label: string;
  category: string;
  heading: string;
  problem: string;
  solution: string;
  capabilities: string[];
  limits: string;
  example: { title: string; steps: string[]; result: string };
};

export const featureStories: FeatureStory[] = [
  {
    slug: "bus-booking-software",
    label: "Bookings & tickets",
    category: "BOOKING DESK",
    heading: "From a seat request to a confirmed ticket.",
    problem:
      "A customer asks for two seats. Availability is in one place, passenger details are in another, and the payment note is still in a message. The team has to piece the booking together while the customer waits.",
    solution:
      "Follow one booking flow: find the departure, select available seats, hold them while entering passenger details, and review payment records before confirming. The booking stays attached to its trip, branch and passengers.",
    capabilities: [
      "Trip search and live seat availability",
      "Seat holds and passenger eligibility",
      "Boarding and drop-off selection",
      "PNR, phone and email ticket lookup",
      "Payment records and ticket exports",
      "Cancellation and refund records",
    ],
    limits:
      "Staff record collections after checking funds through their own payment process. TravelOS does not charge a passenger’s card or transfer a refund.",
    example: {
      title: "Two seats on a Surat–Ahmedabad departure",
      steps: [
        "Find the departure and choose two available seats.",
        "Hold the seats, add both passengers and confirm their boarding point.",
        "Record the collection and issue the booking with its PNR.",
      ],
      result:
        "The next staff member can find the same ticket and see its passenger, seat and payment context.",
    },
  },
  {
    slug: "travel-agency-management-software",
    label: "Branches & agency operations",
    category: "AGENCY CONTROL",
    heading: "One agency, with room for every branch.",
    problem:
      "As a second branch opens, shared spreadsheets and group messages make it harder to tell which team owns a booking and who should be allowed to change it.",
    solution:
      "Keep branches in one agency workspace. The owner gets agency-wide oversight, branch admins manage their teams, and employees work within their assigned branch.",
    capabilities: [
      "Agency-wide and branch-specific views",
      "Main and additional branch records",
      "Branch admin appointments",
      "Team invitations and assignments",
      "Shared agency routes",
      "Branch filters for reporting",
    ],
    limits:
      "Access follows the user’s agency, branch and permissions. Actual transfers between branches or bank accounts remain part of your financial process.",
    example: {
      title: "Opening a second booking desk",
      steps: [
        "The owner creates the new branch and appoints its admin.",
        "The branch admin invites employees and assigns their daily responsibilities.",
        "Both branches use shared routes while the owner reviews their activity.",
      ],
      result:
        "Local teams keep their own operational scope, while the owner can review the whole agency.",
    },
  },
  {
    slug: "bus-fleet-management-software",
    label: "Fleet, drivers & seat maps",
    category: "TRIP OPERATIONS",
    heading: "The right vehicle behind every departure.",
    problem:
      "The booking desk expects one seat map, but a different bus has been assigned. Driver details and vehicle information are scattered across separate records.",
    solution:
      "Build useful fleet records with vehicle identifiers, operators, drivers and seat layouts. Assign the right bus and driver when preparing a scheduled trip.",
    capabilities: [
      "Vehicle and operator records",
      "Driver and licence details",
      "Custom seat and berth layouts",
      "Seat eligibility and restrictions",
      "Bus photos and amenities",
      "Branch-specific fleet assignments",
    ],
    limits:
      "Fleet tools organize operational records. Live GPS tracking, telematics and automated maintenance scheduling are not included.",
    example: {
      title: "Preparing a sleeper bus for its next trip",
      steps: [
        "Save the vehicle details, branch and passenger amenities.",
        "Review its berth layout and any seat eligibility rules.",
        "Assign the bus and driver to the departure before seats go on sale.",
      ],
      result:
        "The booking team sells against the seat layout attached to that vehicle.",
    },
  },
  {
    slug: "trip-scheduling-software",
    label: "Routes & trip scheduling",
    category: "TRIP OPERATIONS",
    heading: "A clear schedule before the first booking.",
    problem:
      "A route may run several times a day, but a route name alone does not tell the team which departure, fare, bus or driver a passenger needs.",
    solution:
      "Turn shared routes into dated departures with clear timings, fares and assignments. For regular transport services, preview recurring schedules before creating the trips.",
    capabilities: [
      "Reusable routes and ordered stops",
      "Departure and arrival times",
      "Per-person fares",
      "Bus and driver assignments",
      "Recurring transport schedules",
      "Schedule previews before creation",
    ],
    limits:
      "A recurring schedule creates trip records. Your team still confirms vehicle and driver readiness for each departure.",
    example: {
      title: "A weekday morning service",
      steps: [
        "Choose the saved route, branch, bus and driver.",
        "Set the morning departure, arrival, fare and operating weekdays.",
        "Preview the dates, then create and review the scheduled trips.",
      ],
      result:
        "The desk can search a dated departure instead of interpreting a route note.",
    },
  },
  {
    slug: "tour-booking-software",
    label: "Whole-tour bookings",
    category: "BOOKING DESK",
    heading: "Keep every traveller on the same itinerary.",
    problem:
      "A multi-day tour needs a traveller count and itinerary, while a normal bus trip needs seats and boarding points. Using the same notes for both leaves important details unclear.",
    solution:
      "Create whole tours with traveller capacity and timed itinerary stops. Hold places, collect traveller details, and confirm the group against that tour’s availability.",
    capabilities: [
      "Traveller capacity and place holds",
      "Multi-day itinerary stops",
      "Arrival and departure at each place",
      "Traveller details and contact records",
      "Booking confirmation documents",
      "Optional bus and driver assignments",
    ],
    limits:
      "Whole-tour capacity is managed by traveller places. It is separate from seat selection on a scheduled transport trip.",
    example: {
      title: "A three-day group tour",
      steps: [
        "Create the tour’s dates, capacity and itinerary stops.",
        "Hold four available places while collecting the group’s details.",
        "Review the itinerary and collection record, then confirm the booking.",
      ],
      result:
        "The group has one tour record with its travellers and itinerary together.",
    },
  },
  {
    slug: "travel-finance-software",
    label: "Collections & finance",
    category: "AGENCY CONTROL",
    heading: "Know what was collected and what is still due.",
    problem:
      "A ticket exists, but the collection was written somewhere else. At closing time, the team has to reconstruct who paid, what was refunded and which amounts remain outstanding.",
    solution:
      "Keep booking-linked collections, refunds, commissions and settlement records in the finance workspace. Use filters and reports to review the records that belong to your scope.",
    capabilities: [
      "Booking-linked payment records",
      "Outstanding balance visibility",
      "Refund and cancellation records",
      "Commission and GST settings",
      "Manual settlement records",
      "Filtered reports and exports",
    ],
    limits:
      "These are operational finance records. Verify actual money received or paid through your bank, cash or payment-provider process.",
    example: {
      title: "Closing a branch’s booking day",
      steps: [
        "Filter the finance view to the branch and date range.",
        "Review booking collections, remaining balances and refunds.",
        "Record settlements and export the information needed for reconciliation.",
      ],
      result:
        "The closing review starts from connected booking records instead of separate collection notes.",
    },
  },
  {
    slug: "travel-team-access-software",
    label: "Team roles & permissions",
    category: "AGENCY CONTROL",
    heading: "Give each person the access their work needs.",
    problem:
      "Sharing an owner account makes it difficult to separate booking work, team management and agency-wide decisions.",
    solution:
      "Invite people into individual accounts, assign their branches, and use owner, branch admin or employee roles. Owners can review custom permissions when the standard roles need extending.",
    capabilities: [
      "Individual staff accounts",
      "Invitations and branch assignments",
      "Owner, branch admin and employee roles",
      "Permission-based tools",
      "Advanced custom roles",
      "Account status management",
    ],
    limits:
      "Only the agency owner appoints branch admins and manages advanced agency access. Branch admins manage employees in their own branch.",
    example: {
      title: "A new employee joins the booking desk",
      steps: [
        "Invite the employee into the correct branch.",
        "Assign the operational role needed for their daily work.",
        "Have them sign in with their own account and review their workspace.",
      ],
      result:
        "The employee gets a usable booking workspace without sharing the owner’s credentials.",
    },
  },
  {
    slug: "passenger-management-software",
    label: "Customers & ticket history",
    category: "BOOKING DESK",
    heading: "Pick up the conversation with the right record.",
    problem:
      "A returning passenger calls without a PNR. Searching old messages slows the desk down and can lead to the wrong ticket being discussed.",
    solution:
      "Use passenger contact details and booking history to find the right ticket. Review its trip, passengers and financial context within your permitted branch or agency scope.",
    capabilities: [
      "Passenger contact information",
      "PNR, phone and email searches",
      "Booking and ticket history",
      "Customer records",
      "Trip and passenger context",
      "Access scoped to the team",
    ],
    limits:
      "Search results respect agency, branch and role permissions. Customer records are operational records, not a marketing automation service.",
    example: {
      title: "A passenger calls to check a booking",
      steps: [
        "Search using the phone number or email supplied by the passenger.",
        "Confirm the matching trip and passenger details.",
        "Open the ticket record to answer the question or handle the next action.",
      ],
      result: "The conversation continues from the booking’s actual context.",
    },
  },
  {
    slug: "agency-data-management-software",
    label: "Data imports & exports",
    category: "WORKSPACE TOOLS",
    heading: "Bring your records in without starting from scratch.",
    problem:
      "Your agency already has useful data in spreadsheets. Re-entering every record takes time, and inconsistent columns make imports hard to review.",
    solution:
      "Start with the supported templates, prepare the required columns and review the import preview. Export supported data when your team needs to work with it outside the workspace.",
    capabilities: [
      "Supported CSV templates",
      "Import previews and row review",
      "Required column guidance",
      "Agency-scoped data tools",
      "Supported record exports",
      "Owner-managed bulk operations",
    ],
    limits:
      "Import support depends on the selected record template. Existing spreadsheet columns must be mapped to the supported format.",
    example: {
      title: "Preparing an existing fleet list",
      steps: [
        "Download the fleet template and align the existing columns.",
        "Upload the file and review the preview and row issues.",
        "Correct the flagged values before importing the supported records.",
      ],
      result:
        "The owner reviews what will be added before the data enters daily operations.",
    },
  },
  {
    slug: "travel-notifications-software",
    label: "Notifications & activity",
    category: "WORKSPACE TOOLS",
    heading: "Keep the next action in view.",
    problem:
      "A booking update or review request is easy to miss when the team has to check several screens for changes.",
    solution:
      "Use the notification inbox and activity views to review relevant workspace events. Staff can manage available notification preferences, with browser notifications requiring device permission.",
    capabilities: [
      "Workspace notification inbox",
      "Unread counts and quick view",
      "Relevant booking and review updates",
      "Notification preferences",
      "Optional browser notifications",
      "Agency and branch activity views",
    ],
    limits:
      "Delivery depends on enabled channels, configuration and user permissions. Browser notifications require permission on the receiving device.",
    example: {
      title: "Following up on a review request",
      steps: [
        "An eligible team member receives the relevant workspace notification.",
        "They open the linked record and review its context.",
        "They complete the permitted action and keep the inbox organized.",
      ],
      result:
        "The notification leads to a record the person is allowed to act on.",
    },
  },
  {
    slug: "agency-settings-software",
    label: "Agency settings & branding",
    category: "WORKSPACE TOOLS",
    heading: "Make the workspace belong to your agency.",
    problem:
      "Outdated contact details and inconsistent branding create extra questions for staff and customers.",
    solution:
      "Maintain agency identity, contact details and supported branding in settings. Keep personal security, notification preferences and subscription management in their own settings areas.",
    capabilities: [
      "Agency contact details",
      "Logo and signature uploads",
      "Personal profile and account security",
      "Notification preferences",
      "Theme and display preferences",
      "Owner-managed subscription settings",
    ],
    limits:
      "Agency-wide settings and billing actions depend on the user’s role. Logo and signature uploads require configured storage.",
    example: {
      title: "Preparing a new agency workspace",
      steps: [
        "Review the agency name, contact details and main branch.",
        "Add supported branding and review the staff profiles.",
        "Set notification and display preferences for day-to-day use.",
      ],
      result:
        "The workspace reflects the agency’s current identity and operating details.",
    },
  },
];

export function featureStory(slug: string) {
  return featureStories.find((story) => story.slug === slug);
}

export const additionalFeaturePages: MarketingPage[] = featureStories
  .slice(3)
  .map((story) => ({
    slug: story.slug,
    title: story.label,
    description: story.solution,
    heading: story.heading,
    definition: story.solution,
    audience: `For travel agencies and bus operators managing ${story.label.toLowerCase()} across their teams.`,
    sections: [
      { heading: "The daily challenge", paragraphs: [story.problem] },
      { heading: "A connected way to work", paragraphs: [story.solution] },
    ],
    table: {
      caption: story.example.title,
      headings: ["Step", "Team action"],
      rows: story.example.steps.map((step, index) => [String(index + 1), step]),
    },
    checklist: story.example.steps,
    limits: story.limits,
    faqs: [
      {
        question: `What does ${story.label.toLowerCase()} include?`,
        answer: story.capabilities.join(". ") + ".",
      },
      {
        question: "Who can use these tools?",
        answer:
          "Tools and records follow the user’s role, agency and branch permissions. Agency owners manage access and setup.",
      },
      {
        question: "What should we prepare first?",
        answer: story.example.steps[0],
      },
    ],
    related: [
      { href: "/features/bus-booking-software", label: "Bookings and tickets" },
      {
        href: "/features/travel-agency-management-software",
        label: "Branch and agency operations",
      },
      { href: "/guides/bus-booking-workflow", label: "Booking workflow guide" },
    ],
  }));
