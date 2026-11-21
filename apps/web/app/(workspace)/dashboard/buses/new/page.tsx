import { BusFormWorkspace } from "../../../../../src/features/transport/BusFormWorkspace";

export default async function NewBusPage({
  searchParams,
}: {
  searchParams: Promise<{ operatorId?: string; agencyId?: string }>;
}) {
  const { operatorId, agencyId } = await searchParams;
  return <BusFormWorkspace initialOperatorId={operatorId} initialAgencyId={agencyId} />;
}
