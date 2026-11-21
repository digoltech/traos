"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Download, ExternalLink, Eye, MessageCircle, Share2, X } from "lucide-react";
import type { Trip } from "../auth/services/api-client";
import {
  formatTripWhatsAppMessage,
  getWhatsAppShareUrl,
  sanitizePhoneForWhatsApp,
} from "../../utils/whatsapp";
import { createTripBrochurePdf } from "./TripBrochure";
import { QrCode } from "../../ui/QrCode";
import "../../styles/share-modal.css";

type TripShareModalProps = {
  trip: Trip | null;
  agencyName?: string;
  onClose: () => void;
};

export function TripShareModal({
  trip,
  agencyName = "Traos Transport",
  onClose,
}: TripShareModalProps) {
  const [recipientPhone, setRecipientPhone] = useState("");
  const [message, setMessage] = useState("");
  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [publicUrl, setPublicUrl] = useState("");
  const [brochureBusy, setBrochureBusy] = useState(false);
  const [brochureError, setBrochureError] = useState("");

  useEffect(() => {
    if (!trip) return;
    setMessage(formatTripWhatsAppMessage(trip));

    if (typeof window !== "undefined") {
      const code = trip.tripCode || trip.id;
      const cleanCode = String(code).replace(/^pub-/i, "");
      setPublicUrl(`${window.location.origin}/pub-trip/pub-${cleanCode}?share=true`);
    }
  }, [trip]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (!trip) return null;

  const isTour = trip.type === "TOUR";
  const title = trip.route?.name || (isTour ? "Tour Package" : "Scheduled Trip");

  const whatsappUrl = getWhatsAppShareUrl({
    phone: recipientPhone || undefined,
    message,
  });

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleCopyLink = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handlePdfAction = async (action: "download" | "preview") => {
    if (brochureBusy || !trip) return;
    setBrochureBusy(true);
    setBrochureError("");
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
        prices: trip.prices ?? [],
      });

      if (action === "download") {
        pdf.save(`${trip.tripCode}-brochure.pdf`);
      } else {
        const pdfUrl = URL.createObjectURL(pdf.output("blob"));
        window.open(pdfUrl, "_blank");
      }
    } catch (cause) {
      setBrochureError(
        cause instanceof Error ? cause.message : "Unable to generate brochure PDF.",
      );
    } finally {
      setBrochureBusy(false);
    }
  };

  return (
    <div
      className="share-dialog-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-trip-title"
    >
      <div className="share-dialog-card">
        <header className="share-dialog-header">
          <div className="share-dialog-title-wrap">
            <Share2 size={18} color="#15803d" />
            <h3 id="share-trip-title">
              Share {isTour ? "Tour Package" : "Trip"} — {trip.tripCode}
            </h3>
          </div>
          <button
            type="button"
            className="share-dialog-close"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </header>

        <div className="share-dialog-body">
          <div
            style={{
              padding: "0.6rem 0.85rem",
              borderRadius: "8px",
              background: "var(--surface-subtle, #f1f5f9)",
              fontSize: "0.85rem",
            }}
          >
            <strong>{title}</strong>
            <div style={{ color: "var(--muted-foreground, #64748b)", marginTop: "2px" }}>
              {trip.route?.source} ➔ {trip.route?.destination} · {trip.tripCode}
            </div>
          </div>

          {/* Public Link Box */}
          <div className="share-field-group">
            <label>Public Shareable Brochure Link</label>
            <div className="share-link-box">
              <input
                type="text"
                readOnly
                className="share-link-input"
                value={publicUrl}
              />
              <button
                type="button"
                className={`share-link-copy-btn ${copiedLink ? "copied" : ""}`}
                onClick={handleCopyLink}
              >
                {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                {copiedLink ? "Link Copied!" : "Copy Link"}
              </button>
            </div>
            <small style={{ color: "var(--muted-foreground, #64748b)", fontSize: "0.78rem" }}>
              Anyone with this link can view the tour brochure, itinerary, and pricing without logging in.
            </small>
          </div>

          {/* QR Code Section */}
          {publicUrl && (
            <div className="share-qr-section">
              <QrCode value={publicUrl} size={84} />
              <div className="share-qr-info">
                <strong>Promotional QR Code</strong>
                <span>Customers can scan this directly to view itinerary highlights and download the brochure on their phones.</span>
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: "inline-flex", alignItems: "center", gap: 4, marginTop: 4, color: "#2563eb", fontSize: "0.8rem", textDecoration: "none", fontWeight: 600 }}
                >
                  Open public brochure <ExternalLink size={12} />
                </a>
              </div>
            </div>
          )}

          <div className="share-field-group">
            <label htmlFor="share-trip-recipient">Recipient WhatsApp (Optional)</label>
            <div className="share-phone-input-wrap">
              <span className="share-phone-prefix">+</span>
              <input
                id="share-trip-recipient"
                type="tel"
                className="share-phone-input"
                placeholder="Country code + Mobile (e.g. 919876543210)"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
              />
            </div>
          </div>

          <div className="share-field-group">
            <label htmlFor="share-trip-message">Brochure Text Preview</label>
            <textarea
              id="share-trip-message"
              className="share-message-preview"
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>

          {brochureError && (
            <div
              style={{
                color: "#dc2626",
                fontSize: "0.825rem",
                padding: "0.4rem 0.6rem",
                background: "#fef2f2",
                borderRadius: "6px",
              }}
            >
              {brochureError}
            </div>
          )}
        </div>

        <footer className="share-dialog-footer">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="share-whatsapp-btn"
            onClick={() => {
              setTimeout(onClose, 400);
            }}
          >
            <MessageCircle size={19} />
            {recipientPhone ? "Send Brochure on WhatsApp" : "Share Brochure on WhatsApp"}
          </a>

          <div className="share-secondary-actions">
            <button
              type="button"
              disabled={brochureBusy}
              onClick={() => void handlePdfAction("download")}
              title="Download print-ready PDF brochure"
            >
              <Download size={15} />
              {brochureBusy ? "Preparing..." : "PDF Brochure"}
            </button>

            <button
              type="button"
              disabled={brochureBusy}
              onClick={() => void handlePdfAction("preview")}
              title="Preview PDF brochure in a new tab"
            >
              <Eye size={15} />
              Preview PDF
            </button>

            <button
              type="button"
              onClick={handleCopyText}
              className={copiedText ? "share-copied-pill" : ""}
              title="Copy text brochure and link to clipboard"
            >
              {copiedText ? <Check size={15} /> : <Copy size={15} />}
              {copiedText ? "Copied!" : "Copy Text"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
