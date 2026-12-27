import "katex/dist/katex.min.css";
import "./globals.css";
import type { Metadata } from "next";
import ThemeToggle from "@/components/ThemeToggle";

export const metadata: Metadata = {
  title: "Mathnonymous",
  description: "Ο προσωπικός σου χώρος για Μαθηματικά και Φυσική",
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
