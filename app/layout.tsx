import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Devanagari } from "next/font/google";
import { LanguageProvider } from "@/lib/i18n";
import { CompareProvider } from "@/lib/compareStore";
import { DataProvider } from "@/lib/dataProvider";
import { LocationProvider } from "@/lib/locationProvider";
import { SituationProvider } from "@/lib/situation";
import { LocationPermissionSheet } from "@/components/LocationPermissionSheet";
import { AppShell } from "@/components/AppShell";
import { PwaProvider } from "@/components/PwaRegister";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-devanagari",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SehatSaarthi | Right hospital. Right cost. No confusion.",
  description:
    "AI-powered smart healthcare navigator and transparent medical cost platform for Tier 2 & Tier 3 India.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/icon-192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SehatSaarthi",
  },
};

export const viewport: Viewport = {
  themeColor: "#0F766E",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${notoDevanagari.variable}`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var l=localStorage.getItem('sehatsaarthi_lang');if(l==='hi'||l==='en'){document.documentElement.lang=l;}}catch(e){}",
          }}
        />
      </head>
      <body className="font-sans antialiased">
        <LanguageProvider>
          <PwaProvider>
            <DataProvider>
              <LocationProvider>
                <SituationProvider>
                  <CompareProvider>
                    <AppShell>{children}</AppShell>
                    <LocationPermissionSheet />
                  </CompareProvider>
                </SituationProvider>
              </LocationProvider>
            </DataProvider>
          </PwaProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
