import type { Metadata } from "next";
import "./globals.css"; // Pastikan file CSS global kamu di-import di sini

export const metadata: Metadata = {
  title: "Dorokdok App",
  description: "Sistem Pembukuan UMKM",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}