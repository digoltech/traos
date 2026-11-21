import { expect, mock, test } from "bun:test";

const mockBooking = {
  id: "booking-123",
  pnr: "TRAOS-9988",
  branchId: "branch-1",
  status: "CONFIRMED",
  currency: "INR",
  baseFare: "1200.00",
  tourCategoryLabel: null,
  tourCategoryFare: null,
  discountAmount: "0.00",
  tourDiscountAmount: "0.00",
  taxAmount: "60.00",
  taxRate: "0.0500",
  totalAmount: "1260.00",
  createdAt: new Date("2026-11-19T10:00:00Z"),
  agency: {
    id: "agency-1",
    name: "Traos Royal Travels",
    email: "contact@royaltravels.com",
    phone: "+91 98765 43210",
    address: "Station Road",
    city: "Surat",
    state: "Gujarat",
  },
  branch: {
    id: "branch-1",
    name: "Surat Central",
    phone: "+91 98765 43211",
    address: "Ring Road",
    city: "Surat",
  },
  trip: {
    id: "trip-1",
    tripCode: "SUR-AHM-01",
    type: "TRANSPORT",
    route: {
      id: "route-1",
      name: "Surat to Ahmedabad Express",
      source: "Surat",
      destination: "Ahmedabad",
      distanceKm: 260,
    },
    bus: {
      id: "bus-1",
      busNumber: "GJ-05-BX-1234",
      registrationNumber: "GJ05BX1234",
      busType: "AC_SLEEPER_2_1",
      climate: "AC",
      make: "BharatBenz",
      model: "Glider",
      totalSeats: 36,
    },
    itinerary: [],
  },
  boardingStop: {
    id: "stop-1",
    name: "Surat Central Station",
    city: "Surat",
    location: "Platform 1",
  },
  dropOffStop: {
    id: "stop-2",
    name: "Geeta Mandir",
    city: "Ahmedabad",
    location: "Gate 2",
  },
  passengers: [
    {
      id: "pax-1",
      firstName: "Ramesh",
      lastName: "Shah",
      age: 42,
      gender: "MALE",
      phone: "+91 98000 11111",
      email: "ramesh@example.com",
      seatName: "U1",
    },
  ],
};

const mockTrip = {
  id: "trip-tour-1",
  tripCode: "TOUR-GOA-01",
  type: "TOUR",
  status: "SCHEDULED",
  travelDate: new Date("2026-12-01T00:00:00Z"),
  returnDate: new Date("2026-12-05T00:00:00Z"),
  departureTime: new Date("2026-12-01T06:00:00Z"),
  durationDays: 5,
  capacity: 30,
  fare: "15000.00",
  currency: "INR",
  agency: {
    id: "agency-1",
    name: "Traos Holidays",
    email: "holidays@traos.com",
    phone: "+91 99999 88888",
    address: "Navrangpura",
    city: "Ahmedabad",
    state: "Gujarat",
  },
  branch: {
    id: "branch-1",
    name: "Ahmedabad Main",
    phone: "+91 99999 88888",
    city: "Ahmedabad",
  },
  route: {
    id: "route-tour",
    name: "Goa Beach & Heritage Tour",
    source: "Ahmedabad",
    destination: "Goa",
    distanceKm: 1100,
  },
  bus: {
    id: "bus-tour",
    busNumber: "GJ-01-AB-9999",
    registrationNumber: "GJ01AB9999",
    busType: "LUXURY_COACH",
    climate: "AC",
    make: "Volvo",
    model: "9600",
    totalSeats: 30,
  },
  itinerary: [
    {
      id: "itin-1",
      sequence: 1,
      title: "Departure & Coastal Drive",
      place: "Ahmedabad to Mumbai",
      city: "Mumbai",
      dayNumber: 1,
      visitDate: new Date("2026-12-01T00:00:00Z"),
      arrivalTime: "18:00",
      departureTime: "06:00",
      overnight: true,
      notes: "Dinner stop at highway resort",
      kind: "TRAVEL",
    },
  ],
  prices: [
    {
      id: "price-1",
      label: "Standard Package",
      amount: "15000.00",
      amountType: "FIXED",
    },
  ],
};

mock.module("../src/config/prisma.js", () => ({
  prisma: {
    booking: {
      findUnique: async ({ where }: { where: { pnr: string } }) => {
        if (where.pnr === "TRAOS-9988") return mockBooking;
        return null;
      },
    },
    branch: {
      findUnique: async () => mockBooking.branch,
    },
    trip: {
      findFirst: async ({ where }: { where: { OR: Array<{ tripCode?: string; id?: string }> } }) => {
        const query = where.OR[0]?.tripCode || where.OR[1]?.id;
        if (query === "TOUR-GOA-01" || query === "trip-tour-1") return mockTrip;
        return null;
      },
    },
  },
}));

test("public ticket and trip routes respond properly", async () => {
  const { app } = await import("../src/app.js");
  const http = await import("node:http");

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as { port: number };
  const origin = `http://127.0.0.1:${address.port}`;

  try {
    // Test Ticket by valid PNR (with pub- prefix)
    const ticketRes = await fetch(`${origin}/api/public/tickets/pub-TRAOS-9988`);
    expect(ticketRes.status).toBe(200);
    const ticketJson = (await ticketRes.json()) as {
      success: boolean;
      data: {
        id: string;
        pnr: string;
        totalAmount: string;
        passengers: { phone: string; email: string | null }[];
      };
    };
    expect(ticketJson.success).toBe(true);
    expect(ticketJson.data.pnr).toBe("TRAOS-9988");
    expect(ticketJson.data.id).toBe("pub-TRAOS-9988");
    expect(ticketJson.data.totalAmount).toBe("1260.00");
    // Verify PII is masked
    expect(ticketJson.data.passengers[0].phone).toContain("••••");
    if (ticketJson.data.passengers[0].email) {
      expect(ticketJson.data.passengers[0].email).toContain("•••@");
    }

    // Test Ticket by legacy PNR without pub- prefix
    const legacyTicketRes = await fetch(`${origin}/api/public/tickets/TRAOS-9988`);
    expect(legacyTicketRes.status).toBe(200);

    // Test Ticket by invalid PNR
    const invalidTicketRes = await fetch(`${origin}/api/public/tickets/NONEXISTENT`);
    expect(invalidTicketRes.status).toBe(404);

    // Test Trip by valid Trip Code (with pub- prefix)
    const tripRes = await fetch(`${origin}/api/public/trips/pub-TOUR-GOA-01`);
    expect(tripRes.status).toBe(200);
    const tripJson = (await tripRes.json()) as {
      success: boolean;
      data: { id: string; tripCode: string; durationDays: number };
    };
    expect(tripJson.success).toBe(true);
    expect(tripJson.data.tripCode).toBe("TOUR-GOA-01");
    expect(tripJson.data.id).toBe("pub-TOUR-GOA-01");
    expect(tripJson.data.durationDays).toBe(5);

    // Test Trip by legacy Trip Code without pub- prefix
    const legacyTripRes = await fetch(`${origin}/api/public/trips/TOUR-GOA-01`);
    expect(legacyTripRes.status).toBe(200);

    // Test Trip by invalid code
    const invalidTripRes = await fetch(`${origin}/api/public/trips/UNKNOWN-TRIP`);
    expect(invalidTripRes.status).toBe(404);
  } finally {
    server.close();
  }
});
