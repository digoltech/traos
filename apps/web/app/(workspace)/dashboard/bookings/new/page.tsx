import { BookingWorkspace } from "../../../../../src/features/booking/BookingWorkspace";
export default async function Page({
  searchParams,
}: {
  searchParams?: Promise<{ type?: string; tourId?: string; pnr?: string }>;
}) {
  const params = await searchParams;
  const type = params?.type;
  const initialType =
    type === "tour" || type === "tour-packages" || type === "packages" || params?.tourId
      ? "TOUR"
      : type === "standard" || type === "transport" || type === "trip" || type === "bus"
        ? "TRANSPORT"
        : null;

  return <BookingWorkspace hideHistory initialType={initialType} tourId={params?.tourId} pnr={params?.pnr} />;
}
