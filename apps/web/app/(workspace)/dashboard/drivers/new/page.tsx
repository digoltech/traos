import { EntityRecordPage } from "../../../../../src/features/management/EntityRecordPage";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ agencyId?: string; routeId?: string; operatorId?: string }>;
}) {
  const query = await searchParams;
  return (
    <EntityRecordPage
      resource="drivers"
      mode="new"
      initialAgencyId={query.agencyId}
      initialOperatorId={query.operatorId}
      routeId={query.routeId}
    />
  );
}
