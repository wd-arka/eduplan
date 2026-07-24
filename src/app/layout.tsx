import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EduPlan",
  description: "Generator grafików dla placówek edukacyjnych",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pl">
      <body>{children}</body>
    </html>
  );
}
