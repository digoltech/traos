import { OperatorEditPage } from "../../../../../../src/features/transport/OperatorEditPage";

export default async function Page({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  return <OperatorEditPage id={name} />;
}
