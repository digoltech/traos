import { SettingsWorkspace } from "../../../../src/features/management/TabbedSettings";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const initialTab = tab === "notifications" ? "notifications" : "profile";
  return <SettingsWorkspace key={initialTab} initialTab={initialTab} />;
}
