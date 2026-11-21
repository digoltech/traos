"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpRight, Eye, GripVertical, Pencil, Plus } from "lucide-react";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { DataTable } from "../../ui/DataTable";
import { RecordOwnershipCell } from "../../ui/RecordOwnershipCell";
import "../../styles/record-ownership.css";
import { RestoreRecordButton } from "../../ui/RestoreRecordButton";
import { configurePoint, createStop, getRoute, getRouteStops, reorderRouteStops, restoreTransportRecord, updateStop, type Route, type Stop } from "../auth/services/api-client";
import { StopEditorDialog } from "./StopEditorDialog";
import { StopDetailsModal } from "./StopDetailsModal";
import "../../styles/route-stops.css";

function stopUse(stop: Stop) {
  if (stop.category === "HOTEL" || stop.category === "REST_STOP") return "Break stop";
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
  const [route, setRoute] = useState<Route | null>(null);
  const [visibility, setVisibility] = useState("active");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Stop | null>(null);
  const [viewing, setViewing] = useState<{ stop: Stop; order: number } | null>(null);
  const [draggingId, setDraggingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  useEffect(() => {
    let active = true;
    void getRoute(routeId).then((data) => {
      if (active) setRoute(data);
    }).catch(() => {});
    return () => { active = false; };
  }, [routeId]);

  function isMainEndpoint(stop: Stop): { isEndpoint: boolean; reason?: string } {
    if (visibility !== "active") return { isEndpoint: false };
    const activeStops = stops.filter((s) => !s.deletedAt && s.status === "ACTIVE");
    if (!activeStops.length) return { isEndpoint: false };

    const same = (a?: string | null, b?: string | null) =>
      Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());
    const hasPoint = (s: Stop, pt: "BOARDING" | "DROP_OFF") =>
      s.points.some((p) => p.status === "ACTIVE" && (p.pointType === pt || p.pointType === "BOTH"));

    const isFirst = activeStops[0]?.id === stop.id;
    const isSource = route?.source
      ? (same(stop.name, route.source) || same(stop.city, route.source)) && hasPoint(stop, "BOARDING")
      : false;

    if (isFirst || isSource) {
      return { isEndpoint: true, reason: "The main boarding point cannot be deleted." };
    }

    const isLast = activeStops.length > 1 && activeStops[activeStops.length - 1]?.id === stop.id;
    const isDest = route?.destination
      ? (same(stop.name, route.destination) || same(stop.city, route.destination)) && hasPoint(stop, "DROP_OFF")
      : false;

    if (isLast || isDest) {
      return { isEndpoint: true, reason: "The main drop-off point cannot be deleted." };
    }

    return { isEndpoint: false };
  }

  function apply(rows: Stop[]) {
    setStops(rows);
    if (visibility === "active") onChange?.(rows);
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
      apply(await getRouteStops(routeId, visibility));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to refresh stops.");
    }
  }
  useEffect(() => {
    let active = true;
    void getRouteStops(routeId, visibility).then((rows) => {
      if (!active) return;
      setStops(rows);
      if (visibility === "active") onChangeRef.current?.(rows);
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : "Unable to refresh stops.");
    });
    return () => { active = false; };
  }, [routeId, visibility]);

  return <>
    {error && <p className="state-message state-error" role="alert">{error}</p>}
    <DataTable
      mobileCards
      compactCards
      className="ownership-table stops-ownership-table"
      title="Stops"
      data={stops}
      rowKey={(stop) => stop.id}
      hideSearch
      hideSorting
      initialPageSize={100}
      deletionResource={canDelete && visibility === "active" ? "stops" : undefined}
      canSelectRow={(stop) => !isMainEndpoint(stop).isEndpoint}
      cannotSelectTooltip={(stop) => isMainEndpoint(stop).reason ?? "This stop cannot be deleted."}
      onBulkDeleteComplete={() => void refresh()}
      filters={[
        { id: "visibility", label: "Records", value: visibility, onChange: setVisibility,
          options: [{ value: "active", label: "Active records" }, { value: "deleted", label: "Deleted records" }, { value: "all", label: "All records" }] },
        {
          id: "branch",
          label: "Branch",
          allLabel: "All branches",
          options: [{ value: "Agency-wide", label: "Agency-wide" }, ...Array.from(new Set(stops.flatMap((s) => s.branchNames ?? []).filter(Boolean))).sort().map((b) => ({ value: b, label: b }))],
          matches: (s, val) => !val || (val === "Agency-wide" ? true : (s.branchNames?.includes(val) ?? false)),
        },
        {
          id: "employee",
          label: "Employee name",
          allLabel: "All employees",
          options: Array.from(new Set(stops.map((s) => s.addedBy).filter((x): x is string => Boolean(x)))).sort().map((e) => ({ value: e, label: e })),
          matches: (s, val) => !val || (s.addedBy?.toLowerCase().includes(val.toLowerCase()) ?? false),
        },
      ]}
      toolbarActions={canAdd && visibility === "active" ? <Button type="button" onClick={() => setAdding(true)}><Plus size={16} /> Add stop</Button> : undefined}
      emptyMessage="No stops yet. Add the first stop to this route."
      columns={[
        { id: "order", header: "Order", exportValue: (stop) => stops.findIndex((row) => row.id === stop.id) + 1 },
        { id: "stop", header: "Stop · city", exportValue: (stop) => `${stop.name} · ${stop.city ?? ""}` },
        { id: "category", header: "Type · status", exportValue: (stop) => `${stop.category ?? "STOP"} · ${stop.status}` },
        { id: "use", header: "Stop use", exportValue: stopUse },
        { id: "time", header: "Approx. to destination", exportValue: (stop) => stop.estimatedMinutesToDestination == null ? "" : `${stop.estimatedMinutesToDestination} min` },
        { id: "ownership", header: "Branch · added by", exportValue: (stop) => `Agency-wide · ${stop.addedBy ?? "Unknown"}` },
        { id: "actions", header: "Actions" },
      ]}
      renderRow={(stop, selectionCell: ReactNode) => {
        const index = stops.findIndex((row) => row.id === stop.id);
        return <tr
          key={stop.id}
          draggable={canUpdate && !busy && visibility === "active"}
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
          <td><div className="record-ownership-cell">{stop.deletedAt ? <strong>{stop.name}</strong> : <button type="button" className="text-link" style={{ background: "none", border: 0, padding: 0, font: "inherit", fontWeight: 600, cursor: "pointer", textAlign: "left" }} onClick={() => setViewing({ stop, order: index + 1 })}>{stop.name}</button>}<small>{stop.city || "City not set"}</small></div></td>
          <td><div className="record-ownership-cell"><span>{stop.category === "HOTEL" ? "Hotel" : stop.category === "REST_STOP" ? "Rest stop" : "Stop"}</span><Badge>{stop.deletedAt ? "Deleted" : stop.status}</Badge></div></td>
          <td>{stopUse(stop)}</td>
          <td>{stop.estimatedMinutesToDestination == null ? "—" : `${stop.estimatedMinutesToDestination} min`}</td>
          <td><RecordOwnershipCell agencyWide addedBy={stop.addedBy} /></td>
          <td className="data-table-actions-cell route-stop-actions-cell"><div className="route-stop-row-actions">
            {stop.deletedAt ? (canDelete && <RestoreRecordButton deletedAt={stop.deletedAt} purgeAt={stop.purgeAt} onRestore={async()=>{await restoreTransportRecord("stops",stop.id);await refresh();}} />) : canUpdate && <>
              <span className="route-stop-move-actions" aria-label="Reorder stop">
                <button type="button" aria-label={`Move ${stop.name} up`} title="Move up" disabled={busy || index === 0} onClick={() => move(index, index - 1)}><ArrowUp size={15} /></button>
                <button type="button" aria-label={`Move ${stop.name} down`} title="Move down" disabled={busy || index === stops.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={15} /></button>
              </span>
              <button type="button" className="route-stop-edit-button" onClick={() => setEditing(stop)}><Pencil size={14} /> Edit</button>
            </>}
            {!stop.deletedAt && <button type="button" className="route-stop-view-link" onClick={() => setViewing({ stop, order: index + 1 })}><Eye size={14} aria-hidden="true" /> View</button>}
          </div></td>
        </tr>;
      }}
    />
    {adding && <StopEditorDialog onClose={() => setAdding(false)} onSave={async (stop) => {
      const { pointType, timeOffset, ...details } = stop;
      const created = await createStop(routeId, {
        ...details,
        ...(pointType && pointType !== "NONE" ? { pointType, timeOffset } : {}),
      });
      apply([...stops, created]);
    }} />}
    {editing && <StopEditorDialog initialStop={editing} onClose={() => setEditing(null)} onSave={async (values) => {
      await updateStop(editing.id, {
        name: values.name,
        city: values.city,
        category: values.category,
        estimatedMinutesFromOrigin: values.estimatedMinutesFromOrigin,
        estimatedMinutesToDestination: values.estimatedMinutesToDestination,
        status: values.status,
      });
      const activePoints = editing.points.filter((point) => point.status === "ACTIVE");
      const desiredUse = values.pointType ?? "NONE";
      const originalUse = activePoints.some((point) => point.pointType === "BOTH") ||
        activePoints.some((point) => point.pointType === "BOARDING") && activePoints.some((point) => point.pointType === "DROP_OFF")
        ? "BOTH" : activePoints[0]?.pointType ?? "NONE";
      const currentPoint = editing.points.find((point) => point.pointType === desiredUse);
      const offsetChanged = currentPoint ? (currentPoint.timeOffset ?? null) !== (values.timeOffset ?? null) : values.timeOffset != null;
      if (desiredUse !== originalUse || offsetChanged) {
        for (const point of activePoints) {
          if (point.pointType !== desiredUse) await configurePoint(editing.id, { pointType: point.pointType, status: "INACTIVE" });
        }
        if (desiredUse !== "NONE") await configurePoint(editing.id, { pointType: desiredUse, timeOffset: values.timeOffset, status: "ACTIVE" });
      }
      apply(await getRouteStops(routeId, visibility));
    }} />}
    {viewing && (
      <StopDetailsModal
        stop={viewing.stop}
        order={viewing.order}
        onClose={() => setViewing(null)}
        onEdit={
          canUpdate && !viewing.stop.deletedAt
            ? () => {
                const stopToEdit = viewing.stop;
                setViewing(null);
                setEditing(stopToEdit);
              }
            : undefined
        }
      />
    )}
  </>;
}
