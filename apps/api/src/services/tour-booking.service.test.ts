import { beforeEach, describe, expect, mock, test } from "bun:test";
import {
  createTicketDocument,
  renderTicketMarkup,
  renderTicketPrintDocument,
} from "@traos/shared/ticket";

type Hold = {
  tripId: string;
  heldById: string;
  token: string;
  quantity: number;
  expiresAt: Date;
};
type Booking = {
  id: string;
  tripId: string;
  agencyId: string;
  branchId: string;
  status: string;
  idempotencyKey: string;
  passengers: unknown[];
  baseFare: number;
  tourCategoryLabel: string | null;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  discountAmount: number;
};
let gstRate = 0;
const state: { holds: Hold[]; bookings: Booking[]; serial: Promise<void> } = {
  holds: [],
  bookings: [],
  serial: Promise.resolve(),
};
const trip = {
  id: "tour-1",
  type: "TOUR",
  agencyId: "agency-1",
  branchId: "branch-1",
  branchIds: ["branch-1", "branch-2"],
  status: "SCHEDULED",
  departureTime: new Date("2099-06-01T04:00:00Z"),
  capacity: 2 as number | null,
  fare: 100,
  prices: [] as {
    id: string;
    kind: string;
    busType: string | null;
    seatType: string | null;
    berthType?: string | null;
    amount: number;
    amountType: string;
    audience: string | null;
    label: string;
  }[],
  route: { source: "Delhi", destination: "Jaipur" },
  itinerary: [],
  branch: { status: "ACTIVE" },
  agency: {
    status: "ACTIVE",
    maxDiscountType: "PERCENTAGE",
    maxDiscountValue: 20,
    discountEnabled: true,
  },
};
const client = {
  billingJob: { upsert: async (input: unknown) => input },
  $queryRaw: async () => [],
  trip: { findUnique: async () => trip },
  tourHold: {
    aggregate: async ({
      where,
    }: {
      where: { tripId: string; token?: { not: string } };
    }) => ({
      _sum: {
        quantity: state.holds
          .filter(
            (h) =>
              h.tripId === where.tripId &&
              h.token !== where.token?.not &&
              h.expiresAt > new Date(),
          )
          .reduce((n, h) => n + h.quantity, 0),
      },
    }),
    findUnique: async ({ where }: { where: { token: string } }) =>
      state.holds.find((h) => h.token === where.token) ?? null,
    upsert: async ({
      where,
      create,
      update,
    }: {
      where: { token: string };
      create: Hold;
      update: Partial<Hold>;
    }) => {
      const found = state.holds.find((h) => h.token === where.token);
      if (found) Object.assign(found, update);
      else state.holds.push(create);
      return found ?? create;
    },
    delete: async ({ where }: { where: { token: string } }) => {
      state.holds = state.holds.filter((h) => h.token !== where.token);
    },
    deleteMany: async ({
      where,
    }: {
      where: { token: string; heldById: string };
    }) => {
      state.holds = state.holds.filter(
        (h) => h.token !== where.token || h.heldById !== where.heldById,
      );
    },
  },
  bookingPassenger: {
    count: async () =>
      state.bookings
        .filter((b) => b.status === "CONFIRMED")
        .reduce((n, b) => n + b.passengers.length, 0),
  },
  booking: {
    create: async ({
      data,
    }: {
      data: {
        tripId: string;
        agencyId: string;
        branchId: string;
        idempotencyKey: string;
        passengers: { create: unknown[] };
        baseFare: number;
        tourCategoryLabel: string | null;
        taxRate: number;
        taxAmount: number;
        totalAmount: number;
        discountAmount: number;
      };
    }) => {
      const record = {
        id: `booking-${state.bookings.length + 1}`,
        tripId: data.tripId,
        agencyId: data.agencyId,
        branchId: data.branchId,
        status: "CONFIRMED",
        idempotencyKey: data.idempotencyKey,
        passengers: data.passengers.create,
        baseFare: data.baseFare,
        tourCategoryLabel: data.tourCategoryLabel,
        taxRate: data.taxRate,
        taxAmount: data.taxAmount,
        totalAmount: data.totalAmount,
        discountAmount: data.discountAmount,
      };
      state.bookings.push(record);
      return record;
    },
  },
  paymentRecord: { create: async () => ({}) },
  financeLedger: { create: async () => ({}) },
  agentCommission: { create: async () => ({}) },
  auditLog: { create: async () => ({}) },
};
const prisma = {
  trip: { findUnique: async () => trip },
  financeSettings: {
    findUnique: async () => ({ gstRate, gstAfterDiscount: true }),
  },
  tourHold: client.tourHold,
  booking: {
    ...client.booking,
    findUnique: async ({ where }: { where: { idempotencyKey: string } }) =>
      state.bookings.find((b) => b.idempotencyKey === where.idempotencyKey) ??
      null,
  },
  bookingPassenger: client.bookingPassenger,
  $transaction: async <T>(work: (tx: typeof client) => Promise<T>) => {
    let unlock!: () => void;
    const gate = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    const previous = state.serial;
    state.serial = previous.then(() => gate);
    await previous;
    try {
      return await work(client);
    } finally {
      unlock();
    }
  },
};
mock.module("../config/prisma.js", () => ({ prisma }));
mock.module("./stage4.service.js", () => ({
  sendBookingNotifications: async () => undefined,
}));
const service = await import("./tour-booking.service.js");
const agent = {
  userId: "agent-1",
  role: "AGENT",
  agencyId: "agency-1",
  branchId: "branch-1",
  permissions: ["booking:create"],
} as Parameters<typeof service.hold>[0];
beforeEach(() => {
  trip.capacity = 2;
  trip.prices = [];
  trip.agency.maxDiscountValue = 20;
  trip.agency.discountEnabled = true;
  gstRate = 0;
  state.holds = [];
  state.bookings = [];
  state.serial = Promise.resolve();
});

