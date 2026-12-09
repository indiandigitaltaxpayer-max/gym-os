import type { Metadata } from "next";
import "./globals.css";
import "./gym-themes.css";
import "./member-fields.css";
import "./member-display.css";
import { publicOperator } from "../lib/public-operator";

export const metadata: Metadata = {
  title: "Gym Growth OS",
  description: "Daily gym operations, from one focused workspace.",
  icons: {
    icon: { url: "/branding/gos-app-icon-1024.png", type: "image/png" },
    shortcut: "/branding/gos-app-icon-1024.png",
    apple: "/branding/gos-app-icon-1024.png",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}{publicOperator() && <footer className="public-policy-footer"><a href="/privacy">Privacy</a><a href="/data-deletion">Data deletion</a></footer>}</body>
    </html>
  );
}
