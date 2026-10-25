import type { ReactNode } from "react";
import { privateMetadata } from "../../../src/lib/seo";
export const metadata = {
  ...privateMetadata,
  title: "Super-admin",
  openGraph: null,
  twitter: null,
  alternates: { canonical: null },
};
export default function AdminArea({ children }: { children: ReactNode }) {
  return children;
}
