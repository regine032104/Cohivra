import type { Metadata, Viewport } from "next";
import "@fontsource-variable/outfit";
import { cssVariables } from "@cohivra/shared";
import { Shell } from "@/components/Shell";
import { themeScript } from "@/lib/themeScript";
import "./globals.css";
import "./studio.css";
import "./palette-preview.css";
import "@cohivra/editor/editor.css";

import "./workspace.css";
import "./workflows.css";

export const metadata: Metadata = {
  title: "Cohivra",
  description: "Manage projects, meetings, documents and QA tickets in one place.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className="antialiased">
      <head>
        <style>{cssVariables()}</style>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh" spellCheck>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
