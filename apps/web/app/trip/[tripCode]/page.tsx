import { redirect } from "next/navigation";

export default async function LegacyTripRedirectPage({
  params,
}: {
  params: Promise<{ tripCode: string }>;
}) {
  const { tripCode } = await params;
  const cleanTripCode = tripCode.replace(/^pub-/i, "");
  redirect(`/pub-trip/pub-${cleanTripCode}?share=true`);
}
