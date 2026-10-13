"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, ShieldCheck } from "lucide-react";
import { Button } from "../../ui/Button";
import {
  downloadPrivacyExport,
  getPrivacyRequests,
  reviewPrivacyRequest,
  type PrivacyRequestRecord,
} from "../auth/services/api-client";

export function PlatformPrivacy() {
  const [rows, setRows] = useState<PrivacyRequestRecord[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRows(await getPrivacyRequests());
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to load privacy requests",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  async function act(
    row: PrivacyRequestRecord,
    action: "VERIFY" | "REJECT" | "RETAIN" | "COMPLETE",
  ) {
    const note = notes[row.id]?.trim() ?? "";
    if (note.length < 10) {
      setError(
        "Enter a review note of at least 10 characters before taking action.",
      );
      return;
    }
    setBusy(`${row.id}:${action}`);
    setError("");
    try {
      await reviewPrivacyRequest(row.id, action, note);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to review request",
      );
    } finally {
      setBusy("");
    }
  }
  async function exportData(id: string) {
    setBusy(`${id}:EXPORT`);
    setError("");
    try {
      await downloadPrivacyExport(id);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to export request",
      );
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      <div className="platform-page-heading">
        <div>
          <p>DATA GOVERNANCE</p>
          <h1>Privacy requests</h1>
          <span>
            Verify identities, export approved data, and record each resolution.
          </span>
        </div>
      </div>
      {error ? (
        <p className="platform-alert" role="alert">
          {error}
        </p>
      ) : null}
      {loading ? (
        <div className="platform-loading">Loading privacy requests…</div>
      ) : rows.length ? (
        <div className="platform-request-list">
          {rows.map((row) => (
            <article className="platform-panel" key={row.id}>
              <div className="platform-request-heading">
                <span className="platform-request-icon">
                  <ShieldCheck size={19} />
                </span>
                <div>
                  <p>{row.type} REQUEST</p>
                  <h2>{row.subjectName}</h2>
                  <small>
                    {row.contactEmail || row.contactPhone || "No contact"} ·{" "}
                    {new Date(row.createdAt).toLocaleString()}
                  </small>
                </div>
                <em
                  className={`platform-status platform-status-${row.status.toLowerCase()}`}
                >
                  {row.status}
                </em>
              </div>
              {row.bookingPnr ? (
                <p className="platform-request-meta">
                  <strong>Booking reference:</strong> {row.bookingPnr}
                </p>
              ) : null}
              {row.reason ? (
                <p className="platform-muted">{row.reason}</p>
              ) : null}
              {row.reviewNote ? (
                <p className="platform-review-note">
                  <strong>Latest review:</strong> {row.reviewNote}
                </p>
              ) : null}
              {["PENDING", "VERIFIED"].includes(row.status) ? (
                <>
                  <label className="platform-note-field">
                    Review note
                    <textarea
                      rows={3}
                      placeholder="Record how identity was checked or why this decision was made"
                      value={notes[row.id] ?? ""}
                      onChange={(event) =>
                        setNotes((current) => ({
                          ...current,
                          [row.id]: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <div className="platform-request-actions">
                    {row.status === "PENDING" ? (
                      <>
                        <Button
                          loading={busy === `${row.id}:VERIFY`}
                          loadingLabel="Verifying…"
                          onClick={() => void act(row, "VERIFY")}
                        >
                          Verify identity
                        </Button>
                        <Button
                          variant="secondary"
                          loading={busy === `${row.id}:REJECT`}
                          loadingLabel="Rejecting…"
                          onClick={() => void act(row, "REJECT")}
                        >
                          Reject
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          variant="secondary"
                          loading={busy === `${row.id}:EXPORT`}
                          loadingLabel="Exporting…"
                          onClick={() => void exportData(row.id)}
                        >
                          <Download size={16} /> Export data
                        </Button>
                        <Button
                          loading={busy === `${row.id}:COMPLETE`}
                          loadingLabel="Completing…"
                          onClick={() => void act(row, "COMPLETE")}
                        >
                          Complete
                        </Button>
                        <Button
                          variant="secondary"
                          loading={busy === `${row.id}:RETAIN`}
                          loadingLabel="Saving…"
                          onClick={() => void act(row, "RETAIN")}
                        >
                          Retain
                        </Button>
                        <Button
                          variant="secondary"
                          loading={busy === `${row.id}:REJECT`}
                          loadingLabel="Rejecting…"
                          onClick={() => void act(row, "REJECT")}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                  </div>
                </>
              ) : null}
            </article>
          ))}
        </div>
      ) : (
        <section className="platform-panel">
          <p className="platform-empty">No privacy requests need review.</p>
        </section>
      )}
    </>
  );
}
