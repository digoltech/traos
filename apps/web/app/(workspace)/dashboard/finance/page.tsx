import { FinanceWorkspace } from "../../../../src/features/finance/FinanceWorkspace";

export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const resolved = await searchParams;
  return <FinanceWorkspace initialTab={resolved?.tab} />;
}
