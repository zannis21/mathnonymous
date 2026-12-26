"use client";

import { useEffect, useState, useTransition } from "react";
import { answerEscape, startEscape } from "./actions";
import type { EscapeView } from "./view";

function fmt(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export default function EscapeRunner({ roomId, initial }: { roomId: string; initial: EscapeView }) {
  const [view, setView] = useState(initial);
  const [opened, setOpened] = useState<{ explanationHtml: string | null; next: EscapeView } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [choice, setChoice] = useState<number | null>(null);
  const [tf, setTf] = useState<(boolean | null)[]>(() => initial.current?.statements?.map(() => null) ?? []);
  const [now, setNow] = useState(() => Date.now());
  const [pending, startTransition] = useTransition();
  const [shake, setShake] = useState(false);

  useEffect(() => {
    if (view.status !== "playing" || !view.deadline) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [view.status, view.deadline]);

  const left = view.deadline ? view.deadline - now : null;
  const timeUp = view.status === "timeup" || (view.status === "playing" && left !== null && left <= 0);

  function resetInputs(v: EscapeView) {
    setCode("");
    setChoice(null);
    setTf(v.current?.statements ? v.current.statements.map(() => null) : []);
    setMessage(null);
  }

  function start() {
    startTransition(async () => {
      const v = await startEscape(roomId);
      setOpened(null);
      resetInputs(v);
      setNow(Date.now());
      setView(v);
    });
  }

  function submit() {
    const cur = view.current;
    if (!cur) return;
    let answer: string | number | boolean[];
    if (cur.kind === "code") {
      if (!code.trim()) return setMessage("Γράψε τον κωδικό.");
      answer = code;
    } else if (cur.kind === "mc") {
      if (choice === null) return setMessage("Διάλεξε μία απάντηση.");
      answer = choice;
    } else {
      if (tf.some((x) => x === null)) return setMessage("Σημείωσε Σ ή Λ σε όλες τις προτάσεις.");
      answer = tf as boolean[];
    }
    startTransition(async () => {
      const r = await answerEscape(roomId, view.stage, answer);
      if (r.correct) {
        setOpened({ explanationHtml: r.explanationHtml, next: r.view });
        setMessage(null);
      } else if (r.message) {
        setMessage(r.message);
        setShake(true);
        setTimeout(() => setShake(false), 500);
        setView(r.view);
      } else {
        resetInputs(r.view);
        setView(r.view);
      }
    });
  }

  function goOn() {
    if (!opened) return;
    resetInputs(opened.next);
    setView(opened.next);
    setOpened(null);
  }

  const dv = opened ? opened.next : view; // doors reflect the room just opened
  const doors = (
    <div className="row" style={{ justifyContent: "space-between", margin: "8px 0" }}>
      <span style={{ fontSize: 22, letterSpacing: 2 }} aria-label={`Δωμάτιο ${Math.min(dv.stage + 1, dv.total)} από ${dv.total}`}>
        {Array.from({ length: dv.total }, (_, i) => (i < dv.stage ? "🔓" : i === dv.stage ? "🚪" : "🔒")).join(" ")}
      </span>
      {view.status === "playing" && left !== null && (
        <span className="tag" style={{ fontSize: 16, ...(left < 60_000 ? { background: "#fdecec", color: "var(--danger)" } : {}) }}>
          ⏱ {fmt(left)}
        </span>
      )}
    </div>
  );

  if (view.status === "intro") {
    return (
      <div className="card">
        {view.introHtml && <p style={{ marginTop: 0 }} dangerouslySetInnerHTML={{ __html: view.introHtml }} />}
        <p className="muted">
          {view.total} δωμάτια{view.timeLimit ? ` · ${view.timeLimit} λεπτά` : ""}. Κάθε πόρτα ανοίγει με τη σωστή απάντηση.
        </p>
        <button onClick={start} disabled={pending}>Ξεκίνα 🔐</button>
      </div>
    );
  }

  if (opened) {
    return (
      <>
        {doors}
        <div className="card" style={{ borderColor: "var(--ok)" }}>
          <p className="success" style={{ marginTop: 0, fontSize: 20 }}>🔓 Η πόρτα άνοιξε!</p>
          {opened.explanationHtml && <p className="muted" dangerouslySetInnerHTML={{ __html: opened.explanationHtml }} />}
          <button onClick={goOn}>{opened.next.status === "finished" ? "Βγες έξω →" : "Επόμενο δωμάτιο →"}</button>
        </div>
      </>
    );
  }

  if (view.status === "finished") {
    return (
      <div className="card" style={{ borderColor: "var(--ok)", textAlign: "center" }}>
        <p style={{ fontSize: 40, margin: 0 }}>🏆</p>
        {view.endingHtml ? <p dangerouslySetInnerHTML={{ __html: view.endingHtml }} /> : <p>Δραπέτευσες!</p>}
        {view.lastMs !== null && <p><b>Χρόνος: {fmt(view.lastMs)}</b></p>}
        {view.bestMs !== null && <p className="muted">Καλύτερος χρόνος σου: {fmt(view.bestMs)}</p>}
        <button className="secondary" onClick={start} disabled={pending}>Ξαναπαίξε για καλύτερο χρόνο</button>
      </div>
    );
  }

  if (timeUp) {
    return (
      <>
        {doors}
        <div className="card" style={{ borderColor: "var(--danger)", textAlign: "center" }}>
          <p style={{ fontSize: 40, margin: 0 }}>⌛</p>
          <p>Ο χρόνος τελείωσε! Έφτασες στο δωμάτιο {Math.min(view.stage + 1, view.total)} από {view.total}.</p>
          <button onClick={start} disabled={pending}>Προσπάθησε ξανά</button>
        </div>
      </>
    );
  }

  const cur = view.current!;
  return (
    <>
      {doors}
      <div className="card" style={shake ? { animation: "mn-shake .4s" } : undefined}>
        <style>{`@keyframes mn-shake{0%,100%{transform:none}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}`}</style>
        <p className="muted" style={{ marginTop: 0 }}>Δωμάτιο {view.stage + 1} από {view.total}</p>
        <h2 style={{ marginTop: 0 }}>{cur.title}</h2>
        {cur.storyHtml && <p style={{ fontStyle: "italic" }} dangerouslySetInnerHTML={{ __html: cur.storyHtml }} />}
        <p dangerouslySetInnerHTML={{ __html: cur.promptHtml }} />

        {cur.kind === "code" && (
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="Κωδικός"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            style={{ fontSize: 22, letterSpacing: 3, maxWidth: 240 }}
          />
        )}

        {cur.kind === "mc" && (
          <div>
            {cur.options!.map((o) => (
              <label key={o.i} className="row" style={{ padding: "8px 10px", margin: "6px 0", border: "1px solid var(--line)", borderRadius: 8, cursor: "pointer", background: choice === o.i ? "#eef1fd" : undefined }}>
                <input type="radio" name="mc" checked={choice === o.i} onChange={() => setChoice(o.i)} />
                <span dangerouslySetInnerHTML={{ __html: o.html }} />
              </label>
            ))}
          </div>
        )}

        {cur.kind === "tf" && (
          <div>
            {cur.statements!.map((html, i) => (
              <div key={i} className="row" style={{ justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                <span dangerouslySetInnerHTML={{ __html: html }} />
                <span className="row">
                  {([true, false] as const).map((v) => (
                    <button
                      key={String(v)}
                      type="button"
                      className={tf[i] === v ? "" : "secondary"}
                      onClick={() => setTf((t) => t.map((x, j) => (j === i ? v : x)))}
                    >
                      {v ? "Σ" : "Λ"}
                    </button>
                  ))}
                </span>
              </div>
            ))}
          </div>
        )}

        {message && <p className="error">{message}</p>}
        <p><button onClick={submit} disabled={pending}>{cur.kind === "code" ? "Δοκίμασε τον κωδικό 🔑" : "Άνοιξε την πόρτα 🔑"}</button></p>
      </div>
    </>
  );
}
