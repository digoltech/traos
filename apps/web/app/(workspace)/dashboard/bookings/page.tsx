import { BookingHistory } from "../../../../src/features/booking/BookingHistory";
import { PageHeader } from "../../../../src/ui/PageHeader";
import { redirect } from "next/navigation";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ pnr?: string; search?: string; status?: string; type?: string }>;
}) {
  const { pnr, search, status, type } = await searchParams;
  if (pnr) redirect(`/dashboard/bookings/${encodeURIComponent(pnr)}`);
  return (
    <>
      <PageHeader
        eyebrow="OPERATIONS"
        title="Bookings"
        description="Browse passenger bookings and open a ticket to manage its details."
      />
      <BookingHistory initialSearch={search} initialStatus={status} initialType={type} />
    </>
  );
}
