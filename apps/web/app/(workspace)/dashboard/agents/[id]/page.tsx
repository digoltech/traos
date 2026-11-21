import { Suspense } from "react";
import { MemberProfile } from "../../../../../src/features/management/MemberProfile";
import { RecordSkeleton } from "../../../../../src/ui/Skeleton";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<RecordSkeleton />}>
      <MemberProfile id={id} />
    </Suspense>
  );
}
