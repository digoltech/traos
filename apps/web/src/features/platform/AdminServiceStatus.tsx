"use client";
import { SortableTable } from "../../ui/SortableTable";
import { useEffect, useState } from "react";
import { adminRequest } from "./admin-client";
import { Button } from "../../ui/Button";
type Status = {
  database: string;
  checkedAt: string;
  integrations: { name: string; configured: boolean }[];
  pending: number;
  failed: number;
  jobs: { id: string; kind: string; attempts: number; runAt: string }[];
  events: { id: string; action: string; createdAt: string }[];
  inquiries?: {
    id: string;
    name: string;
    email: string;
    phoneNumber: string | null;
    subject: string;
    message: string;
    createdAt: string;
  }[];
};
export function AdminServiceStatus() {
  const [data, setData] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true);
    setError("");
    try {
      setData(await adminRequest<Status>("/service-status"));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to check service status",
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <>
      <div className="platform-page-heading">
        <div>
          <p>PLATFORM OPERATIONS</p>
          <h1>Service status</h1>
          <span>
            Live database connectivity, integration configuration, and queued
            work.
          </span>
        </div>
        <Button loading={busy} onClick={() => void load()}>
          Refresh status
        </Button>
      </div>
      {error && (
        <p role="alert" className="admin-error">
          {error}
        </p>
      )}
      {data && (
        <>
          <section className="platform-panel">
            <h2>Live connectivity</h2>
            <p>
              Database: {data.database} · Checked{" "}
              {new Date(data.checkedAt).toLocaleString()}
            </p>
          </section>
          <section className="platform-panel">
            <h2>Integration readiness</h2>
            <p>
              These checks confirm configuration is present. They do not test
              external service availability or credential validity.
            </p>
            <div className="admin-status-grid">
              {data.integrations.map((item) => (
                <article key={item.name}>
                  <strong>{item.name}</strong>
                  <span>
                    {item.configured ? "Configured" : "Configuration needed"}
                  </span>
                </article>
              ))}
            </div>
          </section>
          <section id="jobs" className="platform-panel">
            <h2>Background jobs</h2>
            <p>
              {data.pending} pending · {data.failed} with recorded failures
            </p>
            {data.jobs.length ? (
              <div
                className="platform-table-wrap"
                role="region"
                aria-label="Background jobs table"
                tabIndex={0}
              >
                <SortableTable className="platform-table">
                  <thead>
                    <tr>
                      <th>Job type</th>
                      <th>Attempts</th>
                      <th>Scheduled</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.jobs.map((job) => (
                      <tr key={job.id}>
                        <td>{job.kind}</td>
                        <td>{job.attempts}</td>
                        <td data-sort-value={new Date(job.runAt).getTime()}>
                          {new Date(job.runAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </SortableTable>
              </div>
            ) : (
              <p>No pending jobs with recorded failures.</p>
            )}
          </section>
          <section id="inquiries" className="platform-panel">
            <h2>Recent sales inquiries</h2>
            <p>
              Review these records if a contact notification fails. Newest 20
              are shown.
            </p>
            {data.inquiries?.length ? (
              <div className="admin-session-list">
                {data.inquiries.map((inquiry) => (
                  <article key={inquiry.id}>
                    <strong>{inquiry.subject}</strong>
                    <span>
                      {inquiry.name} ·{" "}
                      <a href={`mailto:${inquiry.email}`}>{inquiry.email}</a>
                      {inquiry.phoneNumber ? ` · ${inquiry.phoneNumber}` : ""}
                    </span>
                    <p>{inquiry.message}</p>
                    <time>{new Date(inquiry.createdAt).toLocaleString()}</time>
                  </article>
                ))}
              </div>
            ) : (
              <p>No sales inquiries yet.</p>
            )}
          </section>
          <section id="security-history" className="platform-panel">
            <h2>Recent admin security events</h2>
            <div className="admin-session-list">
              {data.events.map((event) => (
                <article key={event.id}>
                  <strong>{event.action.replaceAll("_", " ")}</strong>
                  <time>{new Date(event.createdAt).toLocaleString()}</time>
                </article>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}
