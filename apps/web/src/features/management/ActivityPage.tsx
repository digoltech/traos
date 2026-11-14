"use client";
import { MobileFilterPanel } from "../../ui/MobileFilterPanel";
import { SortableTable } from "../../ui/SortableTable";
import { ValidatedForm } from "../../ui/ValidatedForm";
import { LocalizedValue } from "../../i18n/LocalizedValue";
import { localizeText } from "../../i18n/errors";
import { getFormattingLocale } from "../../i18n/format-client";
import { Translate } from "../../i18n/Translate";

import "../../styles/activity.css";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  FilterX,
  SlidersHorizontal,
  X,
  Search,
  UserRound,
} from "lucide-react";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { PageHeader } from "../../ui/PageHeader";
import { SectionHeader } from "../../ui/SectionHeader";
import { SkeletonList } from "../../ui/Skeleton";
import { useAuth } from "../auth/components/AuthProvider";
import { getBranches, getAuditLogs } from "../auth/services/api-client";

type ActivityRow = Awaited<ReturnType<typeof getAuditLogs>>[number];
type Filters = {
  branchId: string;
  from: string;
  to: string;
  actorId: string;
  action: string;
  entityType: string;
};
const emptyFilters: Filters = {
  branchId: "",
  from: "",
  to: "",
  actorId: "",
  action: "",
  entityType: "",
};

