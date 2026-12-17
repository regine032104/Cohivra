import type { Metadata, Viewport } from "next";
import { Instrument_Sans } from "next/font/google";
import { cssVariables } from "@cohivra/shared";
import { Shell } from "@/components/Shell";
import { themeScript } from "@/lib/themeScript";
import "./globals.css";
import "./studio.css";
import "./palette-preview.css";
import "@cohivra/editor/editor.css";

const body = Instrument_Sans({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Cohivra",
  description: "Manage projects, meetings, documents and QA tickets in one place.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${body.variable} antialiased`}>
      <head>
        <style>{cssVariables()}</style>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh">
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
