import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wasl AI · وصل",
  description: "Intelligent Agents. Smarter Business.",
};

// Locale-aware layouts (/ar, /en) and RTL handling arrive in Milestone 1.2.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
