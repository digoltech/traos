import { BookingWorkspace } from "../../../../../src/features/booking/BookingWorkspace";

export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<{ type?: string; tourId?: string; pnr?: string; tripId?: string }>;
}) {
  const params = await searchParams;
  const type = params?.type;
  const tourId = params?.tourId;
  const tripId = params?.tripId;
  const initialType =
    type === "tour" || type === "tour-packages" || type === "packages" || tourId
      ? "TOUR"
      : type === "standard" || type === "transport" || type === "trip" || type === "bus" || tripId
        ? "TRANSPORT"
        : null;

  return (
    <BookingWorkspace
      hideHistory
      initialType={initialType}
      tripId={tripId}
      tourId={tourId}
      pnr={params?.pnr}
    />
  );
}
