"use client";
import { SortableTable } from "../../ui/SortableTable";
import { RequiredMark } from "../../ui/RequiredMark";
import { ValidatedForm } from "../../ui/ValidatedForm";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Building2, Plus, Search, X } from "lucide-react";
import { Button } from "../../ui/Button";
import { createAgency, getAgencies } from "../auth/services/api-client";

type AgencyRow = {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  status: string;
  branchCount: number;
  agentCount: number;
  updatedAt: string;
};

export function PlatformAgencies() {
  const [agencies, setAgencies] = useState<AgencyRow[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", slug: "", email: "" });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setAgencies((await getAgencies(search, status)) as AgencyRow[]);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load agencies",
      );
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 200);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    setError("");
    try {
      await createAgency(form);
      setForm({ name: "", slug: "", email: "" });
      setShowCreate(false);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to create agency",
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <>
      <div className="platform-page-heading">
        <div>
          <p>ACCOUNT LIFECYCLE</p>
          <h1>Agencies</h1>
          <span>
            Create customer accounts, review their structure, and control
            platform access.
          </span>
        </div>
      </div>
      {showCreate ? (
        <section className="platform-panel platform-create-panel">
          <div className="platform-panel-heading">
            <div>
              <p>NEW ACCOUNT</p>
              <h2>Create an agency</h2>
            </div>
            <button
              className="platform-icon-button"
              aria-label="Close form"
              onClick={() => setShowCreate(false)}
            >
              <X size={18} />
            </button>
          </div>
          <ValidatedForm className="platform-form-grid" onSubmit={submit}>
            <label>
              <span className="field-caption">
                Agency name
                <RequiredMark required />
              </span>
              <input
                required
                minLength={2}
                value={form.name}
                onChange={(event) => {
                  const name = event.target.value;
                  setForm((current) => ({
                    ...current,
                    name,
                    slug:
                      current.slug ||
                      name
                        .toLowerCase()
                        .trim()
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/(^-|-$)/g, ""),
                  }));
                }}
              />
            </label>
            <label>
              <span className="field-caption">
                Agency code
                <RequiredMark required />
              </span>
              <input
                required
                minLength={2}
                value={form.slug}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    slug: event.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9-]/g, ""),
                  }))
                }
              />
            </label>
            <label>
              Contact email
              <input
                type="email"
                value={form.email}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    email: event.target.value,
                  }))
                }
              />
            </label>
            <div className="platform-form-actions">
              <Button type="submit" loading={creating} loadingLabel="Creating…">
                Create agency
              </Button>
            </div>
          </ValidatedForm>
        </section>
      ) : null}
      {error ? (
        <p className="platform-alert" role="alert">
          {error}
        </p>
      ) : null}
      <section className="platform-panel">
        <div className="platform-filters">
          <label className="platform-search">
            <Search size={17} />
            <input
              aria-label="Search agencies"
              placeholder="Search name, code, or email"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label>
            <select
              aria-label="Filter by status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Suspended</option>
            </select>
          </label>
          <Button onClick={() => setShowCreate((value) => !value)}>
            <Plus size={17} /> New agency
          </Button>
        </div>
        {loading ? (
          <div className="platform-loading" aria-live="polite">
            Loading agencies…
          </div>
        ) : agencies.length ? (
          <div className="platform-table-wrap" role="region" aria-label="Agencies table" tabIndex={0}>
            <SortableTable className="platform-table">
              <thead>
                <tr>
                  <th>Agency</th>
                  <th>Status</th>
                  <th>Branches</th>
                  <th>Team</th>
                  <th>Last updated</th>
                  <th>Open</th>
                </tr>
              </thead>
              <tbody>
                {agencies.map((agency) => (
                  <tr key={agency.id}>
                    <td>
                      <span className="platform-table-title">
                        <Building2 size={17} />
                        <span>
                          <strong>{agency.name}</strong>
                          <small>
                            {agency.slug}
                            {agency.email ? ` · ${agency.email}` : ""}
                          </small>
                        </span>
                      </span>
                    </td>
                    <td>
                      <em
                        className={`platform-status platform-status-${agency.status.toLowerCase()}`}
                      >
                        {agency.status}
                      </em>
                    </td>
                    <td>{agency.branchCount}</td>
                    <td>{agency.agentCount}</td>
                    <td data-sort-value={new Date(agency.updatedAt).getTime()}>
                      {new Date(agency.updatedAt).toLocaleDateString()}
                    </td>
                    <td>
                      <Link
                        className="platform-row-link"
                        href={`/super-admin/dashboard/agencies/${agency.id}`}
                        aria-label={`Open ${agency.name}`}
                      >
                        <ArrowRight size={18} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </SortableTable>
          </div>
        ) : (
          <p className="platform-empty">No agencies match these filters.</p>
        )}
      </section>
    </>
  );
}
