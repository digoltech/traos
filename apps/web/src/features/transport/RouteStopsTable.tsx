"use client";

import { useState } from "react";
import { useMobileViewport } from "../../ui/useMobileViewport";
import { useTranslations } from "../../i18n/LocaleProvider";
import Link from "next/link";
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from "lucide-react";
import "../../styles/route-stops.css";

export type OrderedStop = {
  id: string;
  name: string;
  category?: "STOP" | "HOTEL" | "REST_STOP";
  city?: string | null;
  estimatedMinutesToDestination?: number | null;
  status?: string;
};

export function RouteStopsTable<T extends OrderedStop>({
  rows,
  onReorder,
  onRemove,
  busy = false,
  canReorder = true,
  detailLinks = false,
}: {
  rows: T[];
  onReorder: (rows: T[]) => void;
  onRemove?: (id: string) => void;
  busy?: boolean;
  canReorder?: boolean;
  detailLinks?: boolean;
}) {
  const [draggingId, setDraggingId] = useState("");
  const phone = useMobileViewport();
  const t = useTranslations();

  function move(sourceIndex: number, targetIndex: number) {
    if (
      sourceIndex === targetIndex ||
      targetIndex < 0 ||
      targetIndex >= rows.length
    )
      return;
    const next = [...rows];
    const [item] = next.splice(sourceIndex, 1);
    next.splice(targetIndex, 0, item);
    onReorder(next);
  }

  if (phone)
    return (
      <div className="mobile-record-list" role="region" aria-label={t("Stops")}>
        {rows.map((stop, index) => (
          <article className="mobile-record-card" key={stop.id}>
            <header>
              <div>
                <span>
                  {t("Stop")} {index + 1}
                </span>
                <div className="mobile-record-title">
                  {detailLinks ? (
                    <Link href={`/dashboard/stops/${stop.id}`}>
                      {stop.name}
                    </Link>
                  ) : (
                    stop.name
                  )}
                </div>
              </div>
            </header>
            <dl>
              <div>
                <dt>{t("City")}</dt>
                <dd>{stop.city || "—"}</dd>
              </div>
              <div><dt>Type</dt><dd>{stop.category === "HOTEL" ? "Hotel" : stop.category === "REST_STOP" ? "Rest stop" : "Stop"}</dd></div>
              <div>
                <dt>{t("Approx. to destination")}</dt>
                <dd>
                  {stop.estimatedMinutesToDestination == null
                    ? "—"
                    : `${stop.estimatedMinutesToDestination} ${t("min")}`}
                </dd>
              </div>
            </dl>
            <footer className="route-stop-row-actions">
              {canReorder && (
                <>
                  <button
                    type="button"
                    aria-label={`${t("Move up")} ${stop.name}`}
                    disabled={busy || index === 0}
                    onClick={() => move(index, index - 1)}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={`${t("Move down")} ${stop.name}`}
                    disabled={busy || index === rows.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    <ArrowDown size={16} />
                  </button>
                </>
              )}
              {onRemove && (
                <button
                  type="button"
                  aria-label={`${t("Remove stop")} ${stop.name}`}
                  disabled={busy}
                  onClick={() => onRemove(stop.id)}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </footer>
          </article>
        ))}
      </div>
    );
  return (
    <div
      className="route-stops-table-wrap"
      role="region"
      aria-label={t("Stops")}
      tabIndex={0}
    >
      <table className="route-stops-table">
        <thead>
          <tr>
            <th scope="col">Order</th>
            <th scope="col">Stop</th>
            <th scope="col">Type</th>
            <th scope="col">City</th>
            <th scope="col">Approx. to destination</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((stop, index) => (
            <tr
              key={stop.id}
              draggable={canReorder && !busy}
              className={draggingId === stop.id ? "is-dragging" : ""}
              onDragStart={(event) => {
                setDraggingId(stop.id);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", stop.id);
              }}
              onDragOver={(event) => {
                if (canReorder && !busy) event.preventDefault();
              }}
              onDrop={(event) => {
                event.preventDefault();
                const sourceId =
                  event.dataTransfer.getData("text/plain") || draggingId;
                const sourceIndex = rows.findIndex(
                  (row) => row.id === sourceId,
                );
                if (sourceIndex < 0) return;
                const after =
                  event.clientY >
                  event.currentTarget.getBoundingClientRect().top +
                    event.currentTarget.getBoundingClientRect().height / 2;
                const destination =
                  index +
                  (after ? 1 : 0) -
                  (sourceIndex < index + (after ? 1 : 0) ? 1 : 0);
                move(sourceIndex, destination);
                setDraggingId("");
              }}
              onDragEnd={() => setDraggingId("")}
            >
              <td>
                <span className="route-stop-order">
                  <GripVertical size={16} aria-hidden="true" /> {index + 1}
                </span>
              </td>
              <td>
                {detailLinks ? (
                  <Link href={`/dashboard/stops/${stop.id}`}>{stop.name}</Link>
                ) : (
                  <strong>{stop.name}</strong>
                )}
              </td>
              <td>{stop.category === "HOTEL" ? "Hotel" : stop.category === "REST_STOP" ? "Rest stop" : "Stop"}</td>
              <td>{stop.city || "—"}</td>
              <td>
                {stop.estimatedMinutesToDestination == null
                  ? "—"
                  : `${stop.estimatedMinutesToDestination} min`}
              </td>
              <td>
                <div className="route-stop-row-actions">
                  {canReorder && (
                    <>
                      <button
                        type="button"
                        aria-label={`Move ${stop.name} up`}
                        title="Move up"
                        disabled={busy || index === 0}
                        onClick={() => move(index, index - 1)}
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${stop.name} down`}
                        title="Move down"
                        disabled={busy || index === rows.length - 1}
                        onClick={() => move(index, index + 1)}
                      >
                        <ArrowDown size={15} />
                      </button>
                    </>
                  )}
                  {onRemove && (
                    <button
                      type="button"
                      className="route-stop-remove"
                      aria-label={`Remove ${stop.name}`}
                      title="Remove stop"
                      disabled={busy}
                      onClick={() => onRemove(stop.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                  {!canReorder && !onRemove && "—"}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
