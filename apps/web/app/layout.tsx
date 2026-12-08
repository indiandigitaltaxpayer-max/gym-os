import type { Metadata } from "next";
import "./globals.css";
import { publicOperator } from "../lib/public-operator";

export const metadata: Metadata = {
  title: "Gym Growth OS",
  description: "Daily gym operations, from one focused workspace.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}{publicOperator() && <footer className="public-policy-footer"><a href="/privacy">Privacy</a><a href="/data-deletion">Data deletion</a></footer>}</body>
    </html>
  );
}
