import { PlatformAgencyDetail } from "../../../../../../src/features/platform/PlatformAgencyDetail";

export default async function PlatformAgencyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PlatformAgencyDetail agencyId={id} />;
}
