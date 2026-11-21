"use client";
import { useEffect } from "react";
import { X } from "lucide-react";
import { EntityRecordPage } from "../management/EntityRecordPage";
import { BusFormWorkspace } from "./BusFormWorkspace";
import { RouteCreateWizard } from "./RouteCreateWizard";
import type { Bus, Driver, Route } from "../auth/services/api-client";

type Resource = "route" | "bus" | "driver";
export function QuickTripResourceModal({ resource, agencyId, branchId, tripType = "TRANSPORT", initialOperatorId, routeCodes = [], onClose, onCreated }: { resource: Resource; agencyId: string; branchId: string; tripType?: "TRANSPORT" | "TOUR"; initialOperatorId?: string; routeCodes?: string[]; onClose:()=>void; onCreated:(record: Route|Bus|Driver)=>void }) {
  const heading=resource==="route"?"Add route":resource==="bus"?"Add bus":"Add driver";
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape" && !document.querySelector(".route-stop-dialog")) onClose(); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);
  return <div className="trip-modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
    <section className="trip-modal trip-quick-resource-modal" role="dialog" aria-modal="true" aria-labelledby="quick-resource-title">
      <button type="button" className="trip-modal-close" aria-label="Close" onClick={onClose}><X size={18}/></button>
      <div className="trip-quick-resource-heading"><span>QUICK CREATE</span><h2 id="quick-resource-title">{heading}</h2><p>{initialOperatorId && resource !== "route" ? `The new ${resource} will be assigned to this operator.` : `Complete the form below. The new ${resource} will be selected here when saved.`}</p></div>
      {resource === "bus" ? <BusFormWorkspace initialAgencyId={agencyId} initialBranchId={branchId} initialOperatorId={initialOperatorId} onSaved={(bus) => onCreated(bus)} onCancel={onClose} /> : resource === "route" ? <RouteCreateWizard initialAgencyId={agencyId} initialType={tripType} routeCodes={routeCodes} allowEmptyDestination={tripType === "TOUR"} onSaved={(route) => onCreated(route)} onCancel={onClose} /> : <EntityRecordPage resource="drivers" mode="new" initialAgencyId={agencyId} initialBranchId={branchId} initialOperatorId={initialOperatorId} onSaved={(record) => onCreated(record as unknown as Driver)} onCancel={onClose} />}
    </section>
  </div>;
}
