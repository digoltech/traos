"use client";
import { SortableTable } from "../../ui/SortableTable";

import { PlanAdministration } from "../billing/PlanAdministration";
import { useEffect, useState } from "react";
import type { SubscriptionContract } from "@traos/shared";
import { CreditCard, FilePlus2 } from "lucide-react";
import { Button } from "../../ui/Button";
import { useConfirmation } from "../../ui/ConfirmationModal";
import {
  createSubscriptionInvoice,
  getAdminSubscription,
  getAgencies,
  getSubscriptionInvoices,
  updateAdminSubscription,
} from "../auth/services/api-client";

type AgencyOption = { id: string; name: string };
type Invoice = Awaited<ReturnType<typeof getSubscriptionInvoices>>[number];
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export function PlatformBilling({
  initialAgencyId = "",
}: {
  initialAgencyId?: string;
}) {
  const confirm = useConfirmation();
  const [agencies, setAgencies] = useState<AgencyOption[]>([]);
  const [agencyId, setAgencyId] = useState(initialAgencyId);
  const [subscription, setSubscription] = useState<SubscriptionContract | null>(
    null,
  );
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [planName, setPlanName] = useState("Starter");
  const [price, setPrice] = useState("0");
  const [status, setStatus] = useState<SubscriptionContract["status"]>("TRIAL");
  const [description, setDescription] = useState("Monthly subscription");
  const [amount, setAmount] = useState("0");
  const [busy, setBusy] = useState<"subscription" | "invoice" | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    void getAgencies()
      .then((rows) => setAgencies(rows as AgencyOption[]))
      .catch((cause) =>
        setError(
          cause instanceof Error ? cause.message : "Unable to load agencies",
        ),
      );
  }, []);
  useEffect(() => {
    if (!agencyId) return;
    void Promise.all([
      getAdminSubscription(agencyId),
      getSubscriptionInvoices(agencyId),
    ])
      .then(([nextSubscription, nextInvoices]) => {
        setSubscription(nextSubscription);
        setInvoices(nextInvoices);
        if (nextSubscription) {
          setPlanName(
            nextSubscription.requestedPlanName ?? nextSubscription.planName,
          );
          setPrice(
            String(nextSubscription.requestedPrice ?? nextSubscription.price),
          );
          setStatus(nextSubscription.status);
        }
      })
      .catch((cause) =>
        setError(
          cause instanceof Error ? cause.message : "Unable to load billing",
        ),
      );
  }, [agencyId]);
  async function saveSubscription() {
    if (!agencyId || !planName.trim() || Number(price) < 0) return;
    if (
      !(await confirm({
        title: "Update subscription?",
        description: `${planName} · ${money.format(Number(price))} · ${status}`,
        confirmLabel: "Save subscription",
        destructive: status === "CANCELED",
      }))
    )
      return;
    setBusy("subscription");
    setError("");
    try {
      setSubscription(
        await updateAdminSubscription(agencyId, {
          planName: planName.trim(),
          price: Number(price),
          status,
        }),
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to update subscription",
      );
    } finally {
      setBusy(null);
    }
  }
  async function createInvoice() {
    if (!agencyId || !description.trim() || Number(amount) <= 0) return;
    if (
      !(await confirm({
        title: "Create invoice?",
        description: `${description} · ${money.format(Number(amount))}`,
        confirmLabel: "Create invoice",
      }))
    )
      return;
    setBusy("invoice");
    setError("");
    try {
      await createSubscriptionInvoice({
        agencyId,
        description: description.trim(),
        amount: Number(amount),
      });
      setInvoices(await getSubscriptionInvoices(agencyId));
      setAmount("0");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to create invoice",
      );
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      <div className="platform-page-heading">
        <div>
          <p>REVENUE OPERATIONS</p>
          <h1>Subscriptions and invoices</h1>
          <span>Control agency plans and issue manual invoices.</span>
        </div>
      </div>
      <PlanAdministration />
      {error ? (
        <p className="platform-alert" role="alert">
          {error}
        </p>
      ) : null}
      <section className="platform-panel">
        <label className="platform-wide-field">
          Agency
          <select
            value={agencyId}
            onChange={(event) => {
              const next = event.target.value;
              setAgencyId(next);
              setError("");
              if (!next) {
                setSubscription(null);
                setInvoices([]);
              }
            }}
          >
            <option value="">Select an agency</option>
            {agencies.map((agency) => (
              <option key={agency.id} value={agency.id}>
                {agency.name}
              </option>
            ))}
          </select>
        </label>
      </section>
      {agencyId ? (
        <>
          <section className="platform-metrics platform-billing-metrics">
            <article className="platform-metric">
              <span>
                <CreditCard size={20} />
              </span>
              <div>
                <small>Current plan</small>
                <strong className="platform-metric-text">
                  {subscription?.planName ?? "Starter"}
                </strong>
                <p>{subscription?.status ?? "No subscription"}</p>
              </div>
            </article>
            <article className="platform-metric">
              <span>
                <CreditCard size={20} />
              </span>
              <div>
                <small>Monthly price</small>
                <strong className="platform-metric-text">
                  {money.format(Number(subscription?.price ?? 0))}
                </strong>
                <p>Per billing month</p>
              </div>
            </article>
            <article className="platform-metric">
              <span>
                <FilePlus2 size={20} />
              </span>
              <div>
                <small>Open invoices</small>
                <strong>
                  {
                    invoices.filter((invoice) => invoice.status === "OPEN")
                      .length
                  }
                </strong>
                <p>{invoices.length} total</p>
              </div>
            </article>
          </section>
          <section className="platform-detail-grid">
            <article className="platform-panel">
              <div className="platform-panel-heading">
                <div>
                  <p>PLAN CONTROL</p>
                  <h2>Subscription</h2>
                  {subscription?.billingProvider === "RAZORPAY" && (
                    <p>
                      Managed by Razorpay. Manual status and price changes are
                      disabled.
                    </p>
                  )}
                </div>
              </div>
              <div className="platform-form-grid">
                <label>
                  Plan name
                  <input
                    value={planName}
                    onChange={(event) => setPlanName(event.target.value)}
                  />
                </label>
                <label>
                  Monthly price
                  <input
                    type="number"
                    min="0"
                    value={price}
                    onChange={(event) => setPrice(event.target.value)}
                  />
                </label>
                <label>
                  Status
                  <select
                    value={status}
                    onChange={(event) =>
                      setStatus(
                        event.target.value as SubscriptionContract["status"],
                      )
                    }
                  >
                    <option value="TRIAL">Trial</option>
                    <option value="ACTIVE">Active</option>
                    <option value="PAST_DUE">Past due</option>
                    <option value="CANCELED">Canceled</option>
                  </select>
                </label>
                <div className="platform-form-actions">
                  <Button
                    disabled={subscription?.billingProvider === "RAZORPAY"}
                    loading={busy === "subscription"}
                    loadingLabel="Saving…"
                    onClick={() => void saveSubscription()}
                  >
                    Save subscription
                  </Button>
                </div>
              </div>
            </article>
            <article className="platform-panel">
              <div className="platform-panel-heading">
                <div>
                  <p>MANUAL BILLING</p>
                  <h2>Create invoice</h2>
                </div>
              </div>
              <div className="platform-form-grid">
                <label>
                  Description
                  <input
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                </label>
                <label>
                  Amount
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                  />
                </label>
                <div className="platform-form-actions">
                  <Button
                    variant="secondary"
                    loading={busy === "invoice"}
                    loadingLabel="Creating…"
                    onClick={() => void createInvoice()}
                  >
                    Create invoice
                  </Button>
                </div>
              </div>
            </article>
          </section>
          <section className="platform-panel">
            <div className="platform-panel-heading">
              <div>
                <p>BILLING HISTORY</p>
                <h2>Invoices</h2>
              </div>
            </div>
            {invoices.length ? (
              <div className="platform-table-wrap" role="region" aria-label="Invoices table" tabIndex={0}>
                <SortableTable className="platform-table">
                  <thead>
                    <tr>
                      <th>Number</th>
                      <th>Description</th>
                      <th>Status</th>
                      <th>Due</th>
                      <th>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((invoice) => (
                      <tr key={invoice.id}>
                        <td>
                          <strong>{invoice.number}</strong>
                        </td>
                        <td>{invoice.description}</td>
                        <td>
                          <em
                            className={`platform-status platform-status-${invoice.status.toLowerCase()}`}
                          >
                            {invoice.status}
                          </em>
                        </td>
                        <td
                          data-sort-value={
                            invoice.dueAt
                              ? new Date(invoice.dueAt).getTime()
                              : ""
                          }
                        >
                          {invoice.dueAt
                            ? new Date(invoice.dueAt).toLocaleDateString()
                            : "—"}
                        </td>
                        <td>{money.format(Number(invoice.amount))}</td>
                      </tr>
                    ))}
                  </tbody>
                </SortableTable>
              </div>
            ) : (
              <p className="platform-empty">No invoices for this agency.</p>
            )}
          </section>
        </>
      ) : null}
    </>
  );
}
