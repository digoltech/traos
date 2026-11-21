import type { BookingRecord, Trip } from "../features/auth/services/api-client";

/**
 * Normalizes a phone number for WhatsApp wa.me links.
 * Strips non-digits. If a 10-digit number is provided (e.g., standard Indian mobile),
 * prepends the default country code (91).
 */
export function sanitizePhoneForWhatsApp(
  rawPhone?: string | null,
  defaultCountryCode = "91",
): string {
  if (!rawPhone) return "";
  const cleaned = rawPhone.replace(/\D/g, "");
  if (!cleaned) return "";

  // Strip leading 0
  const withoutZero = cleaned.replace(/^0+/, "");

  // If 10 digits (India standard mobile starting with 6, 7, 8, or 9), add country code
  if (withoutZero.length === 10 && /^[6-9]/.test(withoutZero)) {
    return `${defaultCountryCode}${withoutZero}`;
  }

  return withoutZero;
}

/**
 * Builds a universal WhatsApp link.
 * If phone is provided, targets that user directly (wa.me/phone?text=...).
 * If omitted, opens WhatsApp contact/chat selector (wa.me/?text=...).
 */
export function getWhatsAppShareUrl({
  phone,
  message,
}: {
  phone?: string | null;
  message: string;
}): string {
  const cleanPhone = sanitizePhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(message);
  if (cleanPhone) {
    return `https://wa.me/${cleanPhone}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

function formatDate(dateValue?: string | Date | null, timeZone = "Asia/Kolkata"): string {
  if (!dateValue) return "";
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return String(dateValue);
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone,
  });
}

function formatTime(timeValue?: string | Date | null, timeZone = "Asia/Kolkata"): string {
  if (!timeValue) return "";
  const d = new Date(timeValue);
  if (Number.isNaN(d.getTime())) return String(timeValue);
  return d.toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  });
}

function getAppOrigin(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return "";
}

/**
 * Generates an informative, customer-friendly WhatsApp message for a booking.
 */
export function formatBookingWhatsAppMessage(
  booking: BookingRecord,
  customOrigin?: string,
): string {
  const origin = customOrigin || getAppOrigin();
  const agencyName = booking.agency?.name || "Traos Transport";
  const source = booking.trip.route.source;
  const destination = booking.trip.route.destination;
  const travelDate = formatDate(booking.trip.travelDate, "UTC");
  const departureTime = booking.trip.departureTime
    ? formatTime(booking.trip.departureTime)
    : "";

  const lines: string[] = [
    `🎫 *${agencyName} - Booking Confirmation*`,
    `━━━━━━━━━━━━━━━━━━━━━━`,
    `*PNR:* ${booking.pnr}`,
    `*Status:* ${booking.status === "CONFIRMED" ? "✅ Confirmed" : "❌ " + booking.status}`,
    `*Journey:* ${source} ➔ ${destination}`,
  ];

  if (travelDate) {
    lines.push(`*Travel Date:* ${travelDate}`);
  }
  if (departureTime) {
    lines.push(`*Departure Time:* ${departureTime}`);
  }

  if (booking.boardingStop?.name) {
    let boardingText = `*Boarding Point:* ${booking.boardingStop.name}`;
    if (booking.boardingStop.city) {
      boardingText += `, ${booking.boardingStop.city}`;
    }
    lines.push(boardingText);
  }

  if (booking.dropOffStop?.name) {
    lines.push(`*Drop-off Point:* ${booking.dropOffStop.name}`);
  }

  if (booking.trip.bus?.registrationNumber) {
    lines.push(
      `*Vehicle:* ${booking.trip.bus.registrationNumber}${
        booking.trip.bus.model ? ` (${booking.trip.bus.model})` : ""
      }`,
    );
  }

  // Passengers
  if (booking.passengers?.length) {
    lines.push(`\n👥 *Passengers:*`);
    booking.passengers.forEach((p, idx) => {
      const name = `${p.firstName} ${p.lastName ?? ""}`.trim();
      const seatLabel = p.seatName || (p as Record<string, unknown>).seatNumber;
      const seat = seatLabel ? ` | Seat: ${seatLabel}` : "";
      lines.push(`${idx + 1}. ${name}${seat}`);
    });
  }

  // Fare
  const currencySymbol = booking.currency === "INR" ? "₹" : `${booking.currency} `;
  lines.push(`\n💰 *Total Amount:* ${currencySymbol}${Number(booking.totalAmount).toLocaleString("en-IN")}`);

  // Ticket link
  if (origin) {
    const ticketUrl = `${origin}/pub-ticket/pub-${booking.pnr}?share=true`;
    lines.push(`\n📄 *View & Download E-Ticket:*`);
    lines.push(ticketUrl);
  }

  lines.push(`\nHave a safe and pleasant journey! 🙏`);

  return lines.join("\n");
}

/**
 * Generates an engaging, brochure-style WhatsApp message for a trip or tour package.
 */
export function formatTripWhatsAppMessage(
  trip: Trip,
  customOrigin?: string,
): string {
  const origin = customOrigin || getAppOrigin();
  const isTour = trip.type === "TOUR";
  const title = trip.route?.name || (isTour ? "Tour Package" : "Scheduled Trip");
  const source = trip.route?.source || "Origin";
  const destination = trip.route?.destination || "Destination";
  const travelDate = formatDate(trip.travelDate, "UTC");
  const returnDate = trip.returnDate ? formatDate(trip.returnDate, "UTC") : "";

  const lines: string[] = [
    `🌟 *${isTour ? "Tour Package Brochure" : "Trip Details"}: ${title}*`,
    `*Trip Code:* ${trip.tripCode}`,
    `━━━━━━━━━━━━━━━━━━━━━━`,
    `📍 *Route:* ${source} ➔ ${destination}`,
  ];

  if (travelDate) {
    if (returnDate && returnDate !== travelDate) {
      lines.push(`📅 *Travel Dates:* ${travelDate} to ${returnDate}`);
    } else {
      lines.push(`📅 *Travel Date:* ${travelDate}`);
    }
  }

  if (trip.durationDays) {
    lines.push(`⏳ *Duration:* ${trip.durationDays} Days`);
  }

  if (trip.departureTime) {
    lines.push(`⏰ *Departure Time:* ${formatTime(trip.departureTime)}`);
  }

  if (trip.bus?.registrationNumber || trip.bus?.model) {
    lines.push(`🚌 *Bus:* ${trip.bus.registrationNumber || ""} ${trip.bus.model || ""}`.trim());
  }

  // Itinerary highlights
  if (trip.itinerary && trip.itinerary.length > 0) {
    lines.push(`\n🗺️ *Itinerary Highlights:*`);
    const sorted = [...trip.itinerary].sort((a, b) => a.sequence - b.sequence);
    sorted.slice(0, 8).forEach((item) => {
      const day = item.dayNumber ? `Day ${item.dayNumber}: ` : "";
      const place = item.place || item.city || item.title || "";
      if (place) {
        lines.push(`• ${day}${place}${item.notes ? ` - ${item.notes}` : ""}`);
      }
    });
    if (sorted.length > 8) {
      lines.push(`• ... and ${sorted.length - 8} more stops`);
    }
  }

  // Pricing
  if (trip.prices && trip.prices.length > 0) {
    lines.push(`\n🏷️ *Pricing / Fares:*`);
    trip.prices.forEach((price) => {
      const type = price.amountType === "PERCENTAGE" ? "%" : "₹";
      lines.push(`• ${price.label}: ${type}${Number(price.amount).toLocaleString("en-IN")}`);
    });
  } else if (trip.fare) {
    lines.push(`\n💰 *Fare:* ₹${Number(trip.fare).toLocaleString("en-IN")}`);
  }

  if (origin) {
    const code = trip.tripCode || trip.id;
    const cleanCode = String(code).replace(/^pub-/i, "");
    const tripUrl = `${origin}/pub-trip/pub-${cleanCode}?share=true`;
    lines.push(`\n🌐 *View Full Details & Brochure:*`);
    lines.push(tripUrl);
  }

  lines.push(`\nFor bookings & inquiries, contact us today! 📞`);

  return lines.join("\n");
}
