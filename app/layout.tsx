import type { Metadata, Viewport } from "next";
import Script from "next/script";
import {
  Bebas_Neue,
  Bricolage_Grotesque,
  DM_Sans,
  Libre_Franklin,
  Oswald,
  Playfair_Display,
  Public_Sans,
  Roboto_Condensed,
  Source_Serif_4,
  Space_Grotesk,
} from "next/font/google";

import "./globals.css";

const publicSans = Public_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-public-sans",
});

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-bricolage",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-dm-sans",
  preload: false,
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-space-grotesk",
  preload: false,
});

const oswald = Oswald({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-oswald",
  preload: false,
});

const robotoCondensed = Roboto_Condensed({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-roboto-condensed",
  preload: false,
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-playfair",
  preload: false,
});

const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-source-serif",
  preload: false,
});

const bebasNeue = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-bebas-neue",
  preload: false,
});

const libreFranklin = Libre_Franklin({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-libre-franklin",
  preload: false,
});

const boardFontVariables = [
  publicSans.variable,
  bricolage.variable,
  dmSans.variable,
  spaceGrotesk.variable,
  oswald.variable,
  robotoCondensed.variable,
  playfair.variable,
  sourceSerif.variable,
  bebasNeue.variable,
  libreFranklin.variable,
].join(" ");

export const metadata: Metadata = {
  title: { default: "MenuLoop", template: "%s · MenuLoop" },
  description: "Manage restaurant menu screens.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={boardFontVariables} suppressHydrationWarning>
      <body>
        <Script id="menuloop-theme" strategy="beforeInteractive">
          {`(function(){try{var t=localStorage.getItem("menuloop-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}})();`}
        </Script>
        {children}
      </body>
    </html>
  );
}
