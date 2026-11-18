"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Plus, Save } from "lucide-react";
import { useAuth } from "../auth/components/AuthProvider";
import { createRoute, getAgencies, type Route } from "../auth/services/api-client";
import { LocationInput } from "../../ui/LocationInput";
import { RecordPage, RecordSection } from "../../ui/RecordPage";
import { StepProgress } from "../../ui/StepProgress";
import { Button } from "../../ui/Button";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { generateRouteCode } from "./route-code";
import { RouteStopsTable } from "./RouteStopsTable";
import { StopEditorDialog, type StopDraft } from "./StopEditorDialog";
import "../../styles/route-stops.css";

type DraftStop = StopDraft & { id: string };

export function RouteCreateWizard({
  initialAgencyId,
  initialType,
  routeCodes = [],
  allowEmptyDestination = false,
  onSaved,
  onCancel,
}: {
  initialAgencyId?: string;
  initialType?: "TRANSPORT" | "TOUR";
  routeCodes?: string[];
  allowEmptyDestination?: boolean;
  onSaved?: (route: Route) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [agencyId, setAgencyId] = useState(initialAgencyId ?? "");
  const [routeType, setRouteType] = useState<"TRANSPORT" | "TOUR">(initialType ?? "TRANSPORT");
  const [agencies, setAgencies] = useState<{ id: string; name: string }[]>([]);
  const [name, setName] = useState("");
  const [source, setSource] = useState("");
  const [destination, setDestination] = useState("");
  const [description, setDescription] = useState("");
  const [stops, setStops] = useState<DraftStop[]>([]);
  const [addingStop, setAddingStop] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const destinationOptional = routeType === "TOUR" || allowEmptyDestination;
  const code = generateRouteCode(source, destination, destinationOptional && !destination.trim(), routeCodes);
  const effectiveAgencyId = user?.role === "SUPER_ADMIN" ? agencyId : user?.agencyId ?? agencyId;
  const canCreate = user?.role === "SUPER_ADMIN" || user?.permissions.includes("route:create");

  useEffect(() => {
    if (user?.role !== "SUPER_ADMIN") return;
    getAgencies()
      .then((rows) => setAgencies(rows as { id: string; name: string }[]))
      .catch(() => setError("Unable to load agencies."));
  }, [user?.role]);

  function continueToStops(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || !source.trim() || (!destinationOptional && !destination.trim()) || !code || !effectiveAgencyId) {
      setError("Complete the required route details before continuing.");
      return;
    }
    setError("");
    setStep(1);
  }

  async function create() {
    if (saving || !canCreate || !effectiveAgencyId) return;
    setSaving(true);
    setError("");
    try {
      const route = await createRoute({
        agencyId: effectiveAgencyId,
        type: routeType,
        name: name.trim(),
        code,
        source: source.trim(),
        destination: destination.trim(),
        description: description.trim(),
        stops: stops.map(({ name: stopName, city, category, pointType, timeOffset, estimatedMinutesFromOrigin, estimatedMinutesToDestination }) => ({
          name: stopName,
          city,
          category,
          ...(pointType && pointType !== "NONE" ? { pointType, timeOffset } : {}),
          estimatedMinutesFromOrigin,
          estimatedMinutesToDestination,
        })),
      });
      if (onSaved) onSaved(route);
      else {
        router.push(`/dashboard/routes/${route.id}`);
        router.refresh();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create route.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <RecordPage title="Add route" eyebrow="New route" description="Add route details, then arrange its stops." backHref="/dashboard/routes" onBack={onCancel}>
      {!canCreate ? <div className="state-message">You do not have permission to add routes.</div> : <>
        <StepProgress steps={[{ title: "Route details", description: "Name and locations" }, { title: "Stops", description: "Add and arrange stops" }]} current={step} label="Route setup steps" busy={saving} />
        {error && <div className="state-message state-error" role="alert">{error}</div>}
        {step === 0 ? (
          <ValidatedForm className="record-form" onSubmit={continueToStops}>
            <RecordSection title="Route details">
              <div className="record-form-grid">
                {user?.role === "SUPER_ADMIN" && <label><span>Agency <span className="record-required">*</span></span><select required value={agencyId} onChange={(event) => setAgencyId(event.target.value)}><option value="">Select agency</option>{agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}</select></label>}
                {!initialType && <label><span>Route for <span className="record-required">*</span></span><select value={routeType} onChange={(event) => setRouteType(event.target.value as "TRANSPORT" | "TOUR")}><option value="TRANSPORT">Normal trips</option><option value="TOUR">Tour packages</option></select></label>}
                <label><span>Route name <span className="record-required">*</span></span><input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} /></label>
                <label><span>Code <span className="record-required">*</span></span><input value={code} readOnly /><small className="record-help">Generated from the source and destination.</small></label>
                <label><span>Source <span className="record-required">*</span></span><LocationInput required value={source} onValueChange={setSource} kind="city" /></label>
                <label><span>Destination {!destinationOptional && <span className="record-required">*</span>}</span><LocationInput required={!destinationOptional} value={destination} onValueChange={setDestination} kind="city" /></label>
                <label className="route-create-wide"><span>Description</span><textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={3} /></label>
              </div>
            </RecordSection>
            <div className="record-form-footer">
              {onCancel ? <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button> : <Link className="button button-secondary" href="/dashboard/routes">Cancel</Link>}
              <Button type="submit">Continue to stops <ArrowRight size={16} /></Button>
            </div>
          </ValidatedForm>
        ) : <>
          <RecordSection title="Stops">
            <div className="route-create-stops-heading"><p>Add stops in travel order. Drag rows or use the arrows to change their order. {routeType === "TRANSPORT" ? "The source and destination are included automatically; additional stops are optional." : "Stops are optional."}</p><Button type="button" onClick={() => setAddingStop(true)} disabled={stops.length >= (routeType === "TRANSPORT" ? 98 : 100)}><Plus size={16} /> Add stop</Button></div>
            {routeType === "TRANSPORT" && <div className="route-default-endpoints"><div><strong>Boarding · Source</strong><span>{source}</span></div><div><strong>Drop-off · Destination</strong><span>{destination}</span></div></div>}
            {stops.length ? <RouteStopsTable rows={stops} onReorder={setStops} onRemove={(stopId) => setStops((rows) => rows.filter((stop) => stop.id !== stopId))} /> : <div className="route-stops-empty">{routeType === "TRANSPORT" ? "No additional stops. The source and destination are ready." : "No stops added yet. Add a stop now or create the route and add stops later."}</div>}
          </RecordSection>
          <div className="record-form-footer">
            <Button type="button" variant="secondary" onClick={() => setStep(0)} disabled={saving}><ArrowLeft size={16} /> Back</Button>
            <Button type="button" onClick={() => void create()} loading={saving}><Save size={16} /> Create route</Button>
          </div>
        </>}
      </>}
      {addingStop && <StopEditorDialog onClose={() => setAddingStop(false)} onSave={(stop) => setStops((rows) => [...rows, { ...stop, id: crypto.randomUUID() }])} />}
    </RecordPage>
  );
}
