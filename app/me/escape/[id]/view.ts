import { renderMath } from "@/lib/math";
import { timeIsUp, type EscapeProgress, type EscapeRoom } from "@/lib/escape";

export type StageView = {
  title: string;
  storyHtml: string;
  promptHtml: string;
  kind: "code" | "mc" | "tf";
  options?: { i: number; html: string }[];
  statements?: string[];
};

export type EscapeView = {
  status: "intro" | "playing" | "timeup" | "finished";
  total: number;
  stage: number; // rooms already opened
  current: StageView | null;
  deadline: number | null; // epoch ms, null = no timer
  lastMs: number | null; // time of the escape that just finished
  bestMs: number | null;
  timeLimit: number;
  introHtml: string;
  endingHtml: string;
};

function shuffled<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

// Builds what the browser may see. Answers are never included.
export function buildView(room: EscapeRoom, p: EscapeProgress | null): EscapeView {
  const total = room.stages.length;
  const base = {
    total,
    timeLimit: room.time_limit,
    bestMs: p?.best_ms ?? null,
    introHtml: renderMath(room.intro),
    endingHtml: renderMath(room.ending),
  };
  if (!p) return { ...base, status: "intro", stage: 0, current: null, deadline: null, lastMs: null };
  const deadline = room.time_limit > 0 ? Date.parse(p.started_at) + room.time_limit * 60_000 : null;
  if (p.finished_at) {
    return { ...base, status: "finished", stage: total, current: null, deadline, lastMs: Date.parse(p.finished_at) - Date.parse(p.started_at) };
  }
  if (timeIsUp(room, p)) return { ...base, status: "timeup", stage: p.stage, current: null, deadline, lastMs: null };

  const st = room.stages[Math.min(p.stage, total - 1)];
  const current: StageView = {
    title: st.title,
    storyHtml: renderMath(st.story),
    promptHtml: renderMath(st.prompt),
    kind: st.kind,
  };
  if (st.kind === "mc") current.options = shuffled(st.options.map((o, i) => ({ i, html: renderMath(o) })));
  if (st.kind === "tf") current.statements = st.statements.map((x) => renderMath(x.text));
  return { ...base, status: "playing", stage: p.stage, current, deadline, lastMs: null };
}
