"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BusFront, Route, UserRound, X } from "lucide-react";
import { getBranchesPage, getBuses, getDrivers, updateTrip, type Bus, type Driver, type Trip } from "../auth/services/api-client";
import { BranchMultiSelect } from "../../ui/BranchMultiSelect";
import { fetchAllPages } from "../../ui/fetch-all-pages";
import { useModalFocus } from "../../ui/useModalFocus";
import "../../styles/trip-assignment.css";

type Resource = "bus" | "driver" | "branch";

export function TripAssignmentModal({ trip, initialResource, agencyId, onClose, onSaved }: {
  trip: Trip;
  initialResource: Resource;
  agencyId: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([trip.branch]);
  const [buses, setBuses] = useState<Bus[]>(trip.bus ? [trip.bus] : []);
  const [drivers, setDrivers] = useState<Driver[]>(trip.driver ? [trip.driver] : []);
  const [branchIds, setBranchIds] = useState<string[]>(trip.branchIds?.length ? trip.branchIds : [trip.branch.id]);
  const [primaryBranchId, setPrimaryBranchId] = useState(trip.branch.id);
  const [busId, setBusId] = useState(trip.bus?.id ?? "");
  const [driverId, setDriverId] = useState(trip.driver?.id ?? "");
  const [loading, setLoading] = useState(Boolean(agencyId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(agencyId ? "" : "Unable to identify this trip's agency.");
  const dialogRef = useRef<HTMLElement>(null);
  const close = useCallback(() => { if (!saving) onClose(); }, [onClose, saving]);
  useModalFocus(true, dialogRef, close);

  useEffect(() => {
    if (!agencyId) return;
    let active = true;
    void Promise.all([
      fetchAllPages((page) => getBranchesPage(agencyId, page, "", "ACTIVE")),
      fetchAllPages((page) => getBuses({ page: String(page), limit: "100", status: "ACTIVE" })),
      fetchAllPages((page) => getDrivers({ page: String(page), limit: "100", status: "ACTIVE" })),
    ]).then(([branchRows, busRows, driverRows]) => {
      if (!active) return;
      setBranches(branchRows.map((branch) => ({ id: branch.id, name: branch.name ?? "Unnamed branch" })));
      setBuses(busRows);
      setDrivers(driverRows);
    }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load assignment choices."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [agencyId]);

  const busOptions = buses.filter((bus) => bus.branch.id === primaryBranchId || bus.branchIds?.includes(primaryBranchId));
  const driverOptions = drivers.filter((driver) => driver.branch.id === primaryBranchId || driver.branchIds?.includes(primaryBranchId));

  function changePrimary(id: string) {
    setPrimaryBranchId(id);
    if (busId && !buses.some((bus) => bus.id === busId && (bus.branch.id === id || bus.branchIds?.includes(id)))) setBusId("");
    if (driverId && !drivers.some((driver) => driver.id === driverId && (driver.branch.id === id || driver.branchIds?.includes(id)))) setDriverId("");
  }

  function changeBranches(ids: string[]) {
    setBranchIds(ids);
    if (!ids.includes(primaryBranchId)) changePrimary(ids[0] ?? "");
  }

  async function save() {
    if (!branchIds.length || !primaryBranchId || !branchIds.includes(primaryBranchId)) { setError("Select at least one branch and choose a primary branch."); return; }
    setSaving(true); setError("");
    try {
      await updateTrip(trip.id, { branchId: primaryBranchId, branchIds, busId: busId || null, driverId: driverId || null });
      await onSaved();
      onClose();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save trip assignments."); }
    finally { setSaving(false); }
  }

  return <div className="trip-assignment-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
    <section className="trip-assignment-dialog" role="dialog" aria-modal="true" aria-labelledby="trip-assignment-title" ref={dialogRef} tabIndex={-1} aria-busy={loading || saving}>
      <header><div><span className="eyebrow">TRIP RESOURCES · {trip.tripCode}</span><h2 id="trip-assignment-title">{initialResource === "branch" ? "Edit trip branches" : `${trip[initialResource] ? "Edit" : "Assign"} ${initialResource}`}</h2><p>Choose the branches, bus, and driver used for this trip.</p></div><button type="button" aria-label="Close assignment editor" onClick={close} disabled={saving}><X size={20} /></button></header>
      <div className="trip-assignment-body">
        <div className="trip-assignment-section"><div className="trip-assignment-section-title"><Route size={18} /><div><strong>Branches</strong><span>Multiple branches can access this trip. The primary branch determines available buses and drivers.</span></div></div><BranchMultiSelect branches={branches} selectedIds={branchIds} onChange={changeBranches} currentBranchId={trip.branch.id} required /><label className="trip-assignment-field">Primary branch<select value={primaryBranchId} onChange={(event) => changePrimary(event.target.value)} disabled={loading}><option value="">Choose primary branch</option>{branches.filter((branch) => branchIds.includes(branch.id)).map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label></div>
        <div className="trip-assignment-resource-grid"><label className="trip-assignment-field"><span><BusFront size={17} /> Bus</span><select value={busId} onChange={(event) => setBusId(event.target.value)} disabled={loading || !primaryBranchId}><option value="">No bus assigned</option>{busOptions.map((bus) => <option key={bus.id} value={bus.id}>{bus.busNumber}{bus.registrationNumber ? ` · ${bus.registrationNumber}` : ""}</option>)}</select></label><label className="trip-assignment-field"><span><UserRound size={17} /> Driver</span><select value={driverId} onChange={(event) => setDriverId(event.target.value)} disabled={loading || !primaryBranchId}><option value="">No driver assigned</option>{driverOptions.map((driver) => <option key={driver.id} value={driver.id}>{driver.firstName} {driver.lastName}</option>)}</select></label></div>
        {loading && <p className="trip-assignment-help" role="status">Loading branches, buses, and drivers…</p>}
        {error && <p className="state-message state-error" role="alert">{error}</p>}
      </div>
      <footer><button type="button" className="button button-secondary" onClick={close} disabled={saving}>Cancel</button><button type="button" className="button button-primary" onClick={() => void save()} disabled={loading || saving || !branchIds.length || !primaryBranchId}>{saving ? "Saving…" : "Save assignments"}</button></footer>
    </section>
  </div>;
}
