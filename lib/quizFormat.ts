// Plain-text format for writing many questions at once:
//
//   Q: Ποια είναι η παράγωγος της $x^2$;
//   - $x$
//   * $2x$          ← the correct answer starts with *
//   - $x^2/2$
//   E: Κανόνας δύναμης: $(x^n)' = nx^{n-1}$.   (optional explanation)
//
// Each question starts with "Q:". Prompt and explanation may span several lines.

export type ParsedQuestion = { prompt: string; options: string[]; correct: number; explanation: string | null };

export function parseQuizText(text: string): { questions: ParsedQuestion[]; errors: string[] } {
  const questions: ParsedQuestion[] = [];
  const errors: string[] = [];
  const blocks = text.replace(/\r/g, "").split(/^\s*Q:\s*/m).slice(1);
  if (!blocks.length && text.trim()) errors.push("Κάθε ερώτηση πρέπει να ξεκινά με «Q:».");

  blocks.forEach((block, i) => {
    const n = i + 1;
    const prompt: string[] = [];
    const options: string[] = [];
    const explanation: string[] = [];
    let correct = -1;
    let correctCount = 0;
    let mode: "prompt" | "options" | "explanation" = "prompt";

    for (const raw of block.split("\n")) {
      const line = raw.trimEnd();
      const opt = line.match(/^\s*([-*])\s+(.*)$/);
      const exp = line.match(/^\s*E:\s*(.*)$/);
      if (exp) {
        mode = "explanation";
        explanation.push(exp[1]);
      } else if (opt && mode !== "explanation") {
        mode = "options";
        if (opt[1] === "*") {
          correct = options.length;
          correctCount++;
        }
        options.push(opt[2].trim());
      } else if (mode === "prompt") {
        prompt.push(line);
      } else if (mode === "explanation") {
        explanation.push(line);
      } else if (line.trim()) {
        options[options.length - 1] += " " + line.trim(); // continuation of an option
      }
    }

    const p = prompt.join("\n").trim();
    if (!p) errors.push(`Ερώτηση ${n}: λείπει η εκφώνηση.`);
    if (options.length < 2) errors.push(`Ερώτηση ${n}: χρειάζονται τουλάχιστον 2 επιλογές (γραμμές που ξεκινούν με - ή *).`);
    if (options.length > 8) errors.push(`Ερώτηση ${n}: έως 8 επιλογές.`);
    if (correctCount !== 1) errors.push(`Ερώτηση ${n}: σημείωσε ακριβώς μία σωστή απάντηση με *.`);
    if (p && options.length >= 2 && options.length <= 8 && correctCount === 1) {
      questions.push({ prompt: p, options, correct, explanation: explanation.join("\n").trim() || null });
    }
  });
  return { questions, errors };
}

export function toQuizText(qs: { prompt: string; options: string[]; correct: number; explanation: string | null }[]): string {
  return qs
    .map((q) =>
      [`Q: ${q.prompt}`, ...q.options.map((o, i) => `${i === q.correct ? "*" : "-"} ${o}`), q.explanation ? `E: ${q.explanation}` : null]
        .filter(Boolean)
        .join("\n")
    )
    .join("\n\n");
}
