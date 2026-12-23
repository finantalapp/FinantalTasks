import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { getPreferences } from "@/lib/i18n/server";
import "./globals.css";

const plex = localFont({
  variable: "--font-plex",
  src: [
    { path: "../assets/fonts/IBMPlexSansArabic-Regular.ttf", weight: "400" },
    { path: "../assets/fonts/IBMPlexSansArabic-SemiBold.ttf", weight: "600" },
  ],
});
const alexandria = localFont({ variable: "--font-alexandria", src: "../assets/fonts/Alexandria.ttf", weight: "100 900" });

export const metadata: Metadata = { title: { default: "Finantal Tasks", template: "%s · Finantal Tasks" }, robots: { index: false, follow: false } };
export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f1f5f5" }, { media: "(prefers-color-scheme: dark)", color: "#0c1615" }],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { locale, dir, theme } = await getPreferences();
  return (
    <html lang={locale} dir={dir} data-theme={theme} className={`${plex.variable} ${alexandria.variable}`}>
      <body>{children}</body>
    </html>
  );
}
