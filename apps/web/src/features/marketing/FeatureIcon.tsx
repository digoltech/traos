import {
  Ticket,
  Building2,
  Bus,
  CalendarDays,
  Map,
  Wallet,
  Users,
  ContactRound,
  FileSpreadsheet,
  Bell,
  Settings,
  type LucideIcon,
} from "lucide-react";
const icons: Record<string, LucideIcon> = {
  "bus-booking-software": Ticket,
  "travel-agency-management-software": Building2,
  "bus-fleet-management-software": Bus,
  "trip-scheduling-software": CalendarDays,
  "tour-booking-software": Map,
  "travel-finance-software": Wallet,
  "travel-team-access-software": Users,
  "passenger-management-software": ContactRound,
  "agency-data-management-software": FileSpreadsheet,
  "travel-notifications-software": Bell,
  "agency-settings-software": Settings,
};
export function FeatureIcon({
  slug,
  size = 22,
}: {
  slug: string;
  size?: number;
}) {
  const Icon = icons[slug] ?? Ticket;
  return <Icon size={size} strokeWidth={1.65} aria-hidden="true" />;
}
