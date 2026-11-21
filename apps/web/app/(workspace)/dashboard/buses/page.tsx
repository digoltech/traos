import { TransportPage } from "../../../../src/features/transport/TransportPage";

export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const resolved = await searchParams;
  return <TransportPage resource="buses" initialTab={resolved?.tab} />;
}