describe("whole-tour booking", () => {
  test("booking agents cannot bypass a disabled agency discount allowance", async () => {
    trip.agency.maxDiscountValue = 0;
    trip.agency.discountEnabled = false;
    const held = await service.hold(agent, { tripId: trip.id, quantity: 1 });
    const passengers = [
      {
        firstName: "Riya",
        lastName: "Shah",
        age: 30,
        gender: "Female",
        phone: "9876543210",
      },
    ];
    await expect(
      service.confirm(agent, {
        tripId: trip.id,
        holdToken: held.holdToken,
        idempotencyKey: "too-large-discount",
        discountType: "FIXED",
        discountValue: 101,
        passengers,
      }),
    ).rejects.toMatchObject({ code: "DISCOUNT_CAP_EXCEEDED" });
    await expect(
      service.confirm(agent, {
        tripId: trip.id,
        holdToken: held.holdToken,
        idempotencyKey: "direct-discount",
        discountType: "PERCENTAGE",
        discountValue: 10,
        passengers,
      }),
    ).rejects.toMatchObject({ code: "DISCOUNT_CAP_EXCEEDED" });
  });
  test("two branches book the same tour reference and share capacity", async () => {
    const secondBranch = { ...agent, userId: "agent-2", branchId: "branch-2" };
    const firstHold = await service.hold(agent, {
      tripId: trip.id,
      quantity: 1,
    });
    const secondHold = await service.hold(secondBranch, {
      tripId: trip.id,
      quantity: 1,
    });
    const passenger = {
      firstName: "Riya",
      lastName: "Shah",
      age: 30,
      gender: "Female",
      phone: "9876543210",
    };
    const first = await service.confirm(agent, {
      tripId: trip.id,
      holdToken: firstHold.holdToken,
      idempotencyKey: "branch-one",
      passengers: [passenger],
    });
    const second = await service.confirm(secondBranch, {
      tripId: trip.id,
      holdToken: secondHold.holdToken,
      idempotencyKey: "branch-two",
      passengers: [passenger],
    });
    expect(first.tripId).toBe(second.tripId);
    expect(first.branchId).toBe("branch-1");
    expect(second.branchId).toBe("branch-2");
    expect(
      (await service.availability(secondBranch, trip.id)).availablePlaces,
    ).toBe(0);
  });
  test("category fare and configured discounts are calculated on the server", async () => {
    trip.prices = [
      {
        id: "ac-sleeper",
        kind: "PRICE",
        busType: "AC",
        seatType: "SLEEPER",
        amount: 200,
        amountType: "FIXED",
        audience: null,
        label: "AC — Sleeper",
      },
      {
        id: "couple",
        kind: "DISCOUNT",
        busType: null,
        seatType: null,
        amount: 10,
        amountType: "PERCENTAGE",
        audience: "COUPLE",
        label: "Couple discount",
      },
      {
        id: "child",
        kind: "DISCOUNT",
        busType: null,
        seatType: null,
        amount: 25,
        amountType: "FIXED",
        audience: "CHILD",
        label: "Children discount",
      },
    ];
    const held = await service.hold(agent, { tripId: trip.id, quantity: 2 });
    const passengers = [
      {
        firstName: "Adult",
        lastName: "One",
        age: 30,
        gender: "Female",
        phone: "9876543210",
      },
      {
        firstName: "Child",
        lastName: "Two",
        age: 10,
        gender: "Male",
        phone: "9876543210",
      },
    ];
    await expect(
      service.confirm(agent, {
        tripId: trip.id,
        holdToken: held.holdToken,
        idempotencyKey: "bad-category",
        categoryPriceId: "forged",
        passengers,
      }),
    ).rejects.toMatchObject({ code: "INVALID_TOUR_CATEGORY" });
    const booking = await service.confirm(agent, {
      tripId: trip.id,
      holdToken: held.holdToken,
      idempotencyKey: "priced",
      categoryPriceId: "ac-sleeper",
      discountType: "PERCENTAGE",
      discountValue: 10,
      passengers,
    });
    expect(booking).toMatchObject({ discountAmount: 80.5, totalAmount: 319.5 });
  });
  test("named custom discount applies to every traveller", async () => {
    trip.prices = [
      {
        id: "standard",
        kind: "PRICE",
        busType: "AC",
        seatType: "SEATER",
        amount: 100,
        amountType: "FIXED",
        audience: null,
        label: "AC · Seater",
      },
      {
        id: "festival",
        kind: "DISCOUNT",
        busType: null,
        seatType: null,
        amount: 10,
        amountType: "PERCENTAGE",
        audience: "CUSTOM",
        label: "Festival discount",
      },
    ];
    const held = await service.hold(agent, { tripId: trip.id, quantity: 2 });
    const passengers = [
      {
        firstName: "Asha",
        lastName: "One",
        age: 30,
        gender: "Female",
        phone: "9876543210",
      },
      {
        firstName: "Ravi",
        lastName: "Two",
        age: 31,
        gender: "Male",
        phone: "9876543210",
      },
    ];
    const booking = await service.confirm(agent, {
      tripId: trip.id,
      holdToken: held.holdToken,
      idempotencyKey: "custom-discount",
      categoryPriceId: "standard",
      passengers,
    });
    expect(booking).toMatchObject({
      baseFare: 200,
      discountAmount: 20,
      totalAmount: 180,
    });
  });
  test("lower and upper berth categories charge their own saved prices", async () => {
    trip.prices = [
      {
        id: "lower",
        kind: "PRICE",
        busType: "AC",
        seatType: "SLEEPER",
        berthType: "LOWER",
        amount: 150,
        amountType: "FIXED",
        audience: null,
        label: "AC · Sleeper · Lower berth",
      },
      {
        id: "upper",
        kind: "PRICE",
        busType: "AC",
        seatType: "SLEEPER",
        berthType: "UPPER",
        amount: 120,
        amountType: "FIXED",
        audience: null,
        label: "AC · Sleeper · Upper berth",
      },
    ];
    const passenger = {
      firstName: "Riya",
      lastName: "Shah",
      age: 30,
      gender: "Female",
      phone: "9876543210",
    };
    const lowerHold = await service.hold(agent, {
      tripId: trip.id,
      quantity: 1,
    });
    const lower = await service.confirm(agent, {
      tripId: trip.id,
      holdToken: lowerHold.holdToken,
      idempotencyKey: "lower-berth",
      categoryPriceId: "lower",
      passengers: [passenger],
    });
    const upperHold = await service.hold(agent, {
      tripId: trip.id,
      quantity: 1,
    });
    const upper = await service.confirm(agent, {
      tripId: trip.id,
      holdToken: upperHold.holdToken,
      idempotencyKey: "upper-berth",
      categoryPriceId: "upper",
      passengers: [passenger],
    });
    expect(Number(lower.totalAmount)).toBe(150);
    expect(Number(upper.totalAmount)).toBe(120);
  });
  test("mixed tour categories charge each traveller's selected fare", async () => {
    trip.prices = [
      {
        id: "seater",
        kind: "PRICE",
        busType: "AC",
        seatType: "SEATER",
        amount: 100,
        amountType: "FIXED",
        audience: null,
        label: "AC · Seater",
      },
      {
        id: "sleeper",
        kind: "PRICE",
        busType: "AC",
        seatType: "SLEEPER",
        amount: 200,
        amountType: "FIXED",
        audience: null,
        label: "AC · Sleeper",
      },
    ];
    const held = await service.hold(agent, { tripId: trip.id, quantity: 2 });
    const passengers = [
      {
        firstName: "Riya",
        lastName: "Shah",
        age: 30,
        gender: "Female",
        phone: "9876543210",
        categoryPriceId: "seater",
      },
      {
        firstName: "Aman",
        lastName: "Shah",
        age: 31,
        gender: "Male",
        phone: "9876543210",
        categoryPriceId: "sleeper",
      },
    ];
    await expect(
      service.confirm(agent, {
        tripId: trip.id,
        holdToken: held.holdToken,
        idempotencyKey: "mixed-forged",
        passengers: [
          { ...passengers[0], categoryPriceId: "forged" },
          passengers[1],
        ],
      }),
    ).rejects.toMatchObject({ code: "INVALID_TOUR_CATEGORY" });
    const booking = await service.confirm(agent, {
      tripId: trip.id,
      holdToken: held.holdToken,
      idempotencyKey: "mixed-fares",
      passengers,
    });
    expect(Number(booking.baseFare)).toBe(300);
    expect(Number(booking.totalAmount)).toBe(300);
    expect(booking.tourCategoryLabel).toBe("Mixed categories");
    expect(booking.passengers).toMatchObject([
      { tourCategoryLabel: "AC · Seater", tourCategoryFare: 100 },
      { tourCategoryLabel: "AC · Sleeper", tourCategoryFare: 200 },
    ]);
  });
  test("GST is recorded only when selected for a tour booking", async () => {
    gstRate = 5;
    const passenger = {
      firstName: "Riya",
      lastName: "Shah",
      age: 30,
      gender: "Female",
      phone: "9876543210",
    };
    const untaxedHold = await service.hold(agent, {
      tripId: trip.id,
      quantity: 1,
    });
    const untaxed = await service.confirm(agent, {
      tripId: trip.id,
      holdToken: untaxedHold.holdToken,
      idempotencyKey: "untaxed",
      passengers: [passenger],
    });
    expect(untaxed).toMatchObject({
      taxRate: 0,
      taxAmount: 0,
      totalAmount: 100,
    });
    const taxedHold = await service.hold(agent, {
      tripId: trip.id,
      quantity: 1,
    });
    const taxed = await service.confirm(
      { ...agent, permissions: [...agent.permissions, "finance:payment"] },
      {
        tripId: trip.id,
        holdToken: taxedHold.holdToken,
        idempotencyKey: "taxed",
        applyGst: true,
        passengers: [passenger],
        initialPayment: { mode: "FULL", method: "CASH" },
      },
    );
    expect(taxed).toMatchObject({ taxRate: 5, taxAmount: 5, totalAmount: 105 });
  });
  test("an optional tour discount reduces the fare and GST taxable amount", async () => {
    gstRate = 5;
    const held = await service.hold(agent, { tripId: trip.id, quantity: 1 });
    const booking = await service.confirm(agent, {
      tripId: trip.id,
      holdToken: held.holdToken,
      idempotencyKey: "discounted",
      applyGst: true,
      discountType: "PERCENTAGE",
      discountValue: 10,
      passengers: [
        {
          firstName: "Riya",
          lastName: "Shah",
          age: 30,
          gender: "Female",
          phone: "9876543210",
        },
      ],
    });
    expect(booking).toMatchObject({
      discountAmount: 10,
      taxAmount: 4.5,
      totalAmount: 94.5,
    });
  });
  test("tours with no fixed capacity accept holds and confirmation", async () => {
    trip.capacity = null;
    expect(
      (await service.availability(agent, trip.id)).availablePlaces,
    ).toBeNull();
    const held = await service.hold(agent, { tripId: trip.id, quantity: 3 });
    const booking = await service.confirm(agent, {
      tripId: trip.id,
      holdToken: held.holdToken,
      idempotencyKey: "uncapped",
      passengers: Array.from({ length: 3 }, (_, index) => ({
        firstName: `Traveller ${index}`,
        lastName: "Shah",
        age: 30,
        gender: "Female",
        phone: "9876543210",
      })),
    });
    expect(booking.passengers).toHaveLength(3);
    expect(
      (await service.availability(agent, trip.id)).availablePlaces,
    ).toBeNull();
  });
  test("confirmation document shows itinerary and travellers without seats", () => {
    const document = createTicketDocument({
      pnr: "TOUR123",
      status: "CONFIRMED",
      currency: "INR",
      baseFare: 200,
      discountAmount: 10,
      taxAmount: 4.5,
      totalAmount: 194.5,
      passengers: [{ firstName: "Riya", lastName: "Shah", seatName: null }],
      trip: {
        type: "TOUR",
        tripCode: "T1",
        travelDate: "2099-06-01",
        departureTime: "2099-06-01T04:00:00Z",
        arrivalTime: "2099-06-03T04:00:00Z",
        route: { source: "Delhi", destination: "Jaipur" },
        bus: null,
        itinerary: [
          {
            place: "Jaipur",
            arrivalTime: "2099-06-01T10:00:00Z",
            departureTime: "2099-06-02T10:00:00Z",
            notes: "Overnight",
          },
        ],
      },
    });
    const html = renderTicketMarkup(document);
    expect(html).toContain("Tour package confirmation");
    expect(html).toContain("Jaipur");
    expect(html).toContain("Riya Shah");
    expect(html).toContain('<table class="tour-ticket-travelers');
    expect(html).toContain('<th scope="col">Phone</th>');
    expect(html).not.toContain('<th scope="col">Seat</th>');
    expect(html).toContain("Discount");
    expect(html).toContain("INR 10.00");
    expect(html).not.toContain("SEAT");
    const printable = renderTicketPrintDocument(document, "standard");
    expect(printable).toContain(".tour-ticket-brand{display:flex");
    expect(printable).toContain(".tour-ticket-empty-plan{display:grid");
    expect(printable).toContain('<table class="tour-ticket-travelers');
    expect(printable).not.toContain("@media print{.tour-ticket");
  });
  test("only one of two concurrent holds can take the final places", async () => {
    const outcomes = await Promise.allSettled([
      service.hold(agent, { tripId: trip.id, quantity: 2 }),
      service.hold(agent, { tripId: trip.id, quantity: 2 }),
    ]);
    expect(outcomes.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(outcomes.filter((x) => x.status === "rejected")).toHaveLength(1);
    expect((await service.availability(agent, trip.id)).availablePlaces).toBe(
      0,
    );
  });
  test("confirms held travellers once and releases capacity on cancellation", async () => {
    const held = await service.hold(agent, { tripId: trip.id, quantity: 2 });
    const request = {
      tripId: trip.id,
      holdToken: held.holdToken,
      idempotencyKey: "once",
      passengers: [
        {
          firstName: "Riya",
          lastName: "Shah",
          age: 30,
          gender: "Female",
          phone: "9876543210",
        },
        {
          firstName: "Aman",
          lastName: "Shah",
          age: 32,
          gender: "Male",
          phone: "9876543211",
        },
      ],
    };
    const booking = await service.confirm(agent, request);
    expect(booking.passengers).toHaveLength(2);
    expect((await service.confirm(agent, request)).id).toBe(booking.id);
    expect((await service.availability(agent, trip.id)).availablePlaces).toBe(
      0,
    );
    state.bookings[0].status = "CANCELLED";
    expect((await service.availability(agent, trip.id)).availablePlaces).toBe(
      2,
    );
  });
  test("expired holds cannot be confirmed", async () => {
    const held = await service.hold(agent, { tripId: trip.id, quantity: 1 });
    state.holds[0].expiresAt = new Date(0);
    await expect(
      service.confirm(agent, {
        tripId: trip.id,
        holdToken: held.holdToken,
        idempotencyKey: "expired",
        passengers: [
          {
            firstName: "Riya",
            lastName: "Shah",
            age: 30,
            gender: "Female",
            phone: "9876543210",
          },
        ],
      }),
    ).rejects.toMatchObject({ code: "HOLD_EXPIRED" });
  });
});
