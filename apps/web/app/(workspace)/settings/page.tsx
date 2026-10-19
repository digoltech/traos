import { redirect } from "next/navigation";
export default async function LegacyPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  redirect(
    tab === "notifications"
      ? "/dashboard/settings?tab=notifications"
      : "/dashboard/settings",
  );
}
