import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mathnonymous",
  description: "Ο προσωπικός σου χώρος για Μαθηματικά και Φυσική",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="el">
      <body>
        <header className="top">
          <a href="/" className="brand">Math<span>nonymous</span></a>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
