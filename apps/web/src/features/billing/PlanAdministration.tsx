"use client";
import { useEffect, useState } from "react";
import { billingRequest, money, type Catalog, type Plan } from "./api";
import "../../styles/billing.css";

function PlanEditor({
  plan,
  reload,
}: {
  plan: Plan;
  reload: () => Promise<void>;
}) {
  const [values, setValues] = useState({
    name: plan.name,
    slug: plan.slug,
    description: plan.description,
    sortOrder: plan.sortOrder,
    enabled: plan.enabled,
  });
  const [monthly, setMonthly] = useState("");
  const [yearly, setYearly] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save(prices: boolean) {
    setBusy(true);
    setMessage("");
    try {
      if (prices) {
        for (const [interval, amount] of [
          ["monthly", monthly],
          ["yearly", yearly],
        ]) {
          if (!amount) continue;
          const paise = Math.round(Number(amount) * 100);
          if (!Number.isFinite(paise) || paise < 100)
            throw new Error("Enter a valid price of at least INR 1.");
          await billingRequest("/admin/billing/prices", {
            planId: plan.id,
            interval,
            amountPaise: paise,
          });
        }
        setMonthly("");
        setYearly("");
      } else
        await billingRequest("/admin/billing/plans", {
          id: plan.id,
          ...values,
        });
      await reload();
      setMessage(
        prices
          ? "Price versions published. Existing subscriptions keep their agreed price."
          : "Plan saved.",
      );
    } catch (cause) {
      setMessage(
        cause instanceof Error ? cause.message : "Unable to save plan",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="billing-card">
      <h3>{plan.name}</h3>
      <div className="billing-form">
        <label>
          Name
          <input
            value={values.name}
            maxLength={80}
            onChange={(event) =>
              setValues({ ...values, name: event.target.value })
            }
          />
        </label>
        <label>
          Plan key
          <input
            value={values.slug}
            pattern="[a-z0-9-]+"
            onChange={(event) =>
              setValues({ ...values, slug: event.target.value })
            }
          />
        </label>
        <label>
          Description
          <textarea
            value={values.description}
            maxLength={1000}
            onChange={(event) =>
              setValues({ ...values, description: event.target.value })
            }
          />
        </label>
        <label>
          Display order
          <input
            type="number"
            min="0"
            value={values.sortOrder}
            onChange={(event) =>
              setValues({ ...values, sortOrder: Number(event.target.value) })
            }
          />
        </label>
        <label>
          Visibility
          <select
            value={String(values.enabled)}
            onChange={(event) =>
              setValues({ ...values, enabled: event.target.value === "true" })
            }
          >
            <option value="false">Draft / hidden</option>
            <option value="true">Published</option>
          </select>
        </label>
        <button
          className="billing-secondary"
          disabled={busy}
          onClick={() => void save(false)}
        >
          Save plan
        </button>
      </div>
      <p className="billing-mini">
        Current prices:{" "}
        {plan.prices.length
          ? plan.prices
              .map((price) => `${price.interval}: ${money(price.amountPaise)}`)
              .join(" · ")
          : "None configured"}
      </p>
      <div className="billing-form">
        <label>
          New monthly price (INR)
          <input
            type="number"
            min="1"
            step="0.01"
            value={monthly}
            onChange={(event) => setMonthly(event.target.value)}
          />
        </label>
        <label>
          New yearly price (INR)
          <input
            type="number"
            min="1"
            step="0.01"
            value={yearly}
            onChange={(event) => setYearly(event.target.value)}
          />
        </label>
        <button
          className="billing-primary"
          disabled={busy || (!monthly && !yearly)}
          onClick={() => void save(true)}
        >
          {busy ? "Saving…" : "Publish new prices"}
        </button>
      </div>
      {message && (
        <p role="status" className="billing-mini">
          {message}
        </p>
      )}
    </article>
  );
}
export function PlanAdministration() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [error, setError] = useState("");
  const reload = async () =>
    setCatalog(await billingRequest<Catalog>("/admin/billing/plans"));
  useEffect(() => {
    let active = true;
    billingRequest<Catalog>("/admin/billing/plans")
      .then((value) => {
        if (active) setCatalog(value);
      })
      .catch((cause) => {
        if (active) setError(cause.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function create() {
    setError("");
    try {
      await billingRequest("/admin/billing/plans", {
        slug,
        name,
        description: "",
        enabled: false,
        sortOrder: catalog?.plans.length ?? 0,
      });
      setName("");
      setSlug("");
      await reload();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to create plan",
      );
    }
  }
  return (
    <section className="billing-admin">
      <div className="platform-panel-heading">
        <div>
          <p>SUBSCRIPTION CATALOG</p>
          <h2>Plans and prices</h2>
        </div>
        <a href="/pricing" target="_blank" rel="noreferrer">
          Preview pricing
        </a>
      </div>
      <p className="billing-mini">
        Configure final INR prices, then publish each plan. Price publication
        creates a Razorpay plan for the current test/live mode.
      </p>
      {catalog && !catalog.configured && (
        <p className="billing-notice">
          Add Razorpay API and webhook keys to enable price publication and
          checkout.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="billing-admin-grid">
        {catalog?.plans.map((plan) => (
          <PlanEditor key={plan.id} plan={plan} reload={reload} />
        ))}
      </div>
      <div className="billing-card billing-form">
        <h3>Add another plan</h3>
        <label>
          Name
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          Plan key (lowercase letters, numbers, hyphens)
          <input
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
          />
        </label>
        <button
          className="billing-secondary"
          disabled={!name.trim() || !/^[a-z0-9-]+$/.test(slug)}
          onClick={() => void create()}
        >
          Create draft plan
        </button>
      </div>
    </section>
  );
}
