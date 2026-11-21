export type TicketFormat = "standard" | "ticket" | "thermal";
type Amount = number | string | { toString(): string };
export type TicketSource = {
  pnr: string;
  status: string;
  createdAt?: string | Date;
  currency: string;
  baseFare: Amount;
  discountAmount: Amount;
  taxAmount?: Amount;
  totalAmount: Amount;
  cancellationFee?: Amount;
  agency?: {
    name: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    logoUrl?: string | null;
    brandColor?: string | null;
  };
  passengers: {
    firstName: string;
    lastName: string;
    seatName?: string | null;
    age?: number;
    gender?: string;
    phone?: string | null;
  }[];
  trip: {
    status?: string;
    type?: "TRANSPORT" | "TOUR";
    itinerary?: {
      place?: string | null;
      title?: string | null;
      kind?: string;
      dayNumber?: number | null;
      visitDate?: string | Date | null;
      arrivalTime?: string | Date | null;
      departureTime?: string | Date | null;
      overnight?: string | null;
      notes?: string | null;
    }[];
    tripCode: string;
    travelDate: string | Date;
    returnDate?: string | Date | null;
    departureTime?: string | Date | null;
    arrivalTime?: string | Date | null;
    route: { name?: string; source: string; destination: string };
    bus?: {
      busNumber: string;
      registrationNumber?: string | null;
      busType?: string;
      operatorName?: string | null;
    } | null;
  };
  boardingStop?: {
    name: string;
    city?: string | null;
    address?: string | null;
    estimatedMinutesFromOrigin?: number | null;
  } | null;
  dropOffStop?: {
    name: string;
    city?: string | null;
    address?: string | null;
    estimatedMinutesFromOrigin?: number | null;
  } | null;
  payments?: { amount: Amount }[];
  refunds?: { amount: Amount }[];
};
export type TicketDocument = ReturnType<typeof createTicketDocument>;
export const ticketFormats: Record<
  TicketFormat,
  {
    label: string;
    description: string;
    widthMm: number;
    heightMm: number;
    marginMm: number;
  }
