import { TicketLookup } from "@/src/features/booking/TicketLookup";
import { PageHeader } from "@/src/ui/PageHeader";

export default function Page() {
  return (
    <>
      <PageHeader
        eyebrow="BOOKING DESK"
        title="Find tickets"
        description="Search by PNR, passenger email or phone and compare every matching ticket."
      />
      <TicketLookup />
    </>
  );
}
