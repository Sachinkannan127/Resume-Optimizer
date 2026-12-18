import "./globals.css";
import type { Metadata } from "next";
import { Cormorant, Manrope } from "next/font/google";
import { StartupLoader } from "./StartupLoader";

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-manrope",
});
const cormorant = Cormorant({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
  variable: "--font-cormorant",
});

export const metadata: Metadata = {
  title: "ResumeLift | ATS resume optimizer",
  description: "Grounded resume optimization for real job applications.",
  icons: { icon: "/favicon.ico" },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${manrope.variable} ${cormorant.variable}`}>
      <body>
        <StartupLoader />
        {children}
      </body>
    </html>
  );
}
