import { SettingsWorkspace } from "../../../../src/features/management/TabbedSettings";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const initialTab = [
    "profile",
    "security",
    "agency",
    "ui",
    "notifications",
    "billing",
    "access",
  ].includes(tab ?? "")
    ? (tab as
        | "profile"
        | "security"
        | "agency"
        | "ui"
        | "notifications"
        | "billing"
        | "access")
    : "profile";
  return <SettingsWorkspace key={initialTab} initialTab={initialTab} />;
}
