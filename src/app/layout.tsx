import type { Metadata, Viewport } from "next";
import { RegisterSW } from "@/components/RegisterSW";
import { SITE } from "@/lib/site-meta";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Elevé | Resume tailor",
  description:
    "Paste a job description, find the experience you already have that fits, and build a tailored resume that applicant tracking systems can read. It's free, has no ads or in-app purchases, and runs on your device.",
  applicationName: "Elevé",
  manifest: `${BASE_PATH}/manifest.webmanifest`,
  icons: {
    icon: `${BASE_PATH}/icon.svg`,
    apple: `${BASE_PATH}/apple-touch-icon.png`,
  },
  appleWebApp: { capable: true, title: "Elevé", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Night Shift's paper, the default theme and the site's. The app changes it with the chosen theme (useThemeColor).
  themeColor: "#0e1621",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <RegisterSW />
        {children}
      </body>
    </html>
  );
}
