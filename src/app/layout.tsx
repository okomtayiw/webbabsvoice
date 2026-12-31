import type { Metadata } from "next";
import "./globals.css";
import { LanguageProvider } from "./language";

export const metadata: Metadata = {
  title: { default: "Babs AI Voice — Pemisah Audio", template: "%s · Babs AI Voice" },
  description: "Pisahkan vokal dan instrumen dari file atau video YouTube, lalu atur setiap track di mixer.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="id" className="dark"><body><LanguageProvider>{children}</LanguageProvider></body></html>;
}
