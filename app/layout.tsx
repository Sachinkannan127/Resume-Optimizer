import "./globals.css";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "ResumeLift | ATS resume optimizer",
  description: "Grounded resume optimization for real job applications.",
  icons: { icon: "/favicon.ico" },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
