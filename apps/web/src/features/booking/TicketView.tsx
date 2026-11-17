"use client";
import { useState } from "react";
import { CheckCircle2, Download } from "lucide-react";
import {
  createTicketDocument,
  renderTicketMarkup,
} from "@traos/shared/ticket";
import type { BookingRecord } from "../auth/services/api-client";
import { useTranslations } from "../../i18n/LocaleProvider";
import { useFormattingLocale } from "../../i18n/format-client";
import { Button } from "../../ui/Button";
import { downloadTicketPdf } from "./ticket-export";
import "../../styles/ticket.css";
export function TicketView({
  booking,
  confirmed = false,
}: {
  booking: BookingRecord;
  confirmed?: boolean;
}) {
  const t = useTranslations();
  const locale = useFormattingLocale();
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  async function download() {
    if (downloading) return;
    setDownloading(true);
    setDownloadError("");
    try {
      await downloadTicketPdf(createTicketDocument(booking), "standard", locale, t);
    } catch (cause) {
      setDownloadError(cause instanceof Error ? cause.message : "Unable to download ticket");
    } finally {
      setDownloading(false);
    }
  }
  return (
    <div className="ticket-view">
      {confirmed && booking.status === "CONFIRMED" && booking.trip.status !== "CANCELLED" && (
        <div className="ticket-success" role="status">
          <CheckCircle2 size={28} />
          <div className="ticket-success-copy">
            <strong>{t("Booking confirmed")}</strong>
            <p>
              {t(
                booking.trip.type === "TOUR"
                  ? "Your tour places are reserved. Save or print the confirmation."
                  : "Your seats are reserved. Save or print the ticket for boarding.",
              )}
            </p>
          </div>
          <Button className="ticket-success-download" variant="secondary" loading={downloading} disabled={downloading} onClick={() => void download()}>
            <Download size={16} aria-hidden="true" />
            {t(downloading ? "Downloading…" : "Download ticket")}
          </Button>
        </div>
      )}
      {downloadError && <p className="state-message state-error" role="alert">{t(downloadError)}</p>}
      <div
        className="ticket-document"
        dangerouslySetInnerHTML={{
          __html: renderTicketMarkup(
            createTicketDocument(booking),
            "standard",
            locale,
            t,
          ),
        }}
      />
    </div>
  );
}
