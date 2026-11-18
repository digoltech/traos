"use client";

import { useEffect } from "react";
import { X, Pencil, MapPin, Clock3, Tag, CheckCircle2 } from "lucide-react";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Translate } from "../../i18n/Translate";
import { useTranslations } from "../../i18n/LocaleProvider";
import type { Stop } from "../auth/services/api-client";
import "../../styles/route-stops.css";

function stopUse(stop: Stop) {
  if (stop.category === "HOTEL" || stop.category === "REST_STOP") return "Break stop";
  const points = stop.points.filter((point) => point.status === "ACTIVE");
  if (
    points.some((point) => point.pointType === "BOTH") ||
    (points.some((point) => point.pointType === "BOARDING") &&
      points.some((point) => point.pointType === "DROP_OFF"))
  )
    return "Boarding & drop-off";
  if (points.some((point) => point.pointType === "BOARDING")) return "Boarding";
  if (points.some((point) => point.pointType === "DROP_OFF")) return "Drop-off";
  return "Not set";
}

export function StopDetailsModal({
  stop,
  order,
  onClose,
  onEdit,
}: {
  stop: Stop;
  order?: number;
  onClose: () => void;
  onEdit?: () => void;
}) {
  const t = useTranslations();

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  const activePoints = stop.points?.filter((p) => p.status === "ACTIVE") ?? [];

  return (
    <div
      className="route-stop-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="route-stop-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="route-stop-detail-title"
        style={{ width: "min(560px, 100%)", padding: "28px" }}
      >
        <header
          style={{
            marginBottom: "16px",
            paddingBottom: "14px",
            borderBottom: "1px solid var(--line)",
          }}
        >
          <div>
            <span className="route-stop-eyebrow">
              <Translate text="Route stop details" />
            </span>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                marginTop: "4px",
              }}
            >
              <h2 id="route-stop-detail-title" style={{ margin: 0, fontSize: "1.35rem" }}>
                {stop.name}
              </h2>
              <Badge>{stop.deletedAt ? "Deleted" : stop.status}</Badge>
            </div>
            <p style={{ marginTop: "4px", color: "var(--muted, #64748b)" }}>
              {stop.city ? `${stop.city}` : "Stop on route"}
              {order ? ` · Stop #${order}` : ""}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            style={{ cursor: "pointer" }}
          >
            <X size={20} />
          </button>
        </header>

        <div style={{ display: "grid", gap: "1.25rem", marginTop: "1rem" }}>
          {/* Key details grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: "12px 16px",
              padding: "16px",
              borderRadius: "12px",
              background: "var(--surface-subtle, #f8fafc)",
              border: "1px solid var(--line, #e2e8f0)",
            }}
          >
            <div>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  color: "var(--muted, #64748b)",
                  display: "block",
                }}
              >
                City
              </span>
              <strong
                style={{
                  fontSize: "14px",
                  color: "var(--ink, #0f172a)",
                  display: "flex",
                  alignItems: "center",
                  gap: "5px",
                  marginTop: "2px",
                }}
              >
                <MapPin size={15} style={{ color: "var(--brand, #c62828)" }} />
                {stop.city || "—"}
              </strong>
            </div>

            <div>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  color: "var(--muted, #64748b)",
                  display: "block",
                }}
              >
                Stop category
              </span>
              <strong
                style={{
                  fontSize: "14px",
                  color: "var(--ink, #0f172a)",
                  display: "flex",
                  alignItems: "center",
                  gap: "5px",
                  marginTop: "2px",
                }}
              >
                <Tag size={15} style={{ color: "var(--brand, #c62828)" }} />
                {stop.category === "HOTEL"
                  ? "Hotel"
                  : stop.category === "REST_STOP"
                    ? "Rest stop"
                    : "Standard stop"}
              </strong>
            </div>

            <div>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  color: "var(--muted, #64748b)",
                  display: "block",
                }}
              >
                Purpose / Stop use
              </span>
              <strong
                style={{
                  fontSize: "14px",
                  color: "var(--ink, #0f172a)",
                  display: "flex",
                  alignItems: "center",
                  gap: "5px",
                  marginTop: "2px",
                }}
              >
                <CheckCircle2 size={15} style={{ color: "var(--success, #059669)" }} />
                {stopUse(stop)}
              </strong>
            </div>

            <div>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  color: "var(--muted, #64748b)",
                  display: "block",
                }}
              >
                Order sequence
              </span>
              <strong
                style={{
                  fontSize: "14px",
                  color: "var(--ink, #0f172a)",
                  display: "block",
                  marginTop: "2px",
                }}
              >
                Stop #{order ?? stop.sequence}
              </strong>
            </div>

            {stop.address && (
              <div style={{ gridColumn: "1 / -1" }}>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    color: "var(--muted, #64748b)",
                    display: "block",
                  }}
                >
                  Address
                </span>
                <span
                  style={{
                    fontSize: "13px",
                    color: "var(--ink, #0f172a)",
                    marginTop: "2px",
                    display: "block",
                  }}
                >
                  {stop.address}
                </span>
              </div>
            )}
          </div>

          {/* Timings card */}
          <div
            style={{
              padding: "16px",
              borderRadius: "12px",
              background: "var(--surface, #ffffff)",
              border: "1px solid var(--line, #e2e8f0)",
              display: "grid",
              gap: "8px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "12px",
                fontWeight: 700,
                textTransform: "uppercase",
                color: "var(--brand, #c62828)",
              }}
            >
              <Clock3 size={15} />
              Estimated timings
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "12px",
                marginTop: "4px",
              }}
            >
              <div>
                <span style={{ fontSize: "11px", color: "var(--muted, #64748b)", display: "block" }}>
                  From route origin
                </span>
                <strong style={{ fontSize: "14px" }}>
                  {stop.estimatedMinutesFromOrigin != null
                    ? `${stop.estimatedMinutesFromOrigin} min`
                    : "Not specified"}
                </strong>
              </div>

              <div>
                <span style={{ fontSize: "11px", color: "var(--muted, #64748b)", display: "block" }}>
                  Approx. to destination
                </span>
                <strong style={{ fontSize: "14px" }}>
                  {stop.estimatedMinutesToDestination != null
                    ? `${stop.estimatedMinutesToDestination} min`
                    : "Not specified"}
                </strong>
              </div>
            </div>
          </div>

          {/* Active Points breakdown */}
          {activePoints.length > 0 && (
            <div
              style={{
                padding: "16px",
                borderRadius: "12px",
                background: "var(--surface, #ffffff)",
                border: "1px solid var(--line, #e2e8f0)",
                display: "grid",
                gap: "8px",
              }}
            >
              <div
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  color: "var(--brand, #c62828)",
                }}
              >
                Configured points ({activePoints.length})
              </div>

              <div style={{ display: "grid", gap: "6px", marginTop: "4px" }}>
                {activePoints.map((point, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      background: "var(--surface-subtle, #f8fafc)",
                      fontSize: "13px",
                    }}
                  >
                    <span>
                      <strong>{point.pointType.replaceAll("_", " ")}</strong>
                    </span>
                    <span style={{ color: "var(--muted, #64748b)" }}>
                      {point.timeOffset != null
                        ? `Offset: ${point.timeOffset} min`
                        : "No time offset"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <footer
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "8px",
            marginTop: "1.5rem",
            paddingTop: "14px",
            borderTop: "1px solid var(--line)",
          }}
        >
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("Close")}
          </Button>
          {onEdit && (
            <Button
              type="button"
              onClick={() => {
                onClose();
                onEdit();
              }}
            >
              <Pencil size={15} />
              {t("Edit stop")}
            </Button>
          )}
        </footer>
      </section>
    </div>
  );
}
