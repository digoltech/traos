import { redirect } from "next/navigation";
import { ActivityPage } from "../../../../src/features/management/ActivityPage";
import { getRequestUser } from "../../../../src/features/auth/server";

export default async function Page() {
  const user = await getRequestUser();
  if (!user) redirect("/auth/login?from=%2Fdashboard%2Factivity");
  if (
    user.role === "AGENT" ||
    (user.role !== "SUPER_ADMIN" &&
      user.role !== "BRANCH_ADMIN" &&
      !user.permissions.includes("agency:read"))
  ) {
    redirect("/dashboard/home");
  }
  return <ActivityPage />;
}
