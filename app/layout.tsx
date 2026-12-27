import "katex/dist/katex.min.css";
import "./globals.css";
import type { Metadata } from "next";
import ThemeToggle from "@/components/ThemeToggle";

export const metadata: Metadata = {
  metadataBase: new URL("https://mathnonymous.com"),
  title: "Mathnonymous · Ιδιαίτερα μαθήματα Μαθηματικών και Φυσικής",
  description:
    "Ιδιαίτερα μαθήματα Μαθηματικών και Φυσικής για Γυμνάσιο, Λύκειο και διαγωνισμούς (Θαλής, Ευκλείδης, Αρχιμήδης). Σημειώσεις, λυμένες ασκήσεις, τεστ και escape rooms σε έναν προσωπικό χώρο για κάθε μαθητή.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "https://mathnonymous.com",
    siteName: "Mathnonymous",
    locale: "el_GR",
    title: "Mathnonymous · Μαθηματικά και Φυσική",
    description: "Ιδιαίτερα μαθήματα Μαθηματικών και Φυσικής, με προσωπικό χώρο για κάθε μαθητή.",
  },
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="el" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("mn-theme");if(!t)t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}`,
          }}
        />
      </head>
      <body>
        <header className="top">
          <ThemeToggle />
          <a href="/" className="brand">Math<span>nonymous</span></a>
        </header>
        <main>{children}</main>
        <footer className="muted" style={{ textAlign: "center", padding: "0 16px 32px" }}>
          <a href="/privacy" style={{ color: "inherit" }}>Πολιτική απορρήτου</a>
        </footer>
      </body>
    </html>
  );
}
