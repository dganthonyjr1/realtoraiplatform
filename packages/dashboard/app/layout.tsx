import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SIA Realtor AI — Dashboard",
  description: "Speed-to-lead, conversion, revenue and reputation analytics for realtors.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="min-h-screen">
          <header className="border-b border-slate-200 bg-white">
            <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
              <div className="flex items-center gap-2">
                <span className="text-lg font-semibold text-brand">SIA Realtor AI</span>
                <span className="rounded bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">
                  Dashboard
                </span>
              </div>
              <span className="text-sm text-slate-500">Speed to lead, on autopilot</span>
            </div>
          </header>
          <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
