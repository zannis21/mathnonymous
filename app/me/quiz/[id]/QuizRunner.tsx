"use client";

import { useMemo, useState } from "react";
import { submitQuiz, type QuizResult } from "../actions";

type Q = { id: string; promptHtml: string; optionsHtml: string[] };

function shuffledOrder(n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  if (n <= 2) return a; // keep Σωστό/Λάθος in place
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function QuizRunner({ quizId, questions }: { quizId: string; questions: Q[] }) {
  const [round, setRound] = useState(0);
  const orders = useMemo(() => questions.map((q) => shuffledOrder(q.optionsHtml.length)), [questions, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [busy, setBusy] = useState(false);

  const answered = Object.keys(answers).length;

  async function submit() {
    if (answered < questions.length && !confirm(`Έχεις αφήσει ${questions.length - answered} αναπάντητες. Υποβολή;`)) return;
    setBusy(true);
    const res = await submitQuiz(quizId, answers);
    setBusy(false);
    setResult(res);
    window.scrollTo({ top: 0 });
  }

  function restart() {
    setAnswers({});
    setIdx(0);
    setResult(null);
    setRound((r) => r + 1);
  }

  // ---------- Results ----------
  if (result && !result.error) {
    const pct = Math.round((100 * (result.score ?? 0)) / Math.max(1, result.total ?? 1));
    return (
      <>
        <div className="card" style={{ textAlign: "center" }}>
          <div style={{ fontSize: 44, fontWeight: 700, color: pct >= 50 ? "var(--ok)" : "var(--danger)" }}>
            {result.score} / {result.total}
          </div>
          <p style={{ margin: "4px 0" }}>{pct}%{pct === 100 ? " — τέλεια! 🎉" : pct >= 80 ? " — πολύ καλά!" : pct >= 50 ? " — καλή προσπάθεια" : " — ξαναδές τη θεωρία και προσπάθησε πάλι"}</p>
          <p className="muted" style={{ margin: 0 }}>Καλύτερο σκορ σου: {result.best} / {result.total}</p>
          <p><button onClick={restart}>Ξανά το τεστ</button></p>
        </div>
        <h2>Διόρθωση</h2>
        {questions.map((q, i) => {
          const r = result.review!.find((x) => x.id === q.id)!;
          return (
            <div key={q.id} className="card" style={{ borderColor: r.ok ? "var(--ok-line)" : "var(--bad-line)" }}>
              <p style={{ marginTop: 0 }}>
                <b>{i + 1}.</b> {r.ok ? "✅" : "❌"} <span dangerouslySetInnerHTML={{ __html: q.promptHtml }} />
              </p>
              {!r.ok && (
                <p className="error" style={{ margin: "4px 0" }}>
                  Η απάντησή σου: {r.chosen === null || r.chosen < 0 ? "—" : <span dangerouslySetInnerHTML={{ __html: q.optionsHtml[r.chosen] }} />}
                </p>
              )}
              <p className="success" style={{ margin: "4px 0" }}>
                Σωστή: <span dangerouslySetInnerHTML={{ __html: q.optionsHtml[r.correct] }} />
              </p>
              {r.explanationHtml && <p className="muted" dangerouslySetInnerHTML={{ __html: r.explanationHtml }} />}
            </div>
          );
        })}
      </>
    );
  }

  // ---------- Taking the quiz ----------
  const q = questions[idx];
  const order = orders[idx];
  return (
    <>
      <div style={{ height: 6, background: "var(--line)", borderRadius: 99, margin: "8px 0 16px" }}>
        <div style={{ height: 6, width: `${(100 * (idx + 1)) / questions.length}%`, background: "var(--accent)", borderRadius: 99 }} />
      </div>
      <div className="card">
        <p className="muted" style={{ marginTop: 0 }}>Ερώτηση {idx + 1} από {questions.length}</p>
        <p style={{ fontSize: 18 }} dangerouslySetInnerHTML={{ __html: q.promptHtml }} />
        <div style={{ display: "grid", gap: 8 }}>
          {order.map((orig) => {
            const picked = answers[q.id] === orig;
            return (
              <button
                key={orig}
                className={picked ? "" : "secondary"}
                style={{ textAlign: "left", fontSize: 16 }}
                onClick={() => setAnswers((a) => ({ ...a, [q.id]: orig }))}
              >
                <span dangerouslySetInnerHTML={{ __html: q.optionsHtml[orig] }} />
              </button>
            );
          })}
        </div>
      </div>
      {result?.error && <p className="error">{result.error}</p>}
      <div className="row" style={{ justifyContent: "space-between" }}>
        <button className="secondary" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>← Πίσω</button>
        <span className="muted">{answered}/{questions.length} απαντημένες</span>
        {idx < questions.length - 1 ? (
          <button onClick={() => setIdx(idx + 1)}>Επόμενη →</button>
        ) : (
          <button onClick={submit} disabled={busy}>{busy ? "Περίμενε…" : "Υποβολή"}</button>
        )}
      </div>
    </>
  );
}
