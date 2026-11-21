"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import {
  Calendar,
  Check,
  Clock,
  Compass,
  Copy,
  Download,
  MapPin,
  MessageCircle,
  Share2,
  ShieldCheck,
  Tag,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { getPublicTrip, type Trip } from "../../../src/features/auth/services/api-client";
import { createTripBrochurePdf } from "../../../src/features/transport/TripBrochure";
import { QrCode } from "../../../src/ui/QrCode";
import { useFormattingLocale } from "../../../src/i18n/format-client";
import { getWhatsAppShareUrl } from "../../../src/utils/whatsapp";
import { PublicSecurityFooter } from "../../../src/features/public/PublicSecurityFooter";
import "../../../src/styles/public-share.css";
import "../../../src/styles/share-modal.css";

export default function PublicTripSharePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const locale = useFormattingLocale();
  const cleanTripCode = id.replace(/^pub-/i, "");

  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [brochureBusy, setBrochureBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getPublicTrip(id)
      .then((res) => {
        if (!active) return;
        setTrip(res);
      })
      .catch((cause) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "Unable to load trip brochure");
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
      <div className="public-share-wrapper public-trip-share">
        <div className="public-share-container" style={{ textAlign: "center", padding: "4rem 1rem" }}>
          <div style={{ fontSize: "1.2rem", fontWeight: 600, color: "#64748b" }}>Loading tour & trip details...</div>
        </div>
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="public-share-wrapper public-trip-share">
        <div className="public-share-container" style={{ textAlign: "center", padding: "4rem 1rem" }}>
          <div className="public-share-card" style={{ padding: "3rem 1.5rem" }}>
            <XCircle size={48} color="#dc2626" style={{ margin: "0 auto 1rem" }} />
            <h2 style={{ fontSize: "1.5rem", fontWeight: 700, margin: "0 0 0.5rem" }}>Trip Not Found</h2>
            <p style={{ color: "#64748b", margin: "0 0 1.5rem" }}>
              {error || "The requested trip or tour package could not be found."}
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

  const tripCode = trip.tripCode || cleanTripCode;
  const isTour = trip.type === "TOUR";
  const agencyName = trip.agency?.name || "Traos Holidays & Transport";
  const title = trip.route?.name || (isTour ? "Tour Package" : "Scheduled Trip");
  const source = trip.route?.source || "Origin";
  const destination = trip.route?.destination || "Destination";
  const publicUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/pub-trip/pub-${tripCode}?share=true`
      : `https://traos.in/pub-trip/pub-${tripCode}?share=true`;

  const shareText = `🌟 *${title}*\n${agencyName}\n*Route:* ${source} ➔ ${destination}\n*Depart:* ${new Date(trip.travelDate).toLocaleDateString(locale)}${trip.returnDate ? ` · *Return:* ${new Date(trip.returnDate).toLocaleDateString(locale)}` : ""}\n*Starting Fare:* ₹${Number(trip.fare || 0).toLocaleString("en-IN")}\n*View Brochure & Itinerary:* ${publicUrl}`;
  const whatsappUrl = getWhatsAppShareUrl({ message: shareText });

  const handleDownloadBrochure = async () => {
    if (brochureBusy || !trip) return;
    setBrochureBusy(true);
    try {
      const pdf = await createTripBrochurePdf({
        type: trip.type,
        agencyName,
        tripCode: trip.tripCode,
        routeName: trip.route?.name || (isTour ? "Tour package" : "Scheduled trip"),
        source: trip.route?.source || "Origin",
        destination: trip.route?.destination || "Destination",
        travelDate: trip.travelDate,
        returnDate: trip.returnDate || undefined,
        durationDays: trip.durationDays,
        capacity: trip.capacity,
        itinerary: (trip.itinerary ?? []).map((stop) => ({
          kind: stop.kind ?? undefined,
          title: stop.title ?? undefined,
          place: stop.place ?? undefined,
          dayNumber: stop.dayNumber,
          visitDate: stop.visitDate ?? undefined,
          arrivalTime: stop.arrivalTime ?? undefined,
          departureTime: stop.departureTime ?? undefined,
          overnight: stop.overnight ?? undefined,
          notes: stop.notes ?? undefined,
        })),
        prices: (trip.prices ?? []).map((p) => ({
          ...p,
          basis: p.basis ?? "Per person",
          kind: p.kind ?? "STANDARD",
        })),
      });

      pdf.save(`${tripCode}-brochure.pdf`);
    } catch (cause) {
      console.error("Brochure PDF generation error:", cause);
    } finally {
      setBrochureBusy(false);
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

  const handleShareBrochure = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title,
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
    <div className="public-share-wrapper public-trip-share">
      <div className="public-share-container">
        {/* Brand Bar */}
        <div className="public-brand-bar">
          <div className="public-brand-title">
            <span>{agencyName}</span>
          </div>
          <span className="public-brand-badge">
            <ShieldCheck size={14} /> Official Verified {isTour ? "Tour Brochure" : "Trip"}
          </span>
        </div>

        {/* Main Brochure Card */}
        <article className="public-share-card">
          {/* Header Banner */}
          <div className="public-card-header">
            <div className="public-card-header-left">
              <span className="public-card-subtitle">{isTour ? "Official Tour Package" : "Scheduled Trip Service"}</span>
              <h1 className="public-card-title">{title}</h1>
              <span className="public-card-subtitle">Trip Code: {tripCode}</span>
            </div>
            <div className="public-card-header-right">
              <span className="public-status-badge">
                <Tag size={14} /> ₹{Number(trip.fare || 0).toLocaleString("en-IN")}
                <span style={{ fontSize: "0.75rem", fontWeight: 400, opacity: 0.85 }}> / seat</span>
              </span>
            </div>
          </div>

          {/* Journey Stations */}
          <div className="public-journey-bar">
            <div className="public-journey-station">
              <span className="label">Origin</span>
              <span className="city">{source}</span>
              <span className="sub">
                {new Date(trip.travelDate).toLocaleDateString(locale, {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </span>
            </div>

            <div className="public-journey-arrow">
              <span>➔</span>
              {trip.departureTime && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 3, marginTop: 4 }}>
                  <Clock size={12} />
                  {new Date(trip.departureTime).toLocaleTimeString(locale, {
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
              <span className="sub">
                {trip.returnDate
                  ? `Return: ${new Date(trip.returnDate).toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" })}`
                  : trip.durationDays
                    ? `${trip.durationDays} Days Duration`
                    : "Scheduled Service"}
              </span>
            </div>
          </div>

          {/* Overview Highlights */}
          <div className="public-tour-highlights">
            <div className="public-highlight-box">
              <Calendar size={18} className="public-highlight-icon" />
              <div>
                <div className="label">Travel Dates</div>
                <div className="value">
                  {new Date(trip.travelDate).toLocaleDateString(locale, { month: "short", day: "numeric" })}
                  {trip.returnDate ? ` – ${new Date(trip.returnDate).toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" })}` : ""}
                </div>
              </div>
            </div>

            <div className="public-highlight-box">
              <Compass size={18} className="public-highlight-icon" />
              <div>
                <div className="label">Trip Type</div>
                <div className="value">{isTour ? "Guided Tour Package" : "Intercity Express"}</div>
              </div>
            </div>

            <div className="public-highlight-box">
              <Users size={18} className="public-highlight-icon" />
              <div>
                <div className="label">Coach / Capacity</div>
                <div className="value">
                  {trip.bus?.busType?.replaceAll("_", " ") || (trip.capacity ? `${trip.capacity} Seats` : "Available")}
                </div>
              </div>
            </div>
          </div>

          {/* Itinerary Timeline */}
          {trip.itinerary && trip.itinerary.length > 0 && (
            <section className="public-section">
              <h2 className="public-section-title">
                <Compass size={18} /> Tour Itinerary ({trip.itinerary.length} Stops)
              </h2>
              <div className="public-itinerary-timeline">
                {trip.itinerary.map((stop, index) => (
                  <div key={stop.id || index} className="public-itinerary-item">
                    <div className="public-itinerary-badge">Day {stop.dayNumber || index + 1}</div>
                    <div className="public-itinerary-content">
                      <div className="public-itinerary-title">{stop.title || stop.place || "Scheduled Stop"}</div>
                      {stop.place && <div className="public-itinerary-place">{stop.place}</div>}
                      {(stop.arrivalTime || stop.departureTime) && (
                        <div className="public-itinerary-times">
                          {stop.arrivalTime && (
                            <span>
                              Arrive: {new Date(stop.arrivalTime).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}
                            </span>
                          )}
                          {stop.departureTime && (
                            <span>
                              Depart: {new Date(stop.departureTime).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}
                            </span>
                          )}
                        </div>
                      )}
                      {stop.overnight && (
                        <div className="public-itinerary-overnight">Overnight stay: {stop.overnight}</div>
                      )}
                      {stop.notes && <p className="public-itinerary-notes">{stop.notes}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Pricing Options */}
          {trip.prices && trip.prices.length > 0 && (
            <section className="public-section">
              <h2 className="public-section-title">
                <Tag size={18} /> Pricing & Package Options
              </h2>
              <div className="public-prices-grid">
                {trip.prices.map((p, idx) => (
                  <div key={p.id || idx} className="public-price-card">
                    <div className="public-price-card-label">{p.label}</div>
                    <div className="public-price-card-amount">₹{Number(p.amount).toLocaleString("en-IN")}</div>
                    {p.basis && <div className="public-price-card-basis">{p.basis}</div>}
                    {p.details && <div className="public-price-card-details">{p.details}</div>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Coach & Amenities */}
          {trip.bus && (
            <section className="public-section">
              <h2 className="public-section-title">Coach Specifications</h2>
              <div className="public-details-grid">
                <div className="public-detail-item">
                  <span className="label">Bus Model</span>
                  <span className="value">
                    {[trip.bus.make, trip.bus.model].filter(Boolean).join(" ") || "Deluxe Coach"}
                  </span>
                </div>
                <div className="public-detail-item">
                  <span className="label">Category</span>
                  <span className="value">{trip.bus.busType?.replaceAll("_", " ") || "Standard"}</span>
                </div>
                <div className="public-detail-item">
                  <span className="label">Climate Comfort</span>
                  <span className="value">{trip.bus.climate === "AC" ? "Air Conditioned (AC)" : "Non-AC"}</span>
                </div>
                <div className="public-detail-item">
                  <span className="label">Total Seats</span>
                  <span className="value">{trip.bus.totalSeats || trip.capacity || "—"} Seats</span>
                </div>
              </div>
            </section>
          )}

          {/* Action Toolbar */}
          <div className="public-action-bar">
            <button
              type="button"
              className="public-btn public-btn-primary"
              onClick={handleDownloadBrochure}
              disabled={brochureBusy}
            >
              <Download size={16} />
              {brochureBusy ? "Generating PDF..." : "Download PDF Brochure"}
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="public-btn public-btn-whatsapp"
            >
              <MessageCircle size={16} /> Share on WhatsApp
            </a>

            <button
              type="button"
              className="public-btn public-btn-secondary"
              onClick={handleShareBrochure}
            >
              <Share2 size={16} /> Share Brochure
            </button>
          </div>
        </article>

        {/* Share Modal Dialog */}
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
                  <h3>Share Brochure — {tripCode}</h3>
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
                            title,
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
                      Scan with any smartphone camera to open and share this brochure instantly.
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
          agencyPhone={trip.agency?.phone}
          agencyEmail={trip.agency?.email}
          documentType="trip"
        />
      </div>
    </div>
  );
}