> = {
  standard: {
    label: "Standard A4",
    description: "Full-size ticket with complete journey and fare details.",
    widthMm: 210,
    heightMm: 297,
    marginMm: 12,
  },
  ticket: {
    label: "Compact ticket",
    description: "Landscape A5 ticket for a compact boarding pass.",
    widthMm: 210,
    heightMm: 148,
    marginMm: 7,
  },
  thermal: {
    label: "Thermal receipt",
    description: "80 mm receipt with a clean, ink-friendly layout.",
    widthMm: 80,
    heightMm: 297,
    marginMm: 4,
  },
};
export function escapeTicketHtml(value: unknown) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
}
export function safeHttpUrl(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
const amount = (value?: Amount) => {
  const number = Number(value?.toString() ?? 0);
  return Number.isFinite(number) ? number : 0;
};
const dateString = (value?: Date | string | null) =>
  value ? new Date(value).toISOString() : undefined;
function tourDay(start: string, visit?: string | null) {
  if (!visit) return 1;
  const day = (value: string) => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(value));
    const number = (type: string) =>
      Number(parts.find((part) => part.type === type)?.value ?? 0);
    return Date.UTC(number("year"), number("month") - 1, number("day"));
  };
  return Math.max(1, Math.round((day(visit) - day(start)) / 86400000) + 1);
}
export function createTicketDocument(source: TicketSource) {
  const offsetTime = (offset?: number | null) =>
    offset == null
      ? undefined
      : new Date(
          new Date(source.trip.departureTime ?? source.trip.travelDate).getTime() + offset * 60_000,
        ).toISOString();
  return {
    pnr: source.pnr,
    status: source.status === "CANCELLED" || source.trip.status === "CANCELLED" ? "CANCELLED" : source.status,
    issuedAt: dateString(source.createdAt),
    currency: source.currency,
    agency: {
      name:
        source.agency?.name ?? source.trip.bus?.operatorName ?? "DigolTech",
      email: source.agency?.email,
      phone: source.agency?.phone,
      address: [
        source.agency?.address,
        source.agency?.city,
        source.agency?.state,
      ]
        .filter(Boolean)
        .join(", "),
      logoUrl: safeHttpUrl(source.agency?.logoUrl),
      brandColor: /^#[0-9a-f]{6}$/i.test(source.agency?.brandColor ?? "")
        ? source.agency!.brandColor!
        : "#c62828",
    },
    journey: {
      ...source.trip.route,
      ...source.trip.bus,
      type: source.trip.type ?? "TRANSPORT",
      itinerary: (source.trip.itinerary ?? []).map((stop) => ({
        ...stop,
        arrivalTime: dateString(stop.arrivalTime),
        departureTime: dateString(stop.departureTime),
      })),
      tripCode: source.trip.tripCode,
      travelDate: dateString(source.trip.travelDate)!,
      returnDate: dateString(source.trip.returnDate),
      departureTime: dateString(source.trip.departureTime ?? source.trip.travelDate)!,
      arrivalTime: dateString(source.trip.arrivalTime),
    },
    boarding: {
      name: source.boardingStop?.name ?? source.trip.route.source,
      city: source.boardingStop?.city,
      address: source.boardingStop?.address,
      time: offsetTime(source.boardingStop?.estimatedMinutesFromOrigin),
    },
    dropOff: {
      name: source.dropOffStop?.name ?? source.trip.route.destination,
      city: source.dropOffStop?.city,
      address: source.dropOffStop?.address,
      time: offsetTime(source.dropOffStop?.estimatedMinutesFromOrigin),
    },
    passengers: source.passengers.map((p) => ({
      name: `${p.firstName} ${p.lastName}`.trim(),
      seat: p.seatName ?? undefined,
      age: p.age,
      gender: p.gender,
      phone: p.phone,
    })),
    fare: {
      base: amount(source.baseFare),
      discount: amount(source.discountAmount),
      tax: amount(source.taxAmount),
      total: amount(source.totalAmount),
      paid: source.payments
        ? source.payments.reduce((sum, p) => sum + amount(p.amount), 0)
        : undefined,
      refunded: source.refunds
        ? source.refunds.reduce((sum, p) => sum + amount(p.amount), 0)
        : undefined,
      cancellationFee: amount(source.cancellationFee),
    },
  };
}
export function ticketMoney(
  ticket: TicketDocument,
  value: number,
  locale = "en-IN",
) {
  return `${ticket.currency} ${(value === 0 ? 0 : value).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
export function ticketDate(
  value: string | undefined,
  locale = "en-IN",
  time = false,
) {
  if (!value) return "—";
  return new Date(value).toLocaleString(
    locale,
    time
      ? {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Kolkata",
        }
      : { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" },
  );
}
function ticketArrival(
  value: string | undefined,
  locale = "en-IN",
  translate: (key: string) => string = (key) => key,
) {
  return value
    ? `${ticketDate(value, locale, true)} IST`
    : translate("Arrival time to be confirmed");
}
export function renderTicketText(ticket: TicketDocument) {
  const j = ticket.journey;
  const money = (v: number) => ticketMoney(ticket, v);
  return [
    `${ticket.agency.name} — ${ticket.status === "CANCELLED" ? "Booking cancelled" : ticket.journey.type === "TOUR" ? "Tour confirmation" : "Bus e-ticket"}`,
    `PNR: ${ticket.pnr} · Status: ${ticket.status}`,
    `${j.source} → ${j.destination}`,
    `Travel date: ${ticketDate(j.travelDate)}`,
    ...(j.type === "TOUR" ? [`Tour dates: ${ticketDate(j.travelDate)}${j.returnDate ? ` – ${ticketDate(j.returnDate)}` : ""}`] : [`Departure: ${ticketDate(j.departureTime, "en-IN", true)} IST`, `Arrival: ${ticketArrival(j.arrivalTime)}`]),
    ...(j.type === "TOUR"
      ? []
      : [
          `Bus: ${j.busNumber}${j.registrationNumber ? ` (${j.registrationNumber})` : ""} · ${j.busType?.replaceAll("_", " ") ?? ""}`,
        ]),
    `Trip: ${j.tripCode}`,
    ...(j.type === "TOUR"
      ? j.itinerary.map(
          (stop, index) =>
            `Day ${stop.dayNumber ?? (stop.visitDate ? tourDay(j.travelDate, dateString(stop.visitDate)) : index + 1)} · ${stop.title || stop.place || stop.kind || "Schedule item"}${stop.visitDate ? ` · ${ticketDate(dateString(stop.visitDate))}` : ""}${stop.arrivalTime ? ` · Arrive ${ticketDate(stop.arrivalTime, "en-IN", true)}` : ""}${stop.departureTime ? ` · Depart ${ticketDate(stop.departureTime, "en-IN", true)}` : ""}${stop.notes ? ` · ${stop.notes}` : ""}`,
        )
      : [
          `Boarding: ${ticket.boarding.name}${ticket.boarding.address ? `, ${ticket.boarding.address}` : ""}`,
          `Drop-off: ${ticket.dropOff.name}${ticket.dropOff.address ? `, ${ticket.dropOff.address}` : ""}`,
        ]),
    ...ticket.passengers.map(
      (p) =>
        `${p.name}${p.seat ? ` · Seat ${p.seat}` : ""}${p.age != null ? ` · Age ${p.age}` : ""}`,
    ),
    `Base fare: ${money(ticket.fare.base)} · Discount: ${money(ticket.fare.discount)} · Tax: ${money(ticket.fare.tax)}`,
    `Booking total: ${money(ticket.fare.total)}`,
    ...(ticket.fare.paid == null
      ? []
      : [`Payments recorded: ${money(ticket.fare.paid)}`]),
    ...(ticket.status === "CANCELLED"
      ? [
          `Cancellation fee: ${money(ticket.fare.cancellationFee)}`,
          `Refunds recorded: ${money(ticket.fare.refunded ?? 0)}`,
          "This cancelled ticket is not valid for travel. Contact the agency for refund assistance.",
        ]
      : [
          j.type === "TOUR"
            ? "Keep this confirmation and a valid ID for your tour."
            : "Present this PNR and a valid ID at boarding. Please arrive 20 minutes before your boarding time.",
        ]),
    `Agency support: ${[ticket.agency.phone, ticket.agency.email].filter(Boolean).join(" · ") || "Contact your booking agency"}`,
  ].join("\n");
}
export function renderTicketMarkup(
  ticket: TicketDocument,
  format: TicketFormat = "standard",
  locale = "en-IN",
  translate: (key: string) => string = (key) => key,
  dense = false,
  standalone = false,
) {
  if (ticket.journey.type === "TOUR") {
    const e = escapeTicketHtml;
    const j = ticket.journey;
    const dayLabel = e(translate("Day"));
    const arrivalLabel = e(translate("Arrive"));
    const departureLabel = e(translate("Depart"));
    const itinerary = j.itinerary.map((stop, index) => {
      const day = stop.dayNumber ?? (stop.visitDate ? tourDay(j.travelDate, dateString(stop.visitDate)) : index + 1);
      const times = [
        stop.arrivalTime ? arrivalLabel + " " + ticketDate(stop.arrivalTime, locale, true) : "",
        stop.departureTime ? departureLabel + " " + ticketDate(stop.departureTime, locale, true) : "",
      ].filter(Boolean).join(" · ");
      return [
        '<article class="tour-ticket-stop"><span class="tour-ticket-stop-day">' + dayLabel + " " + day + '</span>',
        '<div class="tour-ticket-stop-content"><strong>' + e(stop.title || stop.place || stop.kind || "Schedule item") + '</strong>',
        stop.place && stop.title ? '<span class="tour-ticket-muted">' + e(stop.place) + '</span>' : "",
        stop.visitDate ? '<span class="tour-ticket-stop-meta">' + e(ticketDate(dateString(stop.visitDate), locale)) + '</span>' : "",
        times ? '<span class="tour-ticket-stop-meta">' + e(times) + '</span>' : "",
        stop.overnight ? '<span class="tour-ticket-stop-meta">' + e(translate("Overnight")) + ": " + e(stop.overnight) + '</span>' : "",
        stop.notes ? '<p class="tour-ticket-stop-notes">' + e(stop.notes) + '</p>' : "",
        '</div><span class="tour-ticket-stop-kind">' + e(translate(stop.kind || "Stop")) + '</span></article>',
      ].join("");
    }).join("");
    const hasSeats = ticket.passengers.some((passenger) => Boolean(passenger.seat));
    const travelers = ticket.passengers.map((passenger, index) =>
      '<tr><td>' + String(index + 1).padStart(2, "0") + '</td><th scope="row">' + e(passenger.name) + '</th><td>' + (passenger.age == null ? "—" : e(String(passenger.age))) + '</td><td>' + e(passenger.gender || "—") + '</td><td>' + e(passenger.phone || "—") + '</td>' + (hasSeats ? '<td>' + e(passenger.seat || "—") + '</td>' : "") + '</tr>'
    ).join("");
    const travelerHead = ["#", "Traveller", "Age", "Gender", "Phone", ...(hasSeats ? ["Seat"] : [])]
      .map((heading) => '<th scope="col">' + e(translate(heading)) + '</th>').join("");
    const support = [ticket.agency.phone, ticket.agency.email].filter(Boolean).join(" · ");
    const cancelled = ticket.status === "CANCELLED";
    const dates = [
      '<div class="tour-ticket-date-item"><span class="tour-ticket-label">' + e(translate("Travel date")) + '</span><strong>' + e(ticketDate(j.travelDate, locale)) + '</strong>' + (j.departureTime && j.departureTime !== j.travelDate ? '<small class="tour-ticket-date-sub">' + e(ticketDate(j.departureTime, locale, true)) + ' IST</small>' : '') + '</div>',
      '<div class="tour-ticket-date-item"><span class="tour-ticket-label">' + e(translate("Return date")) + '</span><strong>' + e(j.returnDate ? ticketDate(j.returnDate, locale) : translate("Not set")) + '</strong></div>',
      '<div class="tour-ticket-date-item"><span class="tour-ticket-label">' + e(translate("Travellers")) + '</span><strong>' + ticket.passengers.length + " " + e(translate(ticket.passengers.length === 1 ? "traveller" : "travellers")) + '</strong></div>',
    ].join("");
    const vehicleInfo = [j.busNumber, j.registrationNumber, j.busType?.replaceAll("_", " "), j.operatorName].filter(Boolean).join(" · ");
    const logisticsSection =
      '<section class="tour-ticket-logistics">' +
        '<div class="tour-ticket-logistics-item"><span class="tour-ticket-label">' + e(translate("Boarding point")) + '</span><strong>' + e(ticket.boarding.name) + '</strong>' +
        (ticket.boarding.address ? '<span class="tour-ticket-muted">' + e(ticket.boarding.address) + '</span>' : '') +
        (ticket.boarding.time ? '<span class="tour-ticket-muted">' + e(ticketDate(ticket.boarding.time, locale, true)) + ' IST</span>' : '') +
        '</div>' +
        '<div class="tour-ticket-logistics-item"><span class="tour-ticket-label">' + e(translate("Drop-off point")) + '</span><strong>' + e(ticket.dropOff.name) + '</strong>' +
        (ticket.dropOff.address ? '<span class="tour-ticket-muted">' + e(ticket.dropOff.address) + '</span>' : '') +
        (ticket.dropOff.time ? '<span class="tour-ticket-muted">' + e(ticketDate(ticket.dropOff.time, locale, true)) + ' IST</span>' : '') +
        '</div>' +
        (vehicleInfo ? '<div class="tour-ticket-logistics-item"><span class="tour-ticket-label">' + e(translate("Vehicle / Service")) + '</span><strong>' + e(vehicleInfo) + '</strong></div>' : '') +
      '</section>';
    const itinerarySection = j.itinerary.length > 0
      ? '<section class="tour-ticket-section"><div class="tour-ticket-section-heading"><div><span class="tour-ticket-label">' + e(translate("YOUR TOUR PLAN")) + '</span><h3>' + e(translate("Itinerary")) + '</h3></div><span class="tour-ticket-section-count">' + j.itinerary.length + " " + e(translate(j.itinerary.length === 1 ? "stop" : "stops")) + '</span></div><div class="tour-ticket-stops">' + itinerary + '</div></section>'
      : '<section class="tour-ticket-empty-plan"><strong>' + e(translate("Tour itinerary")) + '</strong><span>' + e(translate("Your itinerary details will be shared by the tour operator.")) + '</span></section>';
    const checkmarkSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    const alertSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>';
    const printStyles = '<style>@media print{.tour-ticket{font-family:Arial,sans-serif;color:#102a36;border:1px solid #dce5e8;border-radius:12px;overflow:hidden;line-height:1.45}.tour-ticket-brand{display:flex;align-items:center;gap:12px;padding:16px 20px;background:#102a36;color:white;border-top:4px solid #c62828}.tour-ticket-logo,.tour-ticket-brand-mark{width:40px;height:40px;object-fit:contain}.tour-ticket-brand-name{display:grid;gap:3px}.tour-ticket-brand-name strong{font-size:16px}.tour-ticket-brand-name span,.tour-ticket-label{font-size:9px;letter-spacing:1px;text-transform:uppercase;color:#647780}.tour-ticket-brand-name span{color:#c4d4da}.tour-ticket-confirmed{margin-left:auto;padding:5px 10px;border-radius:20px;background:#dcfce7;color:#15803d;font-size:10px;font-weight:bold}.tour-ticket-confirmed.is-cancelled{background:#fee2e2;color:#991b1b}.tour-ticket-main{padding:18px 20px}.tour-ticket-reference{display:flex;justify-content:space-between;padding-bottom:12px;border-bottom:1px dashed #cbd5e1}.tour-ticket-reference>div{display:grid;gap:4px}.tour-ticket-reference>div>strong{font-size:18px}.tour-ticket-code{text-align:right}.tour-ticket-code>strong{font-size:13px!important}.tour-ticket-route{display:flex;align-items:center;justify-content:space-between;padding:14px 0;border-bottom:1px solid #f1f5f9}.tour-ticket-route-stop{display:grid;gap:3px;min-width:0}.tour-ticket-city{font-size:19px;font-weight:700;color:#0f172a;overflow-wrap:anywhere}.tour-ticket-route-arrow{font-size:18px;color:#94a3b8;font-weight:300;padding:0 12px;flex-shrink:0}.tour-ticket-route-destination{text-align:right}.tour-ticket-dates{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;margin-top:12px}.tour-ticket-date-item{display:grid;gap:3px;padding:10px 12px}.tour-ticket-date-item+div{border-left:1px solid #e2e8f0}.tour-ticket-date-item strong{font-size:13px;color:#0f172a}.tour-ticket-date-sub{font-size:10px;color:#64748b}.tour-ticket-logistics{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin-top:10px}.tour-ticket-logistics-item{display:grid;gap:2px}.tour-ticket-logistics-item strong{font-size:12px;color:#0f172a}.tour-ticket-logistics-item .tour-ticket-muted{font-size:10px;color:#64748b}.tour-ticket-section{margin-top:16px}.tour-ticket-section-heading{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:8px}.tour-ticket-section-heading h3{margin:3px 0 0;font-size:15px}.tour-ticket-stops,.tour-ticket-travelers{display:grid;gap:6px}.tour-ticket-stop{display:grid;grid-template-columns:55px 1fr auto;gap:8px;padding:9px;border:1px solid #e2e8f0;border-radius:8px;break-inside:avoid}.tour-ticket-stop-day{padding:4px;background:#fee2e2;color:#991b1b;text-align:center;font-size:10px;font-weight:bold;border-radius:4px}.tour-ticket-stop-content{display:grid;gap:3px}.tour-ticket-stop-meta,.tour-ticket-muted,.tour-ticket-stop-kind{font-size:10px;color:#64748b}.tour-ticket-stop-notes{font-size:10px}.tour-ticket-total{display:flex;justify-content:space-between;align-items:center;margin-top:14px;padding:12px 14px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc}.tour-ticket-total>div:first-child{display:grid;gap:2px}.tour-ticket-total>div:first-child>strong{font-size:20px;font-weight:700;color:#0f172a}.tour-ticket-total-breakdown{font-size:10px;color:#64748b;text-align:right}.tour-ticket-notice{display:flex;gap:8px;align-items:center;margin-top:10px;padding:9px 12px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;color:#166534}.tour-ticket-notice.is-cancelled{background:#fef2f2;border-color:#fecaca;color:#991b1b}.tour-ticket-notice-mark{display:inline-flex;align-items:center;justify-content:center;flex:0 0 20px;width:20px;height:20px;border-radius:50%;background:#dcfce7;color:#15803d}.tour-ticket-notice.is-cancelled .tour-ticket-notice-mark{background:#fee2e2;color:#b91c1c}.tour-ticket-notice p{margin:0;font-size:10px;font-weight:500}.tour-ticket-footer{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 20px;background:#f8fafc;border-top:1px solid #e2e8f0}.tour-ticket-footer>div:first-child{display:grid;gap:2px}.tour-ticket-footer>div:first-child strong{font-size:11px;color:#0f172a}.tour-ticket-footer>div:first-child small{font-size:9px;color:#64748b}.tour-ticket-footer-issued{text-align:right}.tour-ticket-footer-issued small{font-size:9px;color:#64748b}}</style>';
    // The preview uses the app stylesheet. Standalone HTML and PDF capture
    // need these same ticket rules in screen mode as well as print mode.
    const travelerTableStyles = '<style>.tour-ticket-travelers{display:table;width:100%;table-layout:fixed;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;font-size:11px}.tour-ticket-travelers th,.tour-ticket-travelers td{padding:9px 8px;text-align:left;vertical-align:top;overflow-wrap:anywhere}.tour-ticket-travelers thead th{background:#f8fafc;color:#475569;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1px solid #e2e8f0}.tour-ticket-travelers tbody th{font-weight:600;color:#0f172a}.tour-ticket-travelers tbody td{color:#334155}.tour-ticket-travelers tbody tr+tr>*{border-top:1px solid #f1f5f9}.tour-ticket-travelers tbody tr:nth-child(even){background:#fafcfc}.tour-ticket-travelers tr>:nth-child(1){width:7%}.tour-ticket-travelers tr>:nth-child(2){width:31%}.tour-ticket-travelers tr>:nth-child(3){width:10%}.tour-ticket-travelers tr>:nth-child(4){width:17%}.tour-ticket-travelers tr>:nth-child(5){width:35%}.tour-ticket-travelers.has-seats tr>:nth-child(2){width:27%}.tour-ticket-travelers.has-seats tr>:nth-child(3){width:9%}.tour-ticket-travelers.has-seats tr>:nth-child(4){width:14%}.tour-ticket-travelers.has-seats tr>:nth-child(5){width:31%}.tour-ticket-travelers.has-seats tr>:nth-child(6){width:12%}@media(max-width:480px){.tour-ticket-travelers{font-size:9px}.tour-ticket-travelers th,.tour-ticket-travelers td{padding:6px 3px}.tour-ticket-travelers thead th{font-size:8px}}</style>';
    const ticketStyles = (standalone
      ? printStyles.replace("@media print{", "").replace(/}<\/style>$/, "</style>") +
        '<style>.tour-ticket-brand-mark{display:inline-flex;align-items:center;justify-content:center;flex:0 0 40px;width:40px;height:40px;border-radius:8px;color:white;font-size:18px;font-weight:800}.tour-ticket-empty-plan{display:grid;gap:4px;padding:12px 14px;border:1px dashed #cbd5e1;border-radius:8px;background:#f8fafc}.tour-ticket-empty-plan span{font-size:11px;color:#64748b}.tour-ticket-section-count{padding:4px 8px;border-radius:999px;background:#f1f5f9;color:#475569;font-size:10px;font-weight:600}.tour-ticket-traveler-index{display:inline-flex;align-items:center;justify-content:center;flex:0 0 26px;width:26px;height:26px;border-radius:6px;background:#eef3f4;color:#526b73;font-size:10px;font-weight:800}.tour-ticket-route-stop>div{min-width:0}.tour-ticket-route-stop strong{overflow-wrap:anywhere}.tour-ticket-total-breakdown{text-align:right}.tour-ticket-footer{line-height:1.4}</style>'
      : printStyles) + travelerTableStyles;
    const base = e(ticketMoney(ticket, ticket.fare.base, locale));
    const discount = ticket.fare.discount ? ' · ' + e(translate("Discount")) + " −" + e(ticketMoney(ticket, ticket.fare.discount, locale)) : "";
    const tax = ticket.fare.tax ? ' · ' + e(translate("Tax")) + " " + e(ticketMoney(ticket, ticket.fare.tax, locale)) : "";
    return [
      ticketStyles,
      '<div data-ticket-document class="tour-ticket" style="--tour-ticket-accent:' + e(ticket.agency.brandColor) + '">',
      '<header class="tour-ticket-brand">',
      ticket.agency.logoUrl ? '<img class="tour-ticket-logo" src="' + e(ticket.agency.logoUrl) + '" alt="' + e(ticket.agency.name) + '" />' : '<span class="tour-ticket-brand-mark" style="background:' + e(ticket.agency.brandColor) + '" aria-hidden="true">T</span>',
      '<div class="tour-ticket-brand-name"><strong>' + e(ticket.agency.name) + '</strong><span>' + e(translate("Tour package confirmation")) + '</span></div>',
      '<span class="tour-ticket-confirmed' + (cancelled ? " is-cancelled" : "") + '">' + e(translate(cancelled ? "Cancelled" : "Confirmed")) + '</span></header>',
      '<main class="tour-ticket-main">',
      '<section class="tour-ticket-reference"><div><span class="tour-ticket-label">' + e(translate("Booking reference")) + '</span><strong>' + e(ticket.pnr) + '</strong></div><div class="tour-ticket-code"><span class="tour-ticket-label">' + e(translate("Trip code")) + '</span><strong>' + e(j.tripCode) + '</strong></div></section>',
      '<section class="tour-ticket-route"><div class="tour-ticket-route-stop"><span class="tour-ticket-label">' + e(translate("Starting from")) + '</span><strong class="tour-ticket-city">' + e(j.source) + '</strong></div><div class="tour-ticket-route-arrow" aria-hidden="true">→</div><div class="tour-ticket-route-stop tour-ticket-route-destination"><span class="tour-ticket-label">' + e(translate("Tour destination")) + '</span><strong class="tour-ticket-city">' + e(j.destination || translate("Multiple destinations")) + '</strong></div></section>',
      '<section class="tour-ticket-dates">' + dates + '</section>',
      logisticsSection,
      itinerarySection,
      '<section class="tour-ticket-section"><div class="tour-ticket-section-heading"><div><span class="tour-ticket-label">' + e(translate("BOOKING MANIFEST")) + '</span><h3>' + e(translate("Travellers")) + '</h3></div><span class="tour-ticket-section-count">' + ticket.passengers.length + " " + e(translate(ticket.passengers.length === 1 ? "person" : "people")) + '</span></div><table class="tour-ticket-travelers' + (hasSeats ? ' has-seats' : '') + '"><thead><tr>' + travelerHead + '</tr></thead><tbody>' + travelers + '</tbody></table></section>',
      '<section class="tour-ticket-total"><div><span class="tour-ticket-label">' + e(translate("Total amount")) + '</span><strong>' + e(ticketMoney(ticket, ticket.fare.total, locale)) + '</strong></div><div class="tour-ticket-total-breakdown">' + e(translate("Base fare")) + " " + base + discount + tax + '</div></section>',
      '<section class="tour-ticket-notice' + (cancelled ? " is-cancelled" : "") + '"><span class="tour-ticket-notice-mark" aria-hidden="true">' + (cancelled ? alertSvg : checkmarkSvg) + '</span><p>' + e(translate(cancelled ? "This booking is cancelled and is not valid for travel. Contact the agency for refund assistance." : "Keep this confirmation and a valid ID with you during the tour.")) + '</p></section>',
      '</main><footer class="tour-ticket-footer"><div><span class="tour-ticket-label">' + e(translate("Need help with your trip?")) + '</span><strong>' + e(support || translate("Contact your booking agency")) + '</strong>' + (ticket.agency.address ? '<small style="display:block;margin-top:2px">' + e(ticket.agency.address) + '</small>' : "") + '</div>' + (ticket.issuedAt ? '<div class="tour-ticket-footer-issued"><span class="tour-ticket-label">' + e(translate("Issued")) + '</span><small style="display:block;margin-top:2px">' + e(ticketDate(ticket.issuedAt, locale, true)) + " IST</small></div>" : "") + '</footer></div>',
    ].join("");
  }
  const e = escapeTicketHtml;
  const t = (key: string) => e(translate(key));
  const thermal = format === "thermal";
  const compact = format === "ticket";
  dense = dense || compact;
  const red = ticket.agency.brandColor;
  const padding = thermal ? 12 : compact ? 18 : dense ? 10 : 24;
  const money = (n: number) => e(ticketMoney(ticket, n, locale));
  const j = ticket.journey;
  const label = (key: string) =>
    `<div style="font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#647780;margin-bottom:6px">${t(key)}</div>`;
  const field = (key: string, value: string) =>
    `<td style="padding:${dense ? 8 : 12}px ${padding}px;vertical-align:top;width:50%">${label(key)}<div style="font-size:13px;font-weight:600;line-height:1.6;overflow-wrap:anywhere">${e(value)}</div></td>`;
  const stop = (key: string, point: TicketDocument["boarding"]) =>
    `<div>${label(key)}<strong style="font-size:14px">${e(point.name)}</strong>${point.city ? `<div style="color:#647780;font-size:12px;margin-top:4px">${e(point.city)}</div>` : ""}${point.address ? `<div style="color:#647780;font-size:12px;margin-top:4px">${e(point.address)}</div>` : ""}${point.time ? `<div style="font-size:12px;margin-top:6px">${e(ticketDate(point.time, locale, true))} IST</div>` : ""}</div>`;
  const passengers = ticket.passengers
    .map(
      (p) =>
        `<tr data-ticket-block style="break-inside:avoid"><td style="padding:${dense ? 8 : 12}px ${thermal ? 12 : 18}px;border-bottom:1px solid #e4ebed;font-size:13px"><strong>${e(p.name)}</strong><div style="font-size:11px;color:#647780;margin-top:4px">${[p.age == null ? "" : `${p.age} ${translate("years")}`, p.gender, thermal ? "" : p.phone].filter(Boolean).map(e).join(" · ")}</div></td><td style="padding:${dense ? 8 : 12}px ${thermal ? 12 : 18}px;border-bottom:1px solid #e4ebed;text-align:right"><strong style="font-size:15px;color:${thermal ? "#102a36" : red}">${e(p.seat)}</strong></td></tr>`,
    )
    .join("");
  const fare = (key: string, value: number, bold = false) =>
    `<tr data-ticket-block><td style="padding:${dense ? 3 : 5}px 0;font-size:12px;${bold ? "font-weight:700" : "color:#647780"}">${t(key)}</td><td style="padding:${dense ? 3 : 5}px 0;text-align:right;font-size:${bold ? 16 : 12}px;${bold ? `font-weight:700;color:${thermal ? "#102a36" : red}` : ""}">${money(value)}</td></tr>`;
  if (compact)
    return `<div data-ticket-document style="font-family:Arial,sans-serif;color:#102a36;background:white;border:1px solid #dce5e8;border-radius:12px;overflow:hidden;line-height:1.4">
    <table role="presentation" style="width:100%;border-collapse:collapse;table-layout:fixed"><tbody><tr data-ticket-block><td colspan="2" style="padding:10px 14px;background:#102a36;color:white;border-top:4px solid ${red}"><strong style="font-size:17px">${e(ticket.agency.name)}</strong><span style="float:right;font-size:10px;letter-spacing:1px">${t("BUS E-TICKET")} · ${t(ticket.status)}</span></td></tr>
    <tr data-ticket-block><td colspan="2" style="padding:10px 14px;border-bottom:1px dashed #b7c9cf"><strong style="font-size:21px">${e(j.source)} <span style="color:${red}">→</span> ${e(j.destination)}</strong><div style="font-size:11px;color:#647780;margin-top:4px">${e(ticketDate(j.travelDate, locale))} · ${e(j.tripCode)}</div></td></tr>
    <tr><td style="width:60%;vertical-align:top;padding:12px;border-right:1px dashed #b7c9cf"><table role="presentation" style="width:100%;table-layout:fixed"><tr data-ticket-block><td style="width:50%;vertical-align:top;padding-right:10px">${label("Departure")}<strong style="font-size:11px">${e(ticketDate(j.departureTime, locale, true))} IST</strong></td><td style="vertical-align:top">${label("Arrival")}<span style="font-size:11px">${e(ticketArrival(j.arrivalTime, locale, translate))}</span></td></tr><tr data-ticket-block><td style="vertical-align:top;padding:12px 10px 0 0">${stop("Boarding point", ticket.boarding)}</td><td style="vertical-align:top;padding-top:12px">${stop("Drop-off point", ticket.dropOff)}</td></tr></table><div data-ticket-block style="margin-top:12px;font-size:10px">${label("Bus / vehicle")}${e([j.busNumber, j.registrationNumber, j.busType?.replaceAll("_", " "), j.operatorName].filter(Boolean).join(" · "))}</div></td>
    <td style="width:40%;vertical-align:top;padding:10px;background:#f7f9fa"><div data-ticket-block>${label("Booking reference / PNR")}<strong style="font-size:16px;overflow-wrap:anywhere">${e(ticket.pnr)}</strong></div><table style="width:100%;border-collapse:collapse;margin-top:12px"><thead><tr data-ticket-block><th scope="col" style="font-size:10px;text-align:left">${t("PASSENGER")}</th><th scope="col" style="font-size:10px;text-align:right">${t("SEAT")}</th></tr></thead><tbody>${ticket.passengers.map((p) => `<tr data-ticket-block><td style="padding:6px 0;font-size:11px;border-bottom:1px solid #e4ebed">${e(p.name)}</td><td style="text-align:right;padding:6px 0;font-size:13px;font-weight:700;color:${red}">${e(p.seat)}</td></tr>`).join("")}</tbody></table><table role="presentation" style="width:100%;border-collapse:collapse;margin-top:12px">${fare("Base fare", ticket.fare.base)}${fare("Discount", -ticket.fare.discount)}${fare("Tax / GST", ticket.fare.tax)}${fare("Booking total", ticket.fare.total, true)}${ticket.fare.paid == null ? "" : fare("Payments recorded", ticket.fare.paid)}${ticket.status === "CANCELLED" ? fare("Cancellation fee", ticket.fare.cancellationFee) + fare("Refunds recorded", ticket.fare.refunded ?? 0) : ""}</table></td></tr>
    <tr data-ticket-block><td colspan="2" style="padding:10px 14px;border-top:1px dashed #b7c9cf;font-size:10px;color:#647780">${t(ticket.status === "CANCELLED" ? "This cancelled ticket is not valid for travel." : "Present this PNR and a valid ID at boarding.")} ${ticket.status === "CANCELLED" ? t("Contact the agency for refund assistance.") : t("Please arrive 20 minutes before your boarding time.")}<div style="margin-top:6px">${t("Agency support")}: ${e([ticket.agency.phone, ticket.agency.email].filter(Boolean).join(" · ") || translate("Contact your booking agency"))}</div>${ticket.issuedAt ? `<div style="margin-top:4px">${t("Issued")}: ${e(ticketDate(ticket.issuedAt, locale, true))} IST</div>` : ""}</td></tr></tbody></table></div>`;
  return `<div data-ticket-document style="font-family:Arial,'Noto Sans',sans-serif;line-height:1.5;color:#102a36;background:white;border:1px solid #dce5e8;border-radius:${thermal ? 0 : 14}px;overflow:hidden;width:100%;box-sizing:border-box">
    <table role="presentation" style="width:100%;border-collapse:collapse;table-layout:fixed"><tbody>
      <tr data-ticket-block><td colspan="2" style="padding:${padding}px;background:${thermal ? "white" : "#102a36"};color:${thermal ? "#102a36" : "white"};border-top:4px solid ${thermal ? "#102a36" : red}">
        <table role="presentation" style="width:100%;border-collapse:collapse"><tr><td><div style="font-size:${thermal ? 16 : dense ? 18 : 20}px;font-weight:700">${e(ticket.agency.name)}</div><div style="font-size:10px;letter-spacing:1.4px;margin-top:4px;color:${thermal ? "#647780" : "#c4d4da"}">${t("BUS E-TICKET")} · Traos by DigolTech</div></td>${ticket.agency.logoUrl && !thermal ? `<td style="width:80px;text-align:right"><img crossorigin="anonymous" src="${e(ticket.agency.logoUrl)}" alt="${e(ticket.agency.name)}" style="max-width:72px;max-height:48px;object-fit:contain" /></td>` : ""}</tr></table>
      </td></tr>
      <tr data-ticket-block><td colspan="2" style="padding:${padding}px;border-bottom:1px dashed #b7c9cf"><table role="presentation" style="width:100%;border-collapse:collapse"><tr><td>${label("Booking reference / PNR")}<strong style="font-size:${thermal ? 16 : dense ? 20 : 24}px;letter-spacing:1px;overflow-wrap:anywhere">${e(ticket.pnr)}</strong></td><td style="text-align:right;width:${thermal ? 90 : 116}px"><span style="display:inline-block;padding:7px 10px;border-radius:6px;background:${thermal ? "white" : "#fbeaea"};color:${thermal ? "#102a36" : red};font-size:10px;font-weight:700;border:1px solid ${thermal ? "#102a36" : "#f2cbcb"}">${t(ticket.status)}</span></td></tr></table></td></tr>
      <tr data-ticket-block><td colspan="2" style="padding:${padding}px;background:${thermal ? "white" : "#f6f9fa"}">${label("Your journey")}<div style="font-size:${thermal ? 18 : dense ? 22 : 25}px;font-weight:700;line-height:1.3;overflow-wrap:anywhere">${e(j.source)} <span style="color:${thermal ? "#647780" : red}">→</span> ${e(j.destination)}</div><div style="font-size:12px;color:#647780;margin-top:8px">${e(ticketDate(j.travelDate, locale))} · ${e(j.tripCode)}</div></td></tr>
      <tr data-ticket-block>${field("Departure", `${ticketDate(j.departureTime, locale, true)} IST`)}${field("Arrival", `${ticketArrival(j.arrivalTime, locale, translate)}`)}</tr>
      <tr data-ticket-block>${field("Bus / vehicle", [j.busNumber, j.registrationNumber].filter(Boolean).join(" · "))}${field("Service", [j.busType?.replaceAll("_", " "), j.operatorName].filter(Boolean).join(" · ") || "—")}</tr>
      <tr data-ticket-block><td colspan="2" style="padding:${padding}px;border-top:1px solid #e4ebed;border-bottom:1px solid #e4ebed">${thermal ? `${stop("Boarding point", ticket.boarding)}<div style="height:16px"></div>${stop("Drop-off point", ticket.dropOff)}` : `<table role="presentation" style="width:100%;border-collapse:collapse;table-layout:fixed"><tr><td style="width:50%;vertical-align:top;padding-right:14px">${stop("Boarding point", ticket.boarding)}</td><td style="vertical-align:top">${stop("Drop-off point", ticket.dropOff)}</td></tr></table>`}</td></tr>
      <tr><td colspan="2" style="padding:${padding}px ${padding}px 0">${label("Passenger manifest")}<table style="width:100%;border-collapse:collapse"><thead><tr data-ticket-block><th scope="col" style="text-align:left;padding:10px ${thermal ? 12 : 18}px;background:#f6f9fa;font-size:10px;color:#647780">${t("PASSENGER")}</th><th scope="col" style="text-align:right;padding:10px ${thermal ? 12 : 18}px;background:#f6f9fa;font-size:10px;color:#647780">${t("SEAT")}</th></tr></thead><tbody>${passengers}</tbody></table></td></tr>
      <tr><td colspan="2" style="padding:${padding}px"><table role="presentation" style="width:100%;border-collapse:collapse">${fare("Base fare", ticket.fare.base)}${fare("Discount", -ticket.fare.discount)}${fare("Tax / GST", ticket.fare.tax)}${fare("Booking total", ticket.fare.total, true)}${ticket.fare.paid == null ? "" : fare("Payments recorded", ticket.fare.paid)}${ticket.status !== "CANCELLED" && ticket.fare.paid != null ? fare("Balance to collect", Math.max(0, ticket.fare.total - ticket.fare.paid)) : ""}${ticket.status === "CANCELLED" ? fare("Cancellation fee", ticket.fare.cancellationFee) + fare("Refunds recorded", ticket.fare.refunded ?? 0) : ""}</table></td></tr>
      <tr data-ticket-block><td colspan="2" style="padding:${padding}px;border-top:1px dashed #b7c9cf;font-size:11px;color:#647780">${ticket.status === "CANCELLED" ? `<strong style="color:${red}">${t("This cancelled ticket is not valid for travel.")}</strong><br>${t("Contact the agency for refund assistance.")}` : `${t("Present this PNR and a valid ID at boarding.")}<br>${t("Please arrive 20 minutes before your boarding time.")}`}<div style="margin-top:12px;color:#102a36;font-weight:600">${t("Agency support")}: ${e([ticket.agency.phone, ticket.agency.email].filter(Boolean).join(" · ") || translate("Contact your booking agency"))}</div>${ticket.agency.address ? `<div style="margin-top:4px">${e(ticket.agency.address)}</div>` : ""}${ticket.issuedAt ? `<div style="margin-top:8px">${t("Issued")}: ${e(ticketDate(ticket.issuedAt, locale, true))} IST</div>` : ""}</td></tr>
    </tbody></table></div>`;
}
export function renderTicketPrintDocument(
  ticket: TicketDocument,
  format: TicketFormat,
  locale = "en-IN",
  translate?: (key: string) => string,
) {
  const spec = ticketFormats[format];
  const page =
    format === "thermal"
      ? "80mm 297mm"
      : `${spec.widthMm}mm ${spec.heightMm}mm`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeTicketHtml(`Ticket-${ticket.pnr}-${format}`)}</title><style>html,body{margin:0;padding:0;background:white}body{width:${spec.widthMm - spec.marginMm * 2}mm;margin:0 auto}*{box-sizing:border-box}table{max-width:100%}thead{display:table-header-group}tr[data-ticket-block]{break-inside:avoid;page-break-inside:avoid}@page{size:${page};margin:${spec.marginMm}mm}@media print{body{width:100%;margin:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>${renderTicketMarkup(ticket, format, locale, translate, format === "standard", true)}</body></html>`;
}
