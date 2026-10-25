"use client";

import {
  createContext,
  useContext,
  useCallback,
  useMemo,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  getCurrentUser,
  logout as requestLogout,
} from "../services/api-client";
import { adminRequest, AdminRequestError } from "../../platform/admin-client";
import type { AuthStatus, AuthUser } from "../types";
import { clearPrivateBrowserData } from "../../../lib/private-browser-data";

type AuthContextValue = {
  user: AuthUser | null;
  status: AuthStatus;
  error: string | null;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
};
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
  initialUser = null,
  realm = "CUSTOMER",
}: {
  children: ReactNode;
  initialUser?: AuthUser | null;
  realm?: "CUSTOMER" | "ADMIN";
}) {
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [status, setStatus] = useState<AuthStatus>(
    initialUser ? "authenticated" : "loading",
  );
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const loadUser = useCallback(
    () =>
      realm === "ADMIN" ? adminRequest<AuthUser>("/me") : getCurrentUser(),
    [realm],
  );

  useEffect(() => {
    if (initialUser) return;
    let active = true;
    loadUser()
      .then((nextUser) => {
        if (active) {
          setUser(nextUser);
          setStatus("authenticated");
        }
      })
      .catch(() => {
        if (active) {
          clearPrivateBrowserData();
          setStatus("unauthenticated");
          setError(null);
        }
      });
    return () => {
      active = false;
    };
  }, [initialUser, loadUser]);

  const logout = useCallback(async () => {
    if (realm === "ADMIN") {
      try {
        await adminRequest("/logout", {});
      } catch (cause) {
        if (!(cause instanceof AdminRequestError) || cause.status !== 401)
          throw cause;
      }
    } else await requestLogout();
    clearPrivateBrowserData();
    setUser(null);
    setStatus("unauthenticated");
    router.push(realm === "ADMIN" ? "/super-admin/auth/login" : "/auth/login");
    router.refresh();
  }, [router, realm]);

  const refreshUser = useCallback(async () => {
    setUser(await loadUser());
    router.refresh();
  }, [router, loadUser]);

  const value = useMemo(
    () => ({ user, status, error, logout, refreshUser }),
    [user, status, error, logout, refreshUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
