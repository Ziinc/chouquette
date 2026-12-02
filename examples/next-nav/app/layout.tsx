import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Next navigation" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex-col gap-4 p-6">{children}</body>
    </html>
  );
}
