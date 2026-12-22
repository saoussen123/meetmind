import type { Metadata } from "next";
import { Figtree, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-figtree",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  // Pages set their own title: "Meetings" becomes "Meetings · MeetMind" in the browser tab
  title: { default: "MeetMind", template: "%s · MeetMind" },
  description: "Turn your meetings into tracked tasks",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // scroll-smooth for the landing anchors; data-scroll-behavior keeps page navigations instant (Next 16)
    <html lang="en" data-scroll-behavior="smooth" className={`${figtree.variable} ${jetbrains.variable} scroll-smooth`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
