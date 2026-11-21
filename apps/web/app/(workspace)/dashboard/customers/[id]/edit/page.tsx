import { redirect } from "next/navigation";
import { getRequestUser } from "../../../../../../src/features/auth/server";
import { CustomerForm } from "../../../../../../src/features/management/CustomerForm";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await getRequestUser();
  if (!user) redirect("/auth/login");
  if (!user.agencyId || !user.permissions.includes("booking:create")) redirect("/dashboard/customers");
  const { id } = await params;
  return <CustomerForm customerId={id} />;
}
