"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Download, ExternalLink, MessageCircle, QrCode as QrIcon, Send, Share2, X } from "lucide-react";
import type { BookingRecord } from "../auth/services/api-client";
import {
  formatBookingWhatsAppMessage,
  getWhatsAppShareUrl,
  sanitizePhoneForWhatsApp,
} from "../../utils/whatsapp";
import { QrCode } from "../../ui/QrCode";
import { createTicketDocument } from "@traos/shared/ticket";
import { downloadTicketPdf } from "./ticket-export";
import { useFormattingLocale } from "../../i18n/format-client";
import "../../styles/share-modal.css";

type BookingShareModalProps = {
  booking: BookingRecord | null;
  onClose: () => void;
};

export function BookingShareModal({ booking, onClose }: BookingShareModalProps) {
  const locale = useFormattingLocale();
  const [recipientPhone, setRecipientPhone] = useState("");
  const [message, setMessage] = useState("");
  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [publicUrl, setPublicUrl] = useState("");
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!booking) return;
    const defaultPhone =
      booking.passengers?.[0]?.phone ||
      (booking as unknown as { customerPhone?: string }).customerPhone ||
      "";
    setRecipientPhone(sanitizePhoneForWhatsApp(defaultPhone));
    setMessage(formatBookingWhatsAppMessage(booking));

    if (typeof window !== "undefined") {
      setPublicUrl(`${window.location.origin}/pub-ticket/pub-${booking.pnr}?share=true`);
    }
  }, [booking]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (!booking) return null;

  const customerUrl = getWhatsAppShareUrl({
    phone: recipientPhone,
    message,
  });

  const generalUrl = getWhatsAppShareUrl({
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

  const handleDownloadPdf = async () => {
    if (!booking || downloading) return;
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

  return (
    <div
      className="share-dialog-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-booking-title"
    >
      <div className="share-dialog-card">
        <header className="share-dialog-header">
          <div className="share-dialog-title-wrap">
            <Share2 size={18} color="#15803d" />
            <h3 id="share-booking-title">Share Ticket — PNR {booking.pnr}</h3>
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
          {/* Public Link Box */}
          <div className="share-field-group">
            <label>Public Shareable Customer Link</label>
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
              Anyone with this link can view and download this e-ticket without logging in.
            </small>
          </div>

          {/* QR Code Section */}
          {publicUrl && (
            <div className="share-qr-section">
              <QrCode value={publicUrl} size={84} />
              <div className="share-qr-info">
                <strong>Instant Mobile QR Scan</strong>
                <span>Customers can scan this QR code directly from their mobile camera to view and save their e-ticket.</span>
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: "inline-flex", alignItems: "center", gap: 4, marginTop: 4, color: "#2563eb", fontSize: "0.8rem", textDecoration: "none", fontWeight: 600 }}
                >
                  Open public ticket <ExternalLink size={12} />
                </a>
              </div>
            </div>
          )}

          {/* WhatsApp Direct Phone */}
          <div className="share-field-group">
            <label htmlFor="share-recipient-phone">Customer WhatsApp Mobile Number</label>
            <div className="share-phone-input-wrap">
              <span className="share-phone-prefix">+</span>
              <input
                id="share-recipient-phone"
                type="tel"
                className="share-phone-input"
                placeholder="Country code + Mobile (e.g. 919876543210)"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
              />
            </div>
          </div>

          {/* Message Preview */}
          <div className="share-field-group">
            <label htmlFor="share-message-text">Message Preview</label>
            <textarea
              id="share-message-text"
              className="share-message-preview"
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
        </div>

        <footer className="share-dialog-footer">
          <a
            href={recipientPhone ? customerUrl : generalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="share-whatsapp-btn"
            onClick={() => {
              setTimeout(onClose, 400);
            }}
          >
            <MessageCircle size={19} />
            {recipientPhone ? "Send to Customer on WhatsApp" : "Share on WhatsApp"}
          </a>

          <div className="share-secondary-actions">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              title="Download official PDF ticket"
            >
              <Download size={15} />
              {downloading ? "Generating..." : "Download PDF"}
            </button>

            <button
              type="button"
              onClick={handleCopyText}
              className={copiedText ? "share-copied-pill" : ""}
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
