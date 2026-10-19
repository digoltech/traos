import { privateMetadata } from "../../../src/lib/seo";
export const metadata = privateMetadata;
export default function RequestLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
