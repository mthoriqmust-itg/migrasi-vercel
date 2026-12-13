import type { Metadata } from "next";
import { Toaster } from "react-hot-toast"; // <-- IMPORT INI
import "./globals.css";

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
      <body>
        {children}
        {/* TAMBAHKAN INI AGAR TOAST MUNCUL */}
        <Toaster position="top-center" reverseOrder={false} /> 
      </body>
    </html>
  );
}