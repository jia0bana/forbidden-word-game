import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "注音猜聖誕禮物",
  description: "蕉バナ Bana 聖誕夜直播：每個字只寫第一個注音，讓 Bana 來猜禮物。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta property="og:title" content="注音猜聖誕禮物" />
        <meta name="twitter:card" content="summary" />
      </head>
      <body>{children}</body>
    </html>
  );
}
