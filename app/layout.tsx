import "./globals.css";
import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import { StartupLoader } from "./StartupLoader";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-poppins",
});

export const metadata: Metadata = {
  title: "ResumeLift | ATS resume optimizer",
  description: "Grounded resume optimization for real job applications.",
  icons: { icon: "/favicon.ico" },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={poppins.variable}>
      <body>
        <StartupLoader />
        {children}
      </body>
    </html>
  );
}
