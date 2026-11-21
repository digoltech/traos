import { redirect } from "next/navigation";

export default async function LegacyTicketRedirectPage({
  params,
}: {
  params: Promise<{ pnr: string }>;
}) {
  const { pnr } = await params;
  const cleanPnr = pnr.replace(/^pub-/i, "");
  redirect(`/pub-ticket/pub-${cleanPnr}?share=true`);
}
