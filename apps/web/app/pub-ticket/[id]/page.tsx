"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  MapPin,
  MessageCircle,
  Printer,
  Receipt,
  Share2,
  ShieldCheck,
  User,
  X,
  XCircle,
} from "lucide-react";
import { getPublicTicket, type BookingRecord } from "../../../src/features/auth/services/api-client";
import { QrCode } from "../../../src/ui/QrCode";
import { createTicketDocument } from "@traos/shared/ticket";
import { downloadTicketPdf, printTicket } from "../../../src/features/booking/ticket-export";
import { useFormattingLocale } from "../../../src/i18n/format-client";
import { getWhatsAppShareUrl } from "../../../src/utils/whatsapp";
import { PublicSecurityFooter } from "../../../src/features/public/PublicSecurityFooter";
import "../../../src/styles/public-share.css";
import "../../../src/styles/share-modal.css";

export default function PublicTicketSharePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const locale = useFormattingLocale();
  const cleanPnr = id.replace(/^pub-/i, "").toUpperCase();

  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getPublicTicket(id)
      .then((res) => {
        if (!active) return;
        setBooking(res);
      })
      .catch((cause) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "Unable to load ticket");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="public-share-wrapper">
        <div className="public-share-container" style={{ textAlign: "center", padding: "4rem 1rem" }}>
          <div style={{ fontSize: "1.2rem", fontWeight: 600, color: "#64748b" }}>Loading verified e-ticket...</div>
        </div>
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="public-share-wrapper">
        <div className="public-share-container" style={{ textAlign: "center", padding: "4rem 1rem" }}>
          <div className="public-share-card" style={{ padding: "3rem 1.5rem" }}>
            <XCircle size={48} color="#dc2626" style={{ margin: "0 auto 1rem" }} />
            <h2 style={{ fontSize: "1.5rem", fontWeight: 700, margin: "0 0 0.5rem" }}>Ticket Not Found</h2>
            <p style={{ color: "#64748b", margin: "0 0 1.5rem" }}>
              {error || "The requested PNR could not be found or has expired."}
            </p>
            <Link href="/" className="public-btn public-btn-primary" style={{ display: "inline-flex" }}>
              Back to Home
            </Link>
          </div>
          <PublicSecurityFooter />
        </div>
      </div>
    );
  }

  const pnr = booking.pnr || cleanPnr;
  const agencyName = booking.agency?.name || "Traos Transport";
  const source = booking.trip?.route?.source || "Origin";
  const destination = booking.trip?.route?.destination || "Destination";
  const isConfirmed = booking.status === "CONFIRMED";
  const publicUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/pub-ticket/pub-${pnr}?share=true`
      : `https://traos.in/pub-ticket/pub-${pnr}?share=true`;

  const shareText = `🎫 *E-Ticket: ${pnr}*\n${agencyName}\n*Route:* ${source} ➔ ${destination}\n*Date:* ${new Date(booking.trip?.travelDate).toLocaleDateString(locale)}\n*Passengers:* ${booking.passengers?.map((p) => p.firstName).join(", ")}\n*View & Download Ticket:* ${publicUrl}`;
  const whatsappUrl = getWhatsAppShareUrl({ message: shareText });

  const handleDownloadPdf = async () => {
    if (downloading || !booking) return;
    setDownloading(true);
    try {
      const ticket = createTicketDocument(booking);
      await downloadTicketPdf(ticket, "standard", locale, (k: string) => k);
    } catch {
      // Fallback
    } finally {
      setDownloading(false);
    }
  };

  const handleThermalPrint = async () => {
    if (!booking) return;
    try {
      const ticket = createTicketDocument(booking);
      await printTicket(ticket, "thermal", locale, (k: string) => k);
    } catch {
      // Fallback
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleShareTicket = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `E-Ticket: ${pnr}`,
          text: shareText,
          url: publicUrl,
        });
        return;
      } catch (err: unknown) {
        if ((err as Error)?.name === "AbortError") return;
      }
    }
    setShareModalOpen(true);
  };

  return (
    <div className="public-share-wrapper">
      <div className="public-share-container">
        {/* Brand Bar */}
        <div className="public-brand-bar">
          <div className="public-brand-title">
            <span>{agencyName}</span>
          </div>
          <span className="public-brand-badge">
            <ShieldCheck size={14} /> Official Verified E-Ticket
          </span>
        </div>

        {/* E-Ticket Card */}
        <article className="public-share-card">
          {/* Header Banner */}
          <div className="public-card-header">
            <div className="public-card-header-left">
              <span className="public-card-subtitle">Confirmed Booking</span>
              <h1 className="public-card-title">PNR: {pnr}</h1>
              <span className="public-card-subtitle">
                Booked on {new Date(booking.createdAt || Date.now()).toLocaleDateString(locale)}
              </span>
            </div>
            <div className="public-card-header-right">
              <span className={`public-status-badge ${!isConfirmed ? "cancelled" : ""}`}>
                {isConfirmed ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                {booking.status}
              </span>
            </div>
          </div>

          {/* Journey Bar */}
          <div className="public-journey-bar">
            <div className="public-journey-station">
              <span className="label">Origin</span>
              <span className="city">{source}</span>
              <span className="sub">
                {new Date(booking.trip?.travelDate).toLocaleDateString(locale, {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </span>
            </div>

            <div className="public-journey-arrow">
              <span>➔</span>
              {booking.trip?.departureTime && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 3, marginTop: 4 }}>
                  <Clock size={12} />
                  {new Date(booking.trip.departureTime).toLocaleTimeString(locale, {
                    hour: "numeric",
                    minute: "2-digit",
                    hour12: true,
                  })}
                </span>
              )}
            </div>

            <div className="public-journey-station" style={{ textAlign: "right" }}>
              <span className="label">Destination</span>
              <span className="city">{destination}</span>
              <span className="sub">{booking.trip?.route?.name || "Direct Route"}</span>
            </div>
          </div>

          {/* Boarding & Drop-off Points Grid */}
          <div className="public-points-grid">
            <div className="public-point-card">
              <div className="public-point-card-header">
                <MapPin size={13} color="#2563eb" /> Boarding Point
              </div>
              <strong>{booking.boardingStop?.name || source}</strong>
              <span>
                {booking.boardingStop?.address
                  ? `${booking.boardingStop.address}, ${booking.boardingStop.city || ""}`
                  : booking.boardingStop?.city || "Please arrive 15 minutes before departure"}
              </span>
            </div>

            <div className="public-point-card">
              <div className="public-point-card-header">
                <MapPin size={13} color="#16a34a" /> Drop-off Point
              </div>
              <strong>{booking.dropOffStop?.name || destination}</strong>
              <span>
                {booking.dropOffStop?.address
                  ? `${booking.dropOffStop.address}, ${booking.dropOffStop.city || ""}`
                  : booking.dropOffStop?.city || "Scheduled stop"}
              </span>
            </div>
          </div>

          {/* Passengers Section (PII Protected) */}
          <section className="public-section">
            <h2 className="public-section-title">
              <User size={18} /> Passengers ({booking.passengers?.length || 0})
            </h2>
            <div className="public-table-wrap">
              <table className="public-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Passenger Name</th>
                    <th>Gender / Age</th>
                    <th>Contact (PII Masked)</th>
                    <th>Seat</th>
                  </tr>
                </thead>
                <tbody>
                  {booking.passengers?.map((pax, idx) => (
                    <tr key={pax.id || idx}>
                      <td>{idx + 1}</td>
                      <td>
                        <strong>{`${pax.firstName} ${pax.lastName || ""}`.trim()}</strong>
                      </td>
                      <td>
                        {pax.gender ? `${pax.gender}` : "—"}
                        {pax.age ? ` · ${pax.age} yrs` : ""}
                      </td>
                      <td>
                        <span style={{ fontFamily: "monospace", fontSize: "0.85rem", color: "#475569" }}>
                          {pax.phone || "—"}
                        </span>
                        {pax.email && (
                          <div style={{ fontSize: "0.75rem", color: "#64748b" }}>{pax.email}</div>
                        )}
                      </td>
                      <td>
                        <span className="public-seat-badge">{pax.seatName || "—"}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Coach & Vehicle Details */}
          <section className="public-section">
            <h2 className="public-section-title">Vehicle & Coach Details</h2>
            <div className="public-details-grid">
              <div className="public-detail-item">
                <span className="label">Vehicle Number</span>
                <span className="value">
                  {booking.trip?.bus?.registrationNumber || booking.trip?.bus?.busNumber || "Assigned Coach"}
                </span>
              </div>
              <div className="public-detail-item">
                <span className="label">Bus Type</span>
                <span className="value">
                  {booking.trip?.bus?.busType?.replaceAll("_", " ") || "Standard Express"}
                </span>
              </div>
              <div className="public-detail-item">
                <span className="label">Climate</span>
                <span className="value">
                  {booking.trip?.bus?.climate === "AC" ? "Air Conditioned (AC)" : "Non-AC"}
                </span>
              </div>
              <div className="public-detail-item">
                <span className="label">Trip Code</span>
                <span className="value">{booking.trip?.tripCode}</span>
              </div>
            </div>
          </section>

          {/* QR Code & Payment Breakdown */}
          <section className="public-section">
            <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "1.5rem", alignItems: "center" }}>
              <div style={{ padding: "0.75rem", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12 }}>
                <QrCode value={publicUrl} size={110} />
                <div style={{ fontSize: "0.7rem", color: "#64748b", textAlign: "center", marginTop: 6 }}>
                  Scan to verify
                </div>
              </div>

              <div className="public-fare-box">
                <div className="public-fare-row">
                  <span>Base Fare ({booking.passengers?.length || 1} seats)</span>
                  <span>₹{Number(booking.baseFare || booking.totalAmount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                </div>
                {Number(booking.taxAmount || 0) > 0 && (
                  <div className="public-fare-row">
                    <span>GST / Taxes</span>
                    <span>₹{Number(booking.taxAmount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                {Number(booking.discountAmount || 0) > 0 && (
                  <div className="public-fare-row" style={{ color: "#16a34a" }}>
                    <span>Discount Applied</span>
                    <span>-₹{Number(booking.discountAmount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                  </div>
                )}
                <div className="public-fare-row total">
                  <span>Total Paid</span>
                  <span>₹{Number(booking.totalAmount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
                </div>
              </div>
            </div>
          </section>

          {/* Action Toolbar */}
          <div className="public-action-bar">
            <button
              type="button"
              className="public-btn public-btn-primary"
              onClick={handleDownloadPdf}
              disabled={downloading}
            >
              <Download size={16} />
              {downloading ? "Preparing PDF..." : "Download PDF"}
            </button>

            <button
              type="button"
              className="public-btn public-btn-secondary"
              onClick={handleThermalPrint}
              title="Print 80mm thermal receipt"
            >
              <Receipt size={16} /> Thermal Receipt
            </button>

            <button
              type="button"
              className="public-btn public-btn-secondary"
              onClick={() => window.print()}
            >
              <Printer size={16} /> Print
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="public-btn public-btn-whatsapp"
            >
              <MessageCircle size={16} /> WhatsApp
            </a>

            <button
              type="button"
              className="public-btn public-btn-secondary"
              onClick={handleShareTicket}
            >
              <Share2 size={16} /> Share Ticket
            </button>
          </div>
        </article>

        {/* Share Ticket Modal */}
        {shareModalOpen && (
          <div
            className="share-dialog-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShareModalOpen(false);
            }}
            role="dialog"
            aria-modal="true"
          >
            <div className="share-dialog-card" style={{ maxWidth: 480 }}>
              <header className="share-dialog-header">
                <div className="share-dialog-title-wrap">
                  <Share2 size={18} color="#15803d" />
                  <h3>Share E-Ticket — {pnr}</h3>
                </div>
                <button
                  type="button"
                  className="share-dialog-close"
                  onClick={() => setShareModalOpen(false)}
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </header>

              <div style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
                <div>
                  <span style={{ fontSize: "0.8rem", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>
                    Public Shareable Link
                  </span>
                  <div className="share-public-box" style={{ marginTop: 6 }}>
                    <input
                      type="text"
                      readOnly
                      value={publicUrl}
                      className="share-public-input"
                      onClick={(e) => (e.target as HTMLInputElement).select()}
                    />
                    <button
                      type="button"
                      className="share-btn-copy"
                      onClick={handleCopyLink}
                    >
                      {copied ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
                      {copied ? "Copied!" : "Copy"}
                    </button>
                  </div>
                </div>

                {/* Direct Share Options */}
                <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="public-btn public-btn-whatsapp"
                    style={{ flex: "1 1 180px", justifyContent: "center" }}
                  >
                    <MessageCircle size={16} /> WhatsApp
                  </a>

                  {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
                    <button
                      type="button"
                      className="public-btn public-btn-primary"
                      style={{ flex: "1 1 180px", justifyContent: "center" }}
                      onClick={async () => {
                        try {
                          await navigator.share({
                            title: `E-Ticket: ${pnr}`,
                            text: shareText,
                            url: publicUrl,
                          });
                        } catch {
                          // ignore
                        }
                      }}
                    >
                      <Share2 size={16} /> More Apps...
                    </button>
                  )}
                </div>

                {/* Instant Mobile QR section */}
                <div
                  style={{
                    padding: "0.9rem",
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: 10,
                    display: "flex",
                    alignItems: "center",
                    gap: "1rem",
                  }}
                >
                  <div style={{ padding: 6, background: "#ffffff", borderRadius: 8, border: "1px solid #e2e8f0", flexShrink: 0 }}>
                    <QrCode value={publicUrl} size={88} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "0.9rem", color: "#0f172a" }}>Instant Mobile QR</div>
                    <div style={{ fontSize: "0.8rem", color: "#64748b", marginTop: 2, lineHeight: 1.4 }}>
                      Scan with any smartphone camera to open and save this ticket immediately.
                    </div>
                  </div>
                </div>
              </div>

              <footer style={{ padding: "0.75rem 1.25rem", borderTop: "1px solid #e2e8f0", background: "#f8fafc", display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="public-btn public-btn-secondary"
                  onClick={() => setShareModalOpen(false)}
                >
                  Close
                </button>
              </footer>
            </div>
          </div>
        )}

        {/* Security, Trust & Compliance Footer */}
        <PublicSecurityFooter
          agencyName={agencyName}
          agencyPhone={booking.agency?.phone}
          agencyEmail={booking.agency?.email}
          documentType="ticket"
        />
      </div>
    </div>
  );
}
