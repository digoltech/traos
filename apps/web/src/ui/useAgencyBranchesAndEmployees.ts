"use client";

import { useEffect, useState } from "react";
import { useAuth } from "../features/auth/components/AuthProvider";
import { getBranches, getAgents } from "../features/auth/services/api-client";

export type OptionItem = { id: string; name: string };

export function useAgencyBranchesAndEmployees(explicitAgencyId?: string) {
  const { user } = useAuth();
  const agencyId = explicitAgencyId || user?.agencyId;
  const [branches, setBranches] = useState<OptionItem[]>([]);
  const [employees, setEmployees] = useState<OptionItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!agencyId) {
      setBranches([]);
      setEmployees([]);
      return;
    }
    let active = true;
    setLoading(true);
    Promise.all([
      getBranches(agencyId).catch(() => []),
      getAgents(agencyId).catch(() => []),
    ])
      .then(([branchRows, agentRows]) => {
        if (!active) return;
        setBranches(
          (branchRows as { id: string; name: string }[]).map((b) => ({
            id: b.id,
            name: b.name,
          })),
        );
        setEmployees(
          (agentRows as { id: string; firstName: string; lastName: string }[]).map((a) => ({
            id: a.id,
            name: `${a.firstName ?? ""} ${a.lastName ?? ""}`.trim() || a.id,
          })),
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [agencyId]);

  return { branches, employees, loading };
}
