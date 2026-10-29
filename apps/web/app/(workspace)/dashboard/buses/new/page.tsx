import { BusFormWorkspace } from "../../../../../src/features/transport/BusFormWorkspace";

export default async function NewBusPage({
  searchParams,
}: {
  searchParams: Promise<{ operatorId?: string }>;
}) {
  const { operatorId } = await searchParams;
  return <BusFormWorkspace initialOperatorId={operatorId} />;
}
