"use client";

import type { ReactNode } from "react";
import { useState } from "react";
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
  UserRound,
  X,
  LogOut,
} from "lucide-react";
import { Brand } from "../../ui/Brand";
import { useAuth } from "../auth/components/AuthProvider";

const navigation = [
  { label: "Overview", href: "/platform", icon: BarChart3 },
  { label: "Reports", href: "/platform/reports", icon: ChartNoAxesCombined },
  { label: "Agencies", href: "/platform/agencies", icon: Building2 },
  { label: "Billing", href: "/platform/billing", icon: CreditCard },
  { label: "Privacy requests", href: "/platform/privacy", icon: ShieldCheck },
  { label: "Audit history", href: "/platform/audit", icon: FileClock },
  { label: "Owner account", href: "/platform/account", icon: UserRound },
];

export function PlatformShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const activeItem = navigation.find((item) =>
    item.href === "/platform"
      ? pathname === item.href
      : pathname.startsWith(item.href),
  );

  return (
    <div className="platform-shell">
      <aside
        className={`platform-sidebar ${open ? "platform-sidebar-open" : ""}`}
      >
        <div className="platform-brand-row">
          <Brand className="platform-brand" />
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
            <strong>Platform owner</strong>
            <small>Digol TravelOS administration</small>
          </span>
        </div>
        <nav aria-label="Platform navigation">
          {navigation.map((item) => {
            const active =
              item.href === "/platform"
                ? pathname === item.href
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`platform-nav-link ${active ? "platform-nav-link-active" : ""}`}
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
          <button className="platform-logout" onClick={() => void logout()}>
            <LogOut size={17} /> Sign out
          </button>
        </div>
      </aside>
      {open ? (
        <button
          className="platform-backdrop"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      ) : null}
      <div className="platform-main">
        <header className="platform-topbar">
          <button
            className="platform-icon-button platform-menu"
            aria-label="Open navigation"
            onClick={() => setOpen(true)}
          >
            <Menu size={21} />
          </button>
          <div>
            <small>PLATFORM CONTROL</small>
            <strong>{activeItem?.label ?? "Agency details"}</strong>
          </div>
          <span className="platform-readonly-note">
            <ShieldCheck size={15} /> Agency operations are read only
          </span>
        </header>
        <main className="platform-content">{children}</main>
      </div>
    </div>
  );
}
