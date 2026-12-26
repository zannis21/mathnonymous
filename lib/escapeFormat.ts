// Plain-text format for an escape room (written by the teacher in the admin page):
//
//   Κλειδώθηκες στο εργαστήριο...        ← text before the first "==" is the intro story
//   ΤΕΛΟΣ: Η πόρτα άνοιξε!               ← optional ending text (shown when the student escapes)
//
//   == Η πόρτα της εισόδου               ← each "==" starts a new room
//   Μια σκουριασμένη κλειδαριά...         ← story lines (optional)
//   Q: Πόσο κάνει $101^2-99^2$;           ← the puzzle
//   ΚΩΔΙΚΟΣ: 400                         ← numeric/text code (several accepted: 0.5 | 1/2)
//   E: $(101-99)(101+99)=400$            ← optional explanation, shown after it opens
//
//   Multiple choice:   - wrong / * correct   (as in the quizzes)
//   True/False:        Σ: true statement  /  Λ: false statement   (all must be marked correctly)

export type Stage =
  | { kind: "code"; title: string; story: string; prompt: string; answers: string[]; explanation: string | null }
  | { kind: "mc"; title: string; story: string; prompt: string; options: string[]; correct: number; explanation: string | null }
  | { kind: "tf"; title: string; story: string; prompt: string; statements: { text: string; value: boolean }[]; explanation: string | null };

export type ParsedEscape = { intro: string; ending: string; stages: Stage[] };

export function parseEscapeText(text: string): { escape: ParsedEscape; errors: string[] } {
  const errors: string[] = [];
  const blocks = text.replace(/\r/g, "").split(/^\s*==\s*/m);
  const head = blocks.shift() ?? "";

  const introLines: string[] = [];
  const endingLines: string[] = [];
  let inEnding = false;
  for (const raw of head.split("\n")) {
    const m = raw.match(/^\s*(ΤΕΛΟΣ|END)\s*:\s*(.*)$/i);
    if (m) { inEnding = true; endingLines.push(m[2]); }
    else (inEnding ? endingLines : introLines).push(raw.trimEnd());
  }

  const stages: Stage[] = [];
  if (!blocks.length) errors.push("Γράψε τουλάχιστον ένα δωμάτιο, που ξεκινά με «==».");

  blocks.forEach((block, i) => {
    const n = i + 1;
    const lines = block.split("\n");
    const title = (lines.shift() ?? "").trim() || `Δωμάτιο ${n}`;
    const story: string[] = [];
    const prompt: string[] = [];
    const explanation: string[] = [];
    const options: string[] = [];
    const statements: { text: string; value: boolean }[] = [];
    let answers: string[] = [];
    let correct = -1;
    let correctCount = 0;
    let mode: "story" | "prompt" | "options" | "tf" | "explanation" | "code" = "story";

    for (const raw of lines) {
      const line = raw.trimEnd();
      let m: RegExpMatchArray | null;
      if ((m = line.match(/^\s*Q\s*:\s*(.*)$/))) { mode = "prompt"; prompt.push(m[1]); }
      else if ((m = line.match(/^\s*(ΚΩΔΙΚΟΣ|ΚΩΔΙΚΌΣ|CODE)\s*:\s*(.*)$/i))) {
        mode = "code";
        answers = m[2].split("|").map((a) => a.trim()).filter(Boolean);
      }
      else if ((m = line.match(/^\s*E\s*:\s*(.*)$/))) { mode = "explanation"; explanation.push(m[1]); }
      else if (mode !== "explanation" && mode !== "story" && (m = line.match(/^\s*([ΣΛ])\s*:\s*(.*)$/))) {
        mode = "tf";
        statements.push({ text: m[2].trim(), value: m[1] === "Σ" });
      }
      else if (mode !== "explanation" && mode !== "story" && (m = line.match(/^\s*([-*])\s+(.*)$/))) {
        mode = "options";
        if (m[1] === "*") { correct = options.length; correctCount++; }
        options.push(m[2].trim());
      }
      else if (mode === "story") story.push(line);
      else if (mode === "prompt") prompt.push(line);
      else if (mode === "explanation") explanation.push(line);
      else if (line.trim() && mode === "options") options[options.length - 1] += " " + line.trim();
      else if (line.trim() && mode === "tf") statements[statements.length - 1].text += " " + line.trim();
    }

    const base = {
      title,
      story: story.join("\n").trim(),
      prompt: prompt.join("\n").trim(),
      explanation: explanation.join("\n").trim() || null,
    };
    const kinds = [answers.length > 0, options.length > 0, statements.length > 0].filter(Boolean).length;
    if (!base.prompt) errors.push(`Δωμάτιο ${n} (${title}): λείπει ο γρίφος (γραμμή «Q:»).`);
    if (kinds === 0) errors.push(`Δωμάτιο ${n} (${title}): βάλε «ΚΩΔΙΚΟΣ:», επιλογές με - και *, ή δηλώσεις με Σ: / Λ:.`);
    if (kinds > 1) errors.push(`Δωμάτιο ${n} (${title}): ένα είδος γρίφου ανά δωμάτιο (κωδικός ή επιλογές ή Σ/Λ).`);
    if (!base.prompt || kinds !== 1) return;

    if (answers.length) stages.push({ kind: "code", ...base, answers });
    else if (options.length) {
      if (options.length < 2 || options.length > 8) errors.push(`Δωμάτιο ${n} (${title}): 2 έως 8 επιλογές.`);
      else if (correctCount !== 1) errors.push(`Δωμάτιο ${n} (${title}): σημείωσε ακριβώς μία σωστή επιλογή με *.`);
      else stages.push({ kind: "mc", ...base, options, correct });
    } else stages.push({ kind: "tf", ...base, statements });
  });

  return {
    escape: { intro: introLines.join("\n").trim(), ending: endingLines.join("\n").trim(), stages },
    errors,
  };
}

function normalize(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, "").replace(/,/g, ".").replace(/−/g, "-");
}

function toNumber(s: string): number | null {
  const t = normalize(s);
  const frac = t.match(/^(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/);
  if (frac) {
    const d = Number(frac[2]);
    return d === 0 ? null : Number(frac[1]) / d;
  }
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

/** Code answers: numbers compare by value (12 = 12,0 = 24/2), anything else as text ignoring case and spaces. */
export function codeMatches(given: string, accepted: string[]): boolean {
  const g = toNumber(given);
  return accepted.some((a) => {
    const v = toNumber(a);
    if (g !== null && v !== null) return Math.abs(g - v) <= 1e-9 * Math.max(1, Math.abs(v));
    return normalize(given) === normalize(a) && normalize(a) !== "";
  });
}
