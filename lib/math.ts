import katex from "katex";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Text with $inline$ and $$display$$ LaTeX → safe HTML. */
export function renderMath(text: string): string {
  const parts = text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
  return parts
    .map((p) => {
      if (p.length > 4 && p.startsWith("$$") && p.endsWith("$$")) {
        return katex.renderToString(p.slice(2, -2), { displayMode: true, throwOnError: false, trust: false });
      }
      if (p.length > 2 && p.startsWith("$") && p.endsWith("$")) {
        return katex.renderToString(p.slice(1, -1), { throwOnError: false, trust: false });
      }
      return escapeHtml(p).replace(/\n/g, "<br>");
    })
    .join("");
}
