"use client";
import { ValidatedForm } from "../../ui/ValidatedForm";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { FileClock, Search } from "lucide-react";
import { Button } from "../../ui/Button";
import { getAuditLogs } from "../auth/services/api-client";

type AuditRow = Awaited<ReturnType<typeof getAuditLogs>>[number] & {
  agency?: { id: string; name: string } | null;
};
export function PlatformAudit() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [filters, setFilters] = useState({ action: "", entityType: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRows(
        (await getAuditLogs(
          Object.fromEntries(
            Object.entries(filters).filter(([, value]) => value),
          ),
        )) as AuditRow[],
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load audit history",
      );
    } finally {
      setLoading(false);
    }
  }, [filters]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  function submit(event: FormEvent) {
    event.preventDefault();
    setFilters({ action: action.trim(), entityType: entityType.trim() });
  }
  return (
    <>
      <div className="platform-page-heading">
        <div>
          <p>GOVERNANCE</p>
          <h1>Audit history</h1>
          <span>
            Review activity recorded across every agency on the platform.
          </span>
        </div>
      </div>
      {error ? (
        <p className="platform-alert" role="alert">
          {error}
        </p>
      ) : null}
      <section className="platform-panel">
        <ValidatedForm className="platform-audit-filters" onSubmit={submit}>
          <label>
            Action
            <input
              value={action}
              onChange={(event) => setAction(event.target.value)}
              placeholder="e.g. SUBSCRIPTION"
            />
          </label>
          <label>
            Record type
            <input
              value={entityType}
              onChange={(event) => setEntityType(event.target.value)}
              placeholder="e.g. Booking"
            />
          </label>
          <Button type="submit" variant="secondary">
            <Search size={16} /> Apply filters
          </Button>
        </ValidatedForm>
      </section>
      <section className="platform-panel">
        {loading ? (
          <div className="platform-loading">Loading audit history…</div>
        ) : rows.length ? (
          <div className="platform-audit-list">
            {rows.map((row) => (
              <article key={row.id}>
                <span className="platform-audit-icon">
                  <FileClock size={17} />
                </span>
                <div>
                  <strong>{row.action.replaceAll("_", " ")}</strong>
                  <p>
                    {row.agency?.name ?? "Platform"} · {row.entityType}
                    {row.branch?.name ? ` · ${row.branch.name}` : ""}
                  </p>
                  <small>
                    {row.actor
                      ? `${row.actor.firstName} ${row.actor.lastName}`
                      : "System"}{" "}
                    · {new Date(row.createdAt).toLocaleString()}
                  </small>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="platform-empty">
            No audit records match these filters.
          </p>
        )}
      </section>
    </>
  );
}
