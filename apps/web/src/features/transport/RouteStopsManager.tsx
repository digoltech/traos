"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, GripVertical, Plus } from "lucide-react";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { DataTable } from "../../ui/DataTable";
import { EditRecordLink } from "../../ui/RecordPage";
import { createStop, getRoute, reorderRouteStops, type Stop } from "../auth/services/api-client";
import { StopEditorDialog } from "./StopEditorDialog";
import "../../styles/route-stops.css";

function stopUse(stop: Stop) {
  const points = stop.points.filter((point) => point.status === "ACTIVE");
  if (points.some((point) => point.pointType === "BOTH") ||
      (points.some((point) => point.pointType === "BOARDING") && points.some((point) => point.pointType === "DROP_OFF")))
    return "Boarding & drop-off";
  if (points.some((point) => point.pointType === "BOARDING")) return "Boarding";
  if (points.some((point) => point.pointType === "DROP_OFF")) return "Drop-off";
  return "Not set";
}

export function RouteStopsManager({
  routeId,
  initialStops,
  canAdd,
  canUpdate,
  canDelete,
  onChange,
}: {
  routeId: string;
  initialStops: Stop[];
  canAdd: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  onChange?: (stops: Stop[]) => void;
}) {
  const [stops, setStops] = useState(initialStops);
  const [adding, setAdding] = useState(false);
  const [draggingId, setDraggingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function apply(rows: Stop[]) {
    setStops(rows);
    onChange?.(rows);
  }

  async function reorder(next: Stop[]) {
    if (!canUpdate || busy || next.every((stop, index) => stop.id === stops[index]?.id)) return;
    const previous = stops;
    apply(next);
    setBusy(true);
    setError("");
    try {
      apply(await reorderRouteStops(routeId, next.map((stop) => stop.id)));
    } catch (cause) {
      apply(previous);
      setError(cause instanceof Error ? cause.message : "Unable to reorder stops.");
    } finally {
      setBusy(false);
    }
  }

  function move(sourceIndex: number, targetIndex: number) {
    if (sourceIndex === targetIndex || targetIndex < 0 || targetIndex >= stops.length) return;
    const next = [...stops];
    const [stop] = next.splice(sourceIndex, 1);
    next.splice(targetIndex, 0, stop);
    void reorder(next);
  }

  async function refresh() {
    try {
      apply((await getRoute(routeId)).stops);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to refresh stops.");
    }
  }

  return <>
    {error && <p className="state-message state-error" role="alert">{error}</p>}
    <DataTable
      mobileCards
      title="Stops"
      data={stops}
      rowKey={(stop) => stop.id}
      hideSearch
      hideSorting
      initialPageSize={100}
      deletionResource={canDelete ? "stops" : undefined}
      onBulkDeleteComplete={() => void refresh()}
      toolbarActions={canAdd ? <Button type="button" onClick={() => setAdding(true)}><Plus size={16} /> Add stop</Button> : undefined}
      emptyMessage="No stops yet. Add the first stop to this route."
      columns={[
        { id: "order", header: "Order", exportValue: (stop) => stops.findIndex((row) => row.id === stop.id) + 1 },
        { id: "stop", header: "Stop", exportValue: (stop) => stop.name },
        { id: "city", header: "City", exportValue: (stop) => stop.city ?? "" },
        { id: "use", header: "Stop use", exportValue: stopUse },
        { id: "time", header: "Approx. to destination", exportValue: (stop) => stop.estimatedMinutesToDestination == null ? "" : `${stop.estimatedMinutesToDestination} min` },
        { id: "status", header: "Status", exportValue: (stop) => stop.status },
        { id: "actions", header: "Actions" },
      ]}
      renderRow={(stop, selectionCell: ReactNode) => {
        const index = stops.findIndex((row) => row.id === stop.id);
        return <tr
          key={stop.id}
          draggable={canUpdate && !busy}
          className={draggingId === stop.id ? "route-stop-dragging" : ""}
          onDragStart={(event) => { setDraggingId(stop.id); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", stop.id); }}
          onDragOver={(event) => { if (canUpdate && !busy) event.preventDefault(); }}
          onDrop={(event) => {
            event.preventDefault();
            if (!canUpdate || busy) return;
            const from = stops.findIndex((row) => row.id === (event.dataTransfer.getData("text/plain") || draggingId));
            const to = stops.findIndex((row) => row.id === stop.id);
            if (from < 0 || to < 0) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const after = event.clientY > rect.top + rect.height / 2;
            const target = to + (after ? 1 : 0) - (from < to + (after ? 1 : 0) ? 1 : 0);
            move(from, target);
            setDraggingId("");
          }}
          onDragEnd={() => setDraggingId("")}
        >
          {selectionCell}
          <td><span className="route-stop-order"><GripVertical size={16} aria-hidden="true" /> {index + 1}</span></td>
          <td><Link className="text-link" href={`/dashboard/stops/${stop.id}`}>{stop.name}</Link></td>
          <td>{stop.city || "—"}</td>
          <td>{stopUse(stop)}</td>
          <td>{stop.estimatedMinutesToDestination == null ? "—" : `${stop.estimatedMinutesToDestination} min`}</td>
          <td><Badge>{stop.status}</Badge></td>
          <td className="data-table-actions-cell"><div className="route-stop-row-actions">
            {canUpdate && <>
              <button type="button" aria-label={`Move ${stop.name} up`} title="Move up" disabled={busy || index === 0} onClick={() => move(index, index - 1)}><ArrowUp size={15} /></button>
              <button type="button" aria-label={`Move ${stop.name} down`} title="Move down" disabled={busy || index === stops.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={15} /></button>
              <EditRecordLink href={`/dashboard/stops/${stop.id}/edit`} />
            </>}
            {!canUpdate && "—"}
          </div></td>
        </tr>;
      }}
    />
    {adding && <StopEditorDialog onClose={() => setAdding(false)} onSave={async (stop) => {
      const created = await createStop(routeId, stop);
      apply([...stops, created]);
    }} />}
  </>;
}
