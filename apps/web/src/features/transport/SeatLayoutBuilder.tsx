"use client";
import { localizeText } from "../../i18n/errors";
import { Translate } from "../../i18n/Translate";

import "../../styles/transport.css";

import { useEffect, useState } from "react";
import { Check, Save } from "lucide-react";
import { cn } from "../../lib/utils";
import { Badge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { PageHeader } from "../../ui/PageHeader";
import { SectionHeader } from "../../ui/SectionHeader";
import { RecordSkeleton } from "../../ui/Skeleton";
import { QuickAddOption } from "../../ui/QuickAddOption";
import { useAuth } from "../auth/components/AuthProvider";
import { QuickTripResourceModal } from "./QuickTripResourceModal";
import {
  getBuses,
  getSeatLayout,
  saveSeatLayout,
  type Bus,
} from "../auth/services/api-client";
import {
  createDefaultSeatLayout,
  SeatLayoutEditor,
  type SeatLayoutData,
} from "./SeatLayoutEditor";

export function SeatLayoutBuilder() {
  const { user } = useAuth();
  const [showAddBus, setShowAddBus] = useState(false);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [busId, setBusId] = useState("");
  const [layout, setLayout] = useState<SeatLayoutData>(() =>
    createDefaultSeatLayout(40),
  );
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getBuses({ limit: "100", status: "ACTIVE" })
      .then((data) => setBuses(data.data))
      .catch((cause) =>
        setError(
          cause instanceof Error
            ? cause.message
            : localizeText("Unable to load buses"),
        ),
      );
  }, []);

  const activeBus = buses.find((bus) => bus.id === busId);
  async function selectBus(id: string) {
    setBusId(id);
    setSaved(false);
    setError("");
    if (!id) return;
    setLoading(true);
    try {
      const current = await getSeatLayout(id);
      setLayout({ ...current, seatDetails: current.seatDetails ?? {} });
    } catch (cause) {
      setLayout(
        createDefaultSeatLayout(
          buses.find((bus) => bus.id === id)?.totalSeats ?? 40,
        ),
      );
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to load seat layout"),
      );
    } finally {
      setLoading(false);
    }
  }
  async function save() {
    if (!busId) return;
    setError("");
    try {
      await saveSeatLayout(busId, layout);
      setSaved(true);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : localizeText("Unable to save seat layout"),
      );
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="SEAT LAYOUT"
        title="Seat layout builder"
        description="Plan seats and berths, and set passenger rules for a bus."
      />
      {error && (
        <div className={cn("state-message state-error")} role="alert">
          {error}
        </div>
      )}
      <Card className="layout-setup-card">
        <SectionHeader
          eyebrow={<Translate text={"LAYOUT SETUP"} />}
          title={<Translate text={"Choose a bus"} />}
          action={
            activeBus ? (
              <Badge>
                {activeBus.totalSeats} <Translate text={"seats"} />
              </Badge>
            ) : undefined
          }
        />
        <label className="seat-layout-builder-style-64">
          <Translate text={"Bus"} />
          <select
            value={busId}
            onChange={(event) => { if (event.target.value === "__add_bus__") { setShowAddBus(true); return; } void selectBus(event.target.value); }}
          >
            <option value="">
              <Translate text={"Select a bus"} />
            </option>
            {buses.map((bus) => (
              <option key={bus.id} value={bus.id}>
                {bus.busNumber} · {bus.registrationNumber} ({bus.totalSeats}{" "}
                <Translate text={"seats)"} />
              </option>
            ))}
            {(user?.role === "SUPER_ADMIN" || user?.permissions.includes("bus:create")) && <QuickAddOption resource="bus" />}
          </select>
        </label>
      </Card>
      {busId ? (
        loading ? (
          <Card>
            <RecordSkeleton />
          </Card>
        ) : (
          <SeatLayoutEditor
            totalSeats={activeBus?.totalSeats ?? 40}
            busType={activeBus?.busType ?? "SEATER"}
            value={layout}
            onChange={(value) => {
              setLayout(value);
              setSaved(false);
            }}
          />
        )
      ) : (
        <Card>
          <div className={cn("state-message")}>
            <Translate text={"Select a bus to build its seat layout."} />
          </div>
        </Card>
      )}
      {busId && (
        <div className="seat-layout-builder-style-72">
          <Button onClick={() => void save()} disabled={loading}>
            <Save size={16} /> <Translate text={"Save layout"} />
          </Button>
        </div>
      )}
      {saved && (
        <p className={cn("save-confirmation")} role="status">
          <Check size={16} /> <Translate text={"Layout saved for"} />{" "}
          {activeBus?.busNumber}.
        </p>
      )}
      {showAddBus && <QuickTripResourceModal resource="bus" agencyId={user?.agencyId ?? ""} branchId={user?.branchId ?? ""} onClose={() => setShowAddBus(false)} onCreated={(record) => { const bus = record as Bus; setBuses((rows) => [bus, ...rows]); setShowAddBus(false); void selectBus(bus.id); }} />}
    </>
  );
}
