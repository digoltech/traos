"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  ChartNoAxesCombined,
  Building2,
  CreditCard,
  FileClock,
  Menu,
  ShieldCheck,
  Settings,
  Activity,
  X,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { Brand } from "../../ui/Brand";
import { LanguageSelector } from "../../i18n/LanguageSelector";
import { useAuth } from "../auth/components/AuthProvider";
import { WalkthroughController } from "../walkthrough/WalkthroughController";
const base = "/super-admin/dashboard";
const navigation = [
  { label: "Overview", href: base, icon: BarChart3 },
  { label: "Reports", href: base + "/reports", icon: ChartNoAxesCombined },
  { label: "Agencies", href: base + "/agencies", icon: Building2 },
  { label: "Billing", href: base + "/billing", icon: CreditCard },
  { label: "Privacy requests", href: base + "/privacy", icon: ShieldCheck },
  { label: "Audit history", href: base + "/audit", icon: FileClock },
  { label: "Service status", href: base + "/service-status", icon: Activity },
];
export function PlatformShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [error, setError] = useState("");
  const sidebar = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const activeItem = navigation.find((item) =>
    item.href === base
      ? pathname === item.href
      : pathname.startsWith(item.href),
  );
  useEffect(() => {
    if (!open) return;
    const prior = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const nodes = () =>
      Array.from(
        sidebar.current?.querySelectorAll<HTMLElement>(
          "a[href],button:not([disabled])",
        ) ?? [],
      ).filter((node) => node.getClientRects().length > 0);
    nodes()[0]?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
      if (event.key === "Tab") {
        const list = nodes(),
          first = list[0],
          last = list[list.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown", key);
      prior?.focus();
    };
  }, [open]);
  return (
    <div
      className={
        "platform-shell" + (collapsed ? " platform-shell-collapsed" : "")
      }
    >
      <aside
        ref={sidebar}
        id="admin-navigation"
        aria-label="Super-admin navigation"
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        className={"platform-sidebar" + (open ? " platform-sidebar-open" : "")}
      >
        <div className="platform-brand-row">
          <Brand className="platform-brand" compact={collapsed} />
          <button
            className="platform-icon-button platform-mobile-close"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <div className="platform-owner-badge">
          <ShieldCheck size={17} />
          <span>
            <strong>Super admin</strong>
            <small>Traos by DigolTech administration</small>
          </span>
        </div>
        <nav aria-label="Platform navigation">
          {navigation.map((item) => {
            const active =
              item.href === base
                ? pathname === base
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                data-walkthrough-link={item.href.split("/").at(-1)}
                href={item.href}
                aria-label={item.label}
                title={collapsed ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                className={
                  "platform-nav-link" +
                  (active ? " platform-nav-link-active" : "")
                }
                onClick={() => setOpen(false)}
              >
                <item.icon size={19} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="platform-sidebar-footer">
          <div>
            <strong>
              {user?.firstName} {user?.lastName}
            </strong>
            <small>{user?.email}</small>
          </div>
          <Link
            href={base + "/settings"}
            data-walkthrough-link="settings"
            aria-label="Settings"
            title={collapsed ? "Settings" : undefined}
            aria-current={
              pathname.startsWith(base + "/settings") ? "page" : undefined
            }
            className="platform-nav-link"
            onClick={() => setOpen(false)}
          >
            <Settings size={19} />
            <span>Settings</span>
          </Link>
          <button
            className="platform-nav-link"
            aria-label="Sign out"
            title={collapsed ? "Sign out" : undefined}
            onClick={() =>
              void logout().catch(() =>
                setError("Unable to sign out. Please try again."),
              )
            }
          >
            <LogOut size={19} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
      {open && (
        <button
          className="platform-backdrop"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="platform-main">
        <header className="platform-topbar">
          <button
            ref={trigger}
            className="platform-icon-button platform-menu"
            aria-label="Open navigation"
            aria-expanded={open}
            aria-controls="admin-navigation"
            onClick={() => setOpen(true)}
          >
            <Menu size={21} />
          </button>
          <button
            className="platform-icon-button platform-collapse"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            aria-controls="admin-navigation"
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? (
              <PanelLeftOpen size={21} />
            ) : (
              <PanelLeftClose size={21} />
            )}
          </button>
          <div>
            <small>PLATFORM CONTROL</small>
            <strong>
              {activeItem?.label ??
                (pathname.includes("/settings")
                  ? "Settings"
                  : "Agency details")}
            </strong>
          </div>
          <span className="platform-readonly-note">
            <ShieldCheck size={15} /> Agency operations are read only
          </span>
          <LanguageSelector className="platform-language" />
        </header>
        <main className="platform-content">
          {error && (
            <p role="alert" className="admin-error">
              {error}
            </p>
          )}
          {children}
        </main>
        <WalkthroughController platform />
      </div>
    </div>
  );
}