function formatAction(action: string) {
  return action
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function ActivityPage() {
  const { user } = useAuth();
  const branchScoped = user?.roleScope === "BRANCH";
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    if (!user?.agencyId || branchScoped) return;
    let active = true;
    void getBranches(user.agencyId)
      .then((value) => {
        if (active) setBranches(value as { id: string; name: string }[]);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user?.agencyId, branchScoped]);
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [actors, setActors] = useState<{ id: string; name: string }[]>([]);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [applied, setApplied] = useState<Filters>(emptyFilters);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const hasFilters = Object.values(applied).some(Boolean);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError("");
      try {
        const result = await getAuditLogs(
          {
            ...(applied.branchId ? { branchId: applied.branchId } : {}),
            ...(applied.from
              ? { from: new Date(`${applied.from}T00:00:00`).toISOString() }
              : {}),
            ...(applied.to
              ? { to: new Date(`${applied.to}T23:59:59.999`).toISOString() }
              : {}),
            ...(applied.actorId ? { actorId: applied.actorId } : {}),
            ...(applied.action ? { action: applied.action } : {}),
            ...(applied.entityType ? { entityType: applied.entityType } : {}),
          },
          signal,
        );
        if (signal?.aborted) return;
        setRows(result);
        if (!hasFilters) {
          setActors(
            Array.from(
              new Map(
                result
                  .filter((row) => row.actor)
                  .map((row) => [
                    row.actor!.id,
                    {
                      id: row.actor!.id,
                      name: `${row.actor!.firstName} ${row.actor!.lastName}`,
                    },
                  ]),
              ).values(),
            ).sort((a, b) => a.name.localeCompare(b.name)),
          );
        }
      } catch (cause) {
        if (signal?.aborted) return;
        setError(
          cause instanceof Error
            ? cause.message
            : localizeText("Unable to load agency activity."),
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [applied, hasFilters],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => void load(controller.signal), 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [load]);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (filters.from && filters.to && filters.from > filters.to) {
      setError(localizeText("The start date must be before the end date."));
      return;
    }
    setApplied({
      ...filters,
      action: filters.action.trim(),
      entityType: filters.entityType.trim(),
    });
  }

  function clear() {
    setFilters(emptyFilters);
    setApplied(emptyFilters);
    setError("");
  }

  function removeFilter(key: keyof Filters) {
    setFilters((current) => ({ ...current, [key]: "" }));
    setApplied((current) => ({ ...current, [key]: "" }));
    setError("");
  }
  const filterLabels: Record<keyof Filters, string> = {
    branchId: "Branch",
    from: "From date",
    to: "To date",
    actorId: "Team member",
    action: "Action",
    entityType: "Record type",
  };
  const activeFilters = (Object.keys(applied) as (keyof Filters)[]).filter(
    (key) => applied[key],
  );
  const pendingChanges = (Object.keys(filters) as (keyof Filters)[]).some(
    (key) => filters[key].trim() !== applied[key],
  );
  function filterValue(key: keyof Filters) {
    if (key === "branchId")
      return (
        branches.find((branch) => branch.id === applied[key])?.name ??
        applied[key]
      );
    if (key === "actorId")
      return (
        actors.find((actor) => actor.id === applied[key])?.name ?? applied[key]
      );
    if (key === "from" || key === "to")
      return new Date(`${applied[key]}T12:00:00`).toLocaleDateString(
        getFormattingLocale(),
        { day: "numeric", month: "short", year: "numeric" },
      );
    return key === "action" ? formatAction(applied[key]) : applied[key];
  }

  return (
    <>
      <PageHeader
        eyebrow="ACTIVITY"
        title={branchScoped ? "Branch activity" : "Agency activity"}
        description={
          branchScoped
            ? "Review changes made in your assigned branch."
            : "Review agency activity and filter changes by branch."
        }
      />
      <MobileFilterPanel count={activeFilters.length}>
      <Card className="activity-filter-card">
        <SectionHeader
          eyebrow={<Translate text={"FILTERS"} />}
          title={<Translate text={"Filter activity"} />}
          description={
            <Translate
              text={
                "Narrow the timeline by date, team member, action or record."
              }
            />
          }
          action={
            hasFilters ? (
              <button type="button" className="activity-clear" onClick={clear}>
                <FilterX size={16} /> <Translate text={"Clear filters"} />
              </button>
            ) : undefined
          }
        />
        <p className="activity-filter-description">
          <Translate text="Narrow activity by branch, date, team member, action or record type." />
        </p>
        <ValidatedForm onSubmit={apply} className="activity-filter-form">
          <div
            className="activity-filter-scroll"
            role="region"
            aria-label="Activity filter controls"
            tabIndex={0}
          >
            <div className="activity-filter-grid">
              {!branchScoped && (
                <label>
                  <Translate text="Branch" />
                  <span className="activity-input-wrap">
                    <select
                      value={filters.branchId}
                      onChange={(event) =>
                        setFilters((current) => ({
                          ...current,
                          branchId: event.target.value,
                          actorId: "",
                        }))
                      }
                    >
                      <option value="">
                        <Translate text="Agency and all branches" />
                      </option>
                      {branches.map((branch) => (
                        <option key={branch.id} value={branch.id}>
                          {branch.name}
                        </option>
                      ))}
                    </select>
                  </span>
                </label>
              )}
              <label>
                <Translate text={"From date"} />{" "}
                <span className="activity-input-wrap">
                  <input
                    type="date"
                    value={filters.from}
                    max={filters.to || undefined}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        from: event.target.value,
                      }))
                    }
                  />
                </span>
              </label>
              <label>
                <Translate text={"To date"} />{" "}
                <span className="activity-input-wrap">
                  <input
                    type="date"
                    value={filters.to}
                    min={filters.from || undefined}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        to: event.target.value,
                      }))
                    }
                  />
                </span>
              </label>
              <label>
                <Translate text={"Team member"} />{" "}
                <span className="activity-input-wrap">
                  <UserRound size={16} />
                  <select
                    value={filters.actorId}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        actorId: event.target.value,
                      }))
                    }
                  >
                    <option value="">
                      <Translate text={"Anyone"} />
                    </option>
                    {actors.map((actor) => (
                      <option key={actor.id} value={actor.id}>
                        {actor.name}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
              <label>
                <Translate text={"Action"} />{" "}
                <span className="activity-input-wrap">
                  <Search size={16} />
                  <input
                    value={filters.action}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        action: event.target.value,
                      }))
                    }
                    placeholder="e.g. TRIP_CREATED"
                  />
                </span>
              </label>
              <label>
                <Translate text={"Record type"} />{" "}
                <span className="activity-input-wrap">
                  <Search size={16} />
                  <input
                    value={filters.entityType}
                    onChange={(event) =>
                      setFilters((current) => ({
                        ...current,
                        entityType: event.target.value,
                      }))
                    }
                    placeholder="Bus, Trip, Role…"
                  />
                </span>
              </label>
              <Button
                type="submit"
                loading={loading}
                loadingLabel="Loading activity…"
                className="activity-apply-button"
              >
                <SlidersHorizontal size={16} aria-hidden="true" />{" "}
                <Translate text={"Apply filters"} />
              </Button>
            </div>
          </div>
        </ValidatedForm>
        <p className="activity-scroll-hint">
          <Translate text="Scroll across to see all filters and Apply filters." />
        </p>
      </Card>
      </MobileFilterPanel>
        <div
          className="activity-active-filters"
          aria-label="Applied activity filters"
        >
          <span className="activity-active-label">
            <Translate text="Active filters" />{" "}
            <span>{activeFilters.length}</span>
          </span>
          {activeFilters.length ? (
            activeFilters.map((key) => (
              <button
                key={key}
                type="button"
                className="activity-filter-chip"
                onClick={() => removeFilter(key)}
                aria-label={`Remove ${filterLabels[key]} filter: ${filterValue(key)}`}
              >
                <span>
                  <Translate text={filterLabels[key]} />:{" "}
                  <strong>{filterValue(key)}</strong>
                </span>
                <X size={13} aria-hidden="true" />
              </button>
            ))
          ) : (
            <span className="activity-filter-hint">
              <Translate text="No filters applied" />
            </span>
          )}
          {pendingChanges && (
            <span className="activity-pending-note" role="status">
              <Translate text="Changes not applied" />
            </span>
          )}
        </div>
      {error && (
        <div className="state-message state-error" role="alert">
          {error}
        </div>
      )}
      <Card className="activity-results">
        <div className="activity-results-heading">
          <div>
            <SectionHeader
              eyebrow={<Translate text={"EVENT HISTORY"} />}
              title={<Translate text={"Activity history"} />}
              description={
                <LocalizedValue
                  value={loading ? "Loading" : `${rows.length} shown`}
                />
              }
            />
            <p className="activity-filter-description">
              <Translate text="Most recent matching events, with who made each change." />
            </p>
          </div>
          <span className="activity-result-count" role="status">
            {loading ? (
              <Translate text="Loading…" />
            ) : (
              <LocalizedValue
                value={`${rows.length} ${rows.length === 1 ? "event" : "events"}`}
              />
            )}
          </span>
        </div>
        {loading ? (
          <SkeletonList rows={5} />
        ) : rows.length ? (
          <div
            className="activity-table-scroll"
            role="region"
            aria-label="Activity history"
            tabIndex={0}
          >
            <SortableTable mobileCards className="activity-table">
              <caption className="visually-hidden">
                Agency activity history, newest events first
              </caption>
              <thead>
                <tr>
                  <th scope="col">
                    <Translate text="Date & time" />
                  </th>
                  <th scope="col">
                    <Translate text="Team member" />
                  </th>
                  <th scope="col">
                    <Translate text="Action" />
                  </th>
                  <th scope="col">
                    <Translate text="Record" />
                  </th>
                  <th scope="col">
                    <Translate text="Branch" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <time dateTime={row.createdAt}>
                        <strong>
                          {new Date(row.createdAt).toLocaleDateString(
                            getFormattingLocale(),
                            { day: "numeric", month: "short", year: "numeric" },
                          )}
                        </strong>
                        <span>
                          {new Date(row.createdAt).toLocaleTimeString(
                            getFormattingLocale(),
                            {
                              hour: "2-digit",
                              minute: "2-digit",
                              timeZoneName: "short",
                            },
                          )}
                        </span>
                      </time>
                    </td>
                    <td>
                      <div className="activity-actor">
                        <span className="activity-avatar" aria-hidden="true">
                          {row.actor ? (
                            `${row.actor.firstName[0] ?? ""}${row.actor.lastName[0] ?? ""}`
                          ) : (
                            <Activity size={16} />
                          )}
                        </span>
                        <div>
                          <strong>
                            {row.actor ? (
                              `${row.actor.firstName} ${row.actor.lastName}`
                            ) : (
                              <Translate text="System" />
                            )}
                          </strong>
                          <span>
                            {row.actor ? (
                              <Translate text="Team member" />
                            ) : (
                              <Translate text="Automated activity" />
                            )}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="activity-action-badge">
                        <span aria-hidden="true" />
                        {formatAction(row.action)}
                      </span>
                    </td>
                    <td>
                      <div className="activity-record">
                        <strong>{row.entityType}</strong>
                        {row.entityId && (
                          <code title={row.entityId}>{row.entityId}</code>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="activity-branch-pill">
                        {row.branch?.name ??
                          (branchScoped ? "—" : localizeText("Agency"))}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </SortableTable>
          </div>
        ) : (
          <div className="activity-empty">
            <span className="activity-empty-icon">
              <Activity size={26} />
            </span>
            <h3>
              <LocalizedValue
                value={hasFilters ? "No matching activity" : "No activity yet"}
              />
            </h3>
            <p>
              <LocalizedValue
                value={
                  hasFilters
                    ? "Try a wider date range or clear the filters to see more events."
                    : "Changes to bookings, trips and your team will appear here."
                }
              />
            </p>
            {hasFilters && (
              <Button variant="secondary" onClick={clear}>
                <FilterX size={16} /> <Translate text={"Clear filters"} />
              </Button>
            )}
          </div>
        )}
      </Card>
    </>
  );
}
