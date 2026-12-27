"use client";

import { useEffect, useState } from "react";

export default function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);
  const flip = () => {
    const t = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem("mn-theme", t);
    } catch {
      /* ignore */
    }
    setTheme(t);
  };
  return (
    <button type="button" className="theme-toggle noprint" onClick={flip} aria-label={theme === "dark" ? "Φωτεινό θέμα" : "Σκοτεινό θέμα"} title={theme === "dark" ? "Φωτεινό θέμα" : "Σκοτεινό θέμα"}>
      {theme === "dark" ? "☀️" : "🌙"}
    </button>
  );
}
