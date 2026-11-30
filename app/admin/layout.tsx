import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Website editor",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div data-admin-shell>{children}</div>;
}
