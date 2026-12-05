import { SportFilterProvider } from "@/components/SportFilter";
import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import { AuthProvider } from "@/components/AuthProvider";
import "./globals.css";

const beVietnam = Be_Vietnam_Pro({
  // Only what the app uses: 400 body, 500 captions and labels, 600 headings and buttons, 700 numbers.
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Academy Desk", template: "%s · Academy Desk" },
  description: "Attendance, match score sheets, trial squads and who is Ready, for sports academies.",
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/site.webmanifest",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f7f7fd" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={beVietnam.variable}>
      <body className="min-h-dvh bg-canvas text-ink antialiased selection:bg-primary selection:text-on-primary">
        <a
          href="#main"
          className="fixed left-4 top-4 z-50 -translate-y-24 rounded-xl bg-primary px-3.5 py-2 button-sm font-bold text-on-primary border border-accent/60 focus:translate-y-0"
        >
          Skip to content
        </a>
        <AuthProvider>
          <SportFilterProvider>{children}</SportFilterProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
