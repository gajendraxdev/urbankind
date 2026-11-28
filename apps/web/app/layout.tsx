import { PlatformProvider } from "@/components/provider";
import { NotificationProvider } from "@/features/notifications/notification-provider";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  icons: {
    icon: [
      { url: "/urbankind-icon.svg", type: "image/svg+xml" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  title: { default: "UrbanKind: Better cities, together.", template: "%s · UrbanKind" },
  description:
    "Report local issues, connect with community organisations, and turn shared care into visible change. Your city starts with you.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const selectedCity = (await cookies()).get("uk_city")?.value;
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <PlatformProvider
          initialCity={selectedCity ?? "pune"}
          initialLocationChosen={!!selectedCity}
        >
          <NotificationProvider>{children}</NotificationProvider>
        </PlatformProvider>
      </body>
    </html>
  );
}
