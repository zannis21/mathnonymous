"use server";

import { currentStudentId } from "@/lib/session";
import { isActiveStudent } from "@/lib/assignments";
import { renderMath } from "@/lib/math";
import { codeMatches } from "@/lib/escapeFormat";
import { canPlay, getProgress, getRoom, saveProgress, timeIsUp, type EscapeProgress } from "@/lib/escape";
import { buildView, type EscapeView } from "./view";

async function load(roomId: string) {
  const sid = await currentStudentId();
  if (!sid || !(await isActiveStudent(sid))) throw new Error("Unauthorized");
  const room = await getRoom(roomId);
  if (!room || !(await canPlay(room, sid))) throw new Error("Not found");
  return { sid, room };
}

/** Starts the game, or starts a new attempt after finishing / running out of time. */
export async function startEscape(roomId: string): Promise<EscapeView> {
  const { sid, room } = await load(roomId);
  const prev = await getProgress(roomId, sid);
  if (prev && !prev.finished_at && !timeIsUp(room, prev)) return buildView(room, prev); // already playing
  const p: EscapeProgress = {
    started_at: new Date().toISOString(),
    stage: 0,
    wrong: prev?.wrong ?? 0,
    attempts: (prev?.attempts ?? 0) + 1,
    finished_at: null,
    best_ms: prev?.best_ms ?? null,
  };
  await saveProgress(roomId, sid, p);
  return buildView(room, p);
}

export type AnswerResult = { correct: boolean; explanationHtml: string | null; view: EscapeView; message?: string };

export async function answerEscape(roomId: string, stageIndex: number, answer: string | number | boolean[]): Promise<AnswerResult> {
  const { sid, room } = await load(roomId);
  const p = await getProgress(roomId, sid);
  if (!p) return { correct: false, explanationHtml: null, view: buildView(room, null) };
  if (p.finished_at || timeIsUp(room, p) || p.stage !== stageIndex) {
    return { correct: false, explanationHtml: null, view: buildView(room, p) }; // stale screen: just refresh it
  }

  const st = room.stages[p.stage];
  let ok = false;
  if (st.kind === "code") ok = typeof answer === "string" && codeMatches(answer, st.answers);
  if (st.kind === "mc") ok = answer === st.correct;
  if (st.kind === "tf") {
    ok = Array.isArray(answer) && answer.length === st.statements.length && st.statements.every((x, i) => answer[i] === x.value);
  }

  if (!ok) {
    p.wrong++;
    await saveProgress(roomId, sid, p);
    const message =
      st.kind === "tf" ? "Κάτι δεν είναι σωστό. Η πόρτα μένει κλειστή." : st.kind === "code" ? "Λάθος κωδικός. Η κλειδαριά δεν ανοίγει." : "Λάθος. Η πόρτα μένει κλειστή.";
    return { correct: false, explanationHtml: null, view: buildView(room, p), message };
  }

  p.stage++;
  if (p.stage >= room.stages.length) {
    const now = new Date();
    p.finished_at = now.toISOString();
    const ms = now.getTime() - Date.parse(p.started_at);
    p.best_ms = p.best_ms === null ? ms : Math.min(p.best_ms, ms);
  }
  await saveProgress(roomId, sid, p);
  return { correct: true, explanationHtml: st.explanation ? renderMath(st.explanation) : null, view: buildView(room, p) };
}
