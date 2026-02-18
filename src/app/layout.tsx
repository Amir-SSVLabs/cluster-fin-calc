import type { Metadata } from "next";
import "@/app/globals.css";

export const metadata: Metadata = {
  title: "SSV Cluster Financial Inspector",
  description: "Inspect SSV cluster financials: burn rate, liquidation collateral, and runway.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
