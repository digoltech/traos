import { RouteCreateWizard } from "../../../../../src/features/transport/RouteCreateWizard";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ agencyId?: string }>;
}) {
  const query = await searchParams;
  return <RouteCreateWizard initialAgencyId={query.agencyId} />;
}
