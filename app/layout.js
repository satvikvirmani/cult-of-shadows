import { Fraunces, Manrope, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const display = Fraunces({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-display", display: "swap" });
const sans = Manrope({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-sans", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-mono", display: "swap" });

export const metadata = {
  title: "Cult of Shadows",
  description: "A hidden-role party game for 5–10 players: one shared board, every player on their phone.",
};
export const viewport = { width: "device-width", initialScale: 1, maximumScale: 1, themeColor: "#0d0c0b" };

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-type="software" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <head>
        <meta name="page-type" content="software" />
        <meta name="site-kind" content="gaming" />
      </head>
      <body>{children}</body>
    </html>
  );
}
