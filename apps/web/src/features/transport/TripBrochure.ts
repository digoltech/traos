import type { jsPDF } from "jspdf";
import type { PreviewStop } from "./itinerary-preview";
import type { TripPrice } from "../auth/services/api-client";

export type TripBrochureData = {
  type: "TOUR" | "TRANSPORT";
  agencyName: string;
  contact?: string;
  agencyAddress?: string;
  tripCode: string;
  routeName: string;
  source: string;
  destination: string;
  travelDate?: string;
  returnDate?: string;
  durationDays?: string | number | null;
  capacity?: string | number | null;
  itinerary?: PreviewStop[];
  prices?: TripPrice[];
};

const navy: [number, number, number] = [17, 43, 55];
const red: [number, number, number] = [193, 43, 48];
const ink: [number, number, number] = [34, 49, 58];
const muted: [number, number, number] = [97, 116, 125];
const paper: [number, number, number] = [246, 248, 248];

function displayDate(value?: string | null) {
  if (!value) return "";
  const dateOnly = value.length === 10;
  const date = new Date(dateOnly ? `${value}T00:00:00Z` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: dateOnly ? "UTC" : "Asia/Kolkata" });
}
function displayTime(value: string) {
  if (!value.includes("T")) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

export async function createTripBrochurePdf(data: TripBrochureData): Promise<jsPDF> {
  const { jsPDF: JsPDF } = await import("jspdf");
  const pdf = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  const margin = 17;
  const contentWidth = width - margin * 2;
  const footerY = height - 13;
  let y = 0;

  const textLines = (text: string, size: number, maxWidth = contentWidth) => {
    pdf.setFontSize(size);
    return pdf.splitTextToSize(text, maxWidth) as string[];
  };
  const pageHeader = (continued = false) => {
    pdf.setFillColor(...navy); pdf.rect(0, 0, width, continued ? 35 : 76, "F");
    pdf.setFillColor(...red); pdf.rect(0, 0, 5, continued ? 35 : 76, "F");
    pdf.setTextColor(255, 255, 255); pdf.setFont("helvetica", "bold"); pdf.setFontSize(9);
    pdf.text(data.agencyName.toUpperCase().slice(0, 70), margin, 14);
    if (continued) {
      pdf.setFont("helvetica", "normal"); pdf.setFontSize(10);
      pdf.text(`${data.routeName} · ${data.tripCode} · CONTINUED`, margin, 26, { maxWidth: contentWidth });
      y = 47;
      return;
    }
    pdf.setFontSize(25);
    const titleLines = textLines(data.routeName || (data.type === "TOUR" ? "Tour package" : "Normal trip"), 25, contentWidth);
    pdf.setFont("helvetica", "bold"); pdf.text(titleLines, margin, 31);
    const routeY = 31 + titleLines.length * 9;
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(11);
    pdf.text(`${data.source || "Starting location"}  >  ${data.destination || "Multiple destinations"}`, margin, Math.min(routeY + 2, 57), { maxWidth: contentWidth });
    pdf.setTextColor(219, 229, 232); pdf.setFontSize(8);
    pdf.text(`${data.type === "TOUR" ? "TOUR PACKAGE" : "NORMAL TRIP"} ${data.tripCode}`, margin, 68);
    y = 89;
  };
  const nextPage = () => { pdf.addPage(); pageHeader(true); };
  const ensureRoom = (needed: number) => { if (y + needed > footerY - 5) nextPage(); };
  const sectionTitle = (title: string, subtitle?: string) => {
    ensureRoom(subtitle ? 17 : 11);
    pdf.setTextColor(...red); pdf.setFont("helvetica", "bold"); pdf.setFontSize(9); pdf.text(title.toUpperCase(), margin, y);
    y += 5;
    if (subtitle) { pdf.setTextColor(...muted); pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.text(subtitle, margin, y); y += 6; }
    pdf.setDrawColor(226, 232, 233); pdf.line(margin, y, width - margin, y); y += 8;
  };

  pageHeader();
  sectionTitle(data.type === "TOUR" ? "Tour package at a glance" : "Normal trip at a glance", "The key details for your upcoming journey");
  const dateRange = [displayDate(data.travelDate), displayDate(data.returnDate)].filter(Boolean).join(" – ") || "Date to be confirmed";
  const cards = [
    ["TRAVEL DATES", dateRange],
    ...(data.durationDays ? [["DURATION", `${data.durationDays} days`]] : []),
    ...(data.capacity ? [["GROUP SIZE", `Up to ${data.capacity} travellers`]] : []),
  ];
  const gap = 4; const cardWidth = (contentWidth - gap * (cards.length - 1)) / cards.length;
  const cardHeight = 22; ensureRoom(cardHeight + 8);
  cards.forEach(([label, value], index) => {
    const x = margin + index * (cardWidth + gap);
    pdf.setFillColor(...paper); pdf.roundedRect(x, y, cardWidth, cardHeight, 2.5, 2.5, "F");
    pdf.setTextColor(...muted); pdf.setFont("helvetica", "bold"); pdf.setFontSize(6.5); pdf.text(label, x + 4, y + 7);
    pdf.setTextColor(...ink); pdf.setFont("helvetica", "bold"); pdf.setFontSize(8);
    pdf.text(textLines(value, 8, cardWidth - 8).slice(0, 2), x + 4, y + 14);
  });
  y += cardHeight + 12;

  if (data.itinerary?.length) {
    sectionTitle("Your journey", "A thoughtfully planned sequence of places, stays and experiences");
    data.itinerary.forEach((stop, index) => {
      const title = stop.title || stop.place || stop.kind || `Journey stop ${index + 1}`;
      const details = [stop.place && stop.place !== title ? stop.place : "", stop.visitDate ? displayDate(stop.visitDate) : stop.dayNumber ? `Day ${stop.dayNumber}` : "", stop.arrivalTime ? `Arrive ${displayTime(stop.arrivalTime)}` : "", stop.departureTime ? `Depart ${displayTime(stop.departureTime)}` : "", stop.overnight ? `Stay: ${stop.overnight}` : ""].filter(Boolean).join("  ·  ");
      const titleLines = textLines(title, 10, contentWidth - 22);
      const detailLines = details ? textLines(details, 8, contentWidth - 22) : [];
      const noteLines = stop.notes ? textLines(stop.notes, 8, contentWidth - 22) : [];
      const cardHeight = Math.max(20, 8 + titleLines.length * 4.5 + detailLines.length * 3.7 + noteLines.length * 3.7);
      ensureRoom(cardHeight + 4);
      pdf.setFillColor(...paper); pdf.roundedRect(margin + 8, y, contentWidth - 8, cardHeight, 2.5, 2.5, "F");
      pdf.setFillColor(...red); pdf.circle(margin + 2.5, y + 6, 2.1, "F");
      pdf.setDrawColor(226, 232, 233); if (index < data.itinerary!.length - 1) pdf.line(margin + 2.5, y + 9, margin + 2.5, y + cardHeight + 3);
      pdf.setTextColor(...red); pdf.setFont("helvetica", "bold"); pdf.setFontSize(7); pdf.text(String(index + 1).padStart(2, "0"), margin + 13, y + 6);
      pdf.setTextColor(...ink); pdf.setFont("helvetica", "bold"); pdf.setFontSize(10); pdf.text(titleLines, margin + 23, y + 7);
      let detailY = y + 7 + titleLines.length * 4.5;
      if (detailLines.length) { pdf.setTextColor(...muted); pdf.setFont("helvetica", "normal"); pdf.setFontSize(8); pdf.text(detailLines, margin + 23, detailY); detailY += detailLines.length * 3.7; }
      if (noteLines.length) { pdf.setTextColor(...ink); pdf.setFont("helvetica", "italic"); pdf.setFontSize(8); pdf.text(noteLines, margin + 23, detailY); }
      y += cardHeight + 4;
    });
  }

  if (data.prices?.length) {
    y += 3; sectionTitle("Prices & special offers", "Contact the agency to confirm availability and booking terms");
    data.prices.forEach((price) => {
      const amount = price.amountType === "PERCENTAGE" ? `${price.amount}%` : `INR ${Number(price.amount).toLocaleString("en-IN")}`;
      const basisLabel = price.basis ? String(price.basis).replaceAll("_", " ") : "Per person";
      const subtitle = `${price.kind === "DISCOUNT" ? "Special offer" : basisLabel} · ${price.audience || "All travellers"}`;
      const details = price.details ? textLines(price.details, 8, contentWidth - 12) : [];
      const cardHeight = 16 + details.length * 3.8;
      ensureRoom(cardHeight + 3);
      pdf.setDrawColor(226, 232, 233); pdf.roundedRect(margin, y, contentWidth, cardHeight, 2.5, 2.5, "S");
      pdf.setTextColor(...ink); pdf.setFont("helvetica", "bold"); pdf.setFontSize(9); pdf.text(price.label, margin + 5, y + 6);
      pdf.setTextColor(...red); pdf.setFontSize(10); pdf.text(amount, width - margin - 5, y + 6, { align: "right" });
      pdf.setTextColor(...muted); pdf.setFont("helvetica", "normal"); pdf.setFontSize(7.5); pdf.text(subtitle, margin + 5, y + 11);
      if (details.length) { pdf.setTextColor(...ink); pdf.setFontSize(8); pdf.text(details, margin + 5, y + 16); }
      y += cardHeight + 3;
    });
  }

  const contactLines = [data.contact, data.agencyAddress].filter(Boolean);
  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    pdf.setPage(page);
    pdf.setDrawColor(222, 229, 231); pdf.line(margin, footerY - 4, width - margin, footerY - 4);
    pdf.setTextColor(...muted); pdf.setFont("helvetica", "normal"); pdf.setFontSize(7.5);
    pdf.text(contactLines.length ? contactLines.join("  ·  ") : `Prepared by ${data.agencyName}`, margin, footerY, { maxWidth: contentWidth - 25 });
    pdf.setFont("helvetica", "bold"); pdf.text(`${page} / ${pageCount}`, width - margin, footerY, { align: "right" });
  }
  return pdf;
}
