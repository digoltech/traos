"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Input } from "../../ui/Input";
import { Button } from "../../ui/Button";
import { ThemeMenu } from "../../ui/ThemeMenu";
import { useAuth } from "../auth/components/AuthProvider";
import { replayWalkthrough } from "../walkthrough/WalkthroughController";
import { adminRequest } from "./admin-client";

type Security = {
  sessions: {
    id: string;
    current: boolean;
    createdAt: string;
    lastSeenAt: string;
    expiresAt: string;
  }[];
};

export function AdminSettings() {
  const { user, refreshUser } = useAuth();
  const [tab, setTab] = useState("Account");
  const [firstName, setFirstName] = useState(user?.firstName ?? "");
  const [lastName, setLastName] = useState(user?.lastName ?? "");
  const [security, setSecurity] = useState<Security | null>(null);
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const load = useCallback(async () => {
    setSecurity(await adminRequest<Security>("/security"));
  }, []);

  useEffect(() => {
    let active = true;
    adminRequest<Security>("/security")
      .then((value) => {
        if (active) setSecurity(value);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load security settings",
          );
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!confirmed) return;
    const timer = window.setTimeout(() => setConfirmed(false), 5 * 60000);
    return () => window.clearTimeout(timer);
  }, [confirmed]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save changes",
      );
    } finally {
      setBusy(false);
    }
  }
  const signIn = () => window.location.assign("/super-admin/auth/login");
  const preference = (name: string, value: string) => {
    try {
      localStorage.setItem("digol-" + name, value);
      window.dispatchEvent(new Event("digol-appearance"));
      setMessage("Appearance updated for this browser.");
    } catch {
      setError("Browser preferences could not be saved.");
    }
  };

  return (
    <>
      <div className="platform-page-heading">
        <div>
          <p>YOUR ADMIN ACCOUNT</p>
          <h1>Settings</h1>
          <span>Manage your profile, account protection, and appearance.</span>
        </div>
      </div>
      <section className="platform-panel walkthrough-settings-card">
        <div>
          <h2>Platform walkthrough</h2>
          <p>Explore the admin pages again whenever you need a refresher.</p>
        </div>
        <Button variant="secondary" onClick={replayWalkthrough}>
          Replay full walkthrough
        </Button>
      </section>
      <div
        className="admin-settings-tabs"
        role="group"
        aria-label="Settings sections"
      >
        {["Account", "Security", "Appearance"].map((item) => (
          <Button
            key={item}
            variant={tab === item ? "primary" : "secondary"}
            aria-pressed={tab === item}
            onClick={() => {
              setTab(item);
              setError("");
              setMessage("");
            }}
          >
            {item}
          </Button>
        ))}
      </div>
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {tab === "Account" && (
        <section className="platform-panel">
          <h2>Profile</h2>
          <p>{user?.email} · Super admin</p>
          <form
            className="admin-form"
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              void run(async () => {
                await adminRequest(
                  "/profile",
                  { firstName, lastName },
                  "PATCH",
                );
                await refreshUser();
                setMessage("Profile updated.");
              });
            }}
          >
            <Input
              label="First name"
              required
              minLength={2}
              maxLength={80}
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
            <Input
              label="Last name"
              required
              minLength={2}
              maxLength={80}
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
            <Button type="submit" loading={busy}>
              Save profile
            </Button>
          </form>
        </section>
      )}
      {tab === "Appearance" && (
        <section className="platform-panel">
          <h2>Appearance</h2>
          <p>Preferences are saved in this browser.</p>
          <ThemeMenu />
          <div
            className="admin-settings-tabs"
            role="group"
            aria-label="Motion preference"
          >
            <Button
              variant="secondary"
              onClick={() => preference("motion", "reduced")}
            >
              Reduce animations
            </Button>
            <Button
              variant="secondary"
              onClick={() => preference("motion", "standard")}
            >
              Standard animations
            </Button>
          </div>
        </section>
      )}
      {tab === "Security" && (
        <>
          <section className="platform-panel">
            <h2>Account protection</h2>
            <p className="admin-caption">
              Sessions expire after 15 minutes idle or four hours. Confirm your
              password before changing security settings.
            </p>
            <form
              className="admin-form"
              onSubmit={(event) => {
                event.preventDefault();
                void run(async () => {
                  await adminRequest("/reauth", { password });
                  setPassword("");
                  setConfirmed(true);
                  await load();
                  setMessage(
                    "Identity confirmed. Security changes are available for five minutes.",
                  );
                });
              }}
            >
              <Input
                label="Current password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Button type="submit" loading={busy}>
                Confirm identity
              </Button>
            </form>
          </section>
          <section className="platform-panel">
            <h2>Change password</h2>
            <form
              className="admin-form"
              onSubmit={(event) => {
                event.preventDefault();
                void run(async () => {
                  if (newPassword !== confirm)
                    throw new Error("Passwords do not match");
                  await adminRequest("/password", { password: newPassword });
                  signIn();
                });
              }}
            >
              <Input
                label="New password"
                required
                type="password"
                minLength={12}
                maxLength={256}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <Input
                label="Confirm password"
                required
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              <p className="admin-caption">
                At least 12 characters with uppercase, lowercase, a number and a
                symbol. Changing it signs out all sessions.
              </p>
              <Button type="submit" disabled={!confirmed} loading={busy}>
                Change password
              </Button>
            </form>
          </section>
          <section className="platform-panel">
            <h2>Active sessions</h2>
            <div className="admin-session-list">
              {security?.sessions.map((session) => (
                <article key={session.id}>
                  <div>
                    <strong>
                      {session.current ? "This session" : "Admin session"}
                    </strong>
                    <small>
                      Signed in {new Date(session.createdAt).toLocaleString()}
                    </small>
                    <small>
                      Last active{" "}
                      {new Date(session.lastSeenAt).toLocaleString()}
                    </small>
                    <small>
                      Expires {new Date(session.expiresAt).toLocaleString()}
                    </small>
                  </div>
                  <Button
                    variant="secondary"
                    disabled={!confirmed || busy}
                    onClick={() =>
                      void run(async () => {
                        await adminRequest(
                          "/sessions/" + session.id,
                          undefined,
                          "DELETE",
                        );
                        if (session.current) signIn();
                        else await load();
                      })
                    }
                  >
                    Revoke session
                  </Button>
                </article>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}
