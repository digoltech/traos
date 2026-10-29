import { TransportPage } from "../../../../../src/features/transport/TransportPage";

export default async function Page({ searchParams }: { searchParams: Promise<{ operatorId?: string }> }) {
  const { operatorId } = await searchParams;
  return <TransportPage resource="buses" operatorId={operatorId} />;
}
