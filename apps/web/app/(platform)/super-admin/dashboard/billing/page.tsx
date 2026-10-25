import { PlatformBilling } from "../../../../../src/features/platform/PlatformBilling";

export default async function PlatformBillingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return (
    <PlatformBilling
      initialAgencyId={
        typeof params.agencyId === "string" ? params.agencyId : ""
      }
    />
  );
}
