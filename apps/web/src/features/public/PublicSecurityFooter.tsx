"use client";

import { useState } from "react";
import Link from "next/link";
import { ShieldCheck, Lock, FileText, ExternalLink, X, Info, CheckCircle2 } from "lucide-react";

interface PublicSecurityFooterProps {
  agencyName?: string;
  agencyPhone?: string | null;
  agencyEmail?: string | null;
  documentType?: "ticket" | "trip";
}

export function PublicSecurityFooter({
  agencyName = "Traos Transport",
  agencyPhone,
  agencyEmail,
  documentType = "ticket",
}: PublicSecurityFooterProps) {
  const [activeModal, setActiveModal] = useState<"privacy" | "terms" | null>(null);

  return (
    <>
      <footer className="public-security-footer">
        {/* Trust & Security Badges Strip */}
        <div className="public-trust-strip">
          <div className="public-trust-item">
            <Lock size={15} className="text-emerald-600" />
            <span>256-Bit SSL Encrypted</span>
          </div>
          <div className="public-trust-item">
            <ShieldCheck size={15} className="text-blue-600" />
            <span>Customer Data Protected (PII Masked)</span>
          </div>
          <div className="public-trust-item">
            <CheckCircle2 size={15} className="text-slate-600" />
            <span>Official Verified {documentType === "ticket" ? "E-Ticket" : "Brochure"}</span>
          </div>
        </div>

        {/* Security & Privacy Disclaimer */}
        <div className="public-privacy-notice">
          <Info size={14} className="public-privacy-notice-icon" />
          <p>
            This public link is provided for convenience. Passenger contact numbers and email addresses are automatically masked in accordance with data privacy regulations.
          </p>
        </div>

        {/* Policy Links & Support */}
        <div className="public-footer-links-row">
          <div className="public-footer-policy-links">
            <button
              type="button"
              className="public-footer-link-btn"
              onClick={() => setActiveModal("privacy")}
            >
              <FileText size={13} />
              Privacy Policy
            </button>
            <span className="public-footer-sep">·</span>
            <button
              type="button"
              className="public-footer-link-btn"
              onClick={() => setActiveModal("terms")}
            >
              <FileText size={13} />
              Terms & Conditions
            </button>
          </div>

          <div className="public-footer-support">
            {agencyPhone || agencyEmail ? (
              <span>
                Support: {[agencyPhone, agencyEmail].filter(Boolean).join(" · ")}
              </span>
            ) : (
              <span>Issued by {agencyName}</span>
            )}
          </div>
        </div>

        {/* Platform Attribution */}
        <div className="public-footer-bottom">
          <span>
            Powered by <strong>Traos</strong> · DigolTech Transport Management Platform
          </span>
        </div>
      </footer>

      {/* Quick-View Privacy Policy Modal */}
      {activeModal === "privacy" && (
        <div className="public-modal-backdrop" onClick={() => setActiveModal(null)}>
          <div
            className="public-modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="privacy-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="public-modal-header">
              <div className="flex items-center gap-2">
                <ShieldCheck size={20} className="text-blue-600" />
                <h3 id="privacy-modal-title" className="public-modal-title">
                  Privacy Policy & Data Protection
                </h3>
              </div>
              <button
                type="button"
                className="public-modal-close"
                onClick={() => setActiveModal(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="public-modal-body">
              <h4>1. Protection of Passenger Contact Information (PII)</h4>
              <p>
                To prevent unsolicited contact and identity tracking, passenger telephone numbers and email addresses are automatically masked on all publicly shareable links (e.g. <code>+91 98•••• ••09</code>). Full details are restricted to authorized booking agency staff.
              </p>

              <h4>2. Information Stored on This Document</h4>
              <p>
                This document contains travel logistics including departure and arrival locations, travel dates, passenger names, seat assignments, and fare totals required for travel verification and boarding clearance.
              </p>

              <h4>3. No Payment Card Storage</h4>
              <p>
                Traos and booking operators do not store raw credit or debit card numbers on public records. All financial transactions are secured in compliance with data security standards.
              </p>

              <h4>4. Your Rights</h4>
              <p>
                Passengers have the right to request access to or correction of their travel records by contacting the issuing agency directly or through the platform privacy center.
              </p>
            </div>

            <div className="public-modal-footer">
              <Link
                href="/privacy-policy"
                target="_blank"
                className="public-btn public-btn-secondary"
                style={{ fontSize: "0.85rem", padding: "0.5rem 0.9rem" }}
              >
                Full Privacy Policy <ExternalLink size={13} />
              </Link>
              <button
                type="button"
                className="public-btn public-btn-primary"
                style={{ fontSize: "0.85rem", padding: "0.5rem 1rem" }}
                onClick={() => setActiveModal(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick-View Terms & Conditions Modal */}
      {activeModal === "terms" && (
        <div className="public-modal-backdrop" onClick={() => setActiveModal(null)}>
          <div
            className="public-modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="terms-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="public-modal-header">
              <div className="flex items-center gap-2">
                <FileText size={20} className="text-slate-700" />
                <h3 id="terms-modal-title" className="public-modal-title">
                  Terms & Conditions
                </h3>
              </div>
              <button
                type="button"
                className="public-modal-close"
                onClick={() => setActiveModal(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="public-modal-body">
              <h4>1. Validity of E-Ticket / Confirmation</h4>
              <p>
                This e-ticket / confirmation voucher is valid solely for the passenger(s), travel route, date, and service indicated. It is non-transferable once issued.
              </p>

              <h4>2. Identification Requirement at Boarding</h4>
              <p>
                Every traveller must present a valid government-issued photo ID card (such as Aadhaar, Driving License, Voter ID, or Passport) matching the passenger name at boarding or tour check-in.
              </p>

              <h4>3. Boarding Time & Reporting</h4>
              <p>
                Passengers are required to report at the assigned boarding point at least 20 minutes prior to scheduled departure. Operators are not liable for delayed arrivals.
              </p>

              <h4>4. Cancellations, Rescheduling & Refunds</h4>
              <p>
                Cancellation fees and refund eligibility are subject to the specific fare rules of the issuing agency. Cancelled tickets are permanently invalidated and cannot be used for travel.
              </p>
            </div>

            <div className="public-modal-footer">
              <Link
                href="/terms-and-conditions"
                target="_blank"
                className="public-btn public-btn-secondary"
                style={{ fontSize: "0.85rem", padding: "0.5rem 0.9rem" }}
              >
                Full Terms & Conditions <ExternalLink size={13} />
              </Link>
              <button
                type="button"
                className="public-btn public-btn-primary"
                style={{ fontSize: "0.85rem", padding: "0.5rem 1rem" }}
                onClick={() => setActiveModal(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
