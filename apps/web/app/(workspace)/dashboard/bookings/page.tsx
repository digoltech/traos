import { BookingHistory } from "../../../../src/features/booking/BookingHistory";
import { PageHeader } from "../../../../src/ui/PageHeader";
import Link from "next/link";
import { Search } from "lucide-react";
import { redirect } from "next/navigation";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ pnr?: string; search?: string }>;
}) {
  const { pnr, search } = await searchParams;
  if (pnr) redirect(`/dashboard/bookings/${encodeURIComponent(pnr)}`);
  return (
    <>
      <PageHeader
        eyebrow="OPERATIONS"
        title="Bookings"
        description="Browse passenger bookings and open a ticket to manage its details."
      />
      <BookingHistory
        initialSearch={search}
        action={
          <Link
            className="button button-secondary"
            href="/dashboard/bookings/find"
          >
            <Search size={16} /> Find ticket
          </Link>
        }
      />
    </>
  );
}
