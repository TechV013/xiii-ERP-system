import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Providers } from "@/components/providers";

const dmSans = localFont({
  src: "../../public/fonts/dm-sans-latin.woff2",
  variable: "--font-dm-sans",
  display: "swap",
  weight: "100 900",
});

const cormorant = localFont({
  src: [
    { path: "../../public/fonts/cormorant-latin.woff2", weight: "400 700", style: "normal" },
    { path: "../../public/fonts/cormorant-italic-latin.woff2", weight: "400 700", style: "italic" },
  ],
  variable: "--font-cormorant",
  display: "swap",
});

export const metadata: Metadata = {
  title: "XIII Platform",
  description: "XIII retail operations console",
  icons: { icon: "/13-logo.png", apple: "/13-logo.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${dmSans.variable} ${cormorant.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
