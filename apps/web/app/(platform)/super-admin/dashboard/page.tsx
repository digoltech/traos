import { loadSuperAdminDashboardSummary } from "../../../../src/features/management/dashboard-data";
import { serverApiRequest } from "../../../../src/lib/server-api";
import {
  PlatformOverview,
  type PlatformAgencySummary,
} from "../../../../src/features/platform/PlatformOverview";

export default async function PlatformHomePage() {
  const [summaryResult, agenciesResult] = await Promise.allSettled([
    loadSuperAdminDashboardSummary(),
    serverApiRequest<PlatformAgencySummary[]>("/api/agencies?limit=6"),
  ]);
  return (
    <PlatformOverview
      summary={
        summaryResult.status === "fulfilled"
          ? summaryResult.value.summary
          : null
      }
      agencies={
        agenciesResult.status === "fulfilled" ? agenciesResult.value : []
      }
    />
  );
}
