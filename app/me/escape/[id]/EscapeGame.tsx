"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { answerEscape, startEscape } from "./actions";
import type { EscapeView } from "./view";
import { DOOR_X, FLOOR, H, OBJ_X, W, drawScene, objectFor, type SceneState } from "./scene";

export function fmt(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// ---------- tiny synthesized sounds (no audio files) ----------
export function useSound() {
  const ctxRef = useRef<AudioContext | null>(null);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    try {
      setMuted(localStorage.getItem("mn-escape-muted") === "1");
    } catch {
      /* storage unavailable */
    }
  }, []);
  const toggle = () =>
    setMuted((m) => {
      try {
        localStorage.setItem("mn-escape-muted", m ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !m;
    });
  const tone = useCallback(
    (freq: number, dur: number, type: OscillatorType = "sine", vol = 0.08, slideTo?: number, delay = 0) => {
      if (muted) return;
      try {
        if (!ctxRef.current) ctxRef.current = new AudioContext();
        const ac = ctxRef.current;
        const o = ac.createOscillator();
        const g = ac.createGain();
        const t0 = ac.currentTime + delay;
        o.type = type;
        o.frequency.setValueAtTime(freq, t0);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
        g.gain.setValueAtTime(vol, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g).connect(ac.destination);
        o.start(t0);
        o.stop(t0 + dur);
      } catch {
        /* audio not available */
      }
    },
    [muted]
  );
  const sfx = {
    step: () => tone(90 + Math.random() * 30, 0.06, "triangle", 0.03),
    open: () => {
      tone(523, 0.18, "sine", 0.09);
      tone(659, 0.18, "sine", 0.09, undefined, 0.12);
      tone(784, 0.35, "sine", 0.09, undefined, 0.24);
    },
    wrong: () => tone(160, 0.35, "sawtooth", 0.06, 90),
    door: () => tone(140, 0.6, "triangle", 0.07, 70),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, "sine", 0.08, undefined, i * 0.15)),
    click: () => tone(700, 0.05, "square", 0.03),
  };
  return { muted, toggle, sfx };
}

type Opened = { explanationHtml: string | null; next: EscapeView };

export default function EscapeGame({ roomId, title, initial, classicHref }: { roomId: string; title: string; initial: EscapeView; classicHref: string }) {
  const [view, setView] = useState(initial);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [modal, setModal] = useState<"puzzle" | "solved" | null>(null);
  const [bubble, setBubble] = useState<{ title?: string; html: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [choice, setChoice] = useState<number | null>(null);
  const [tf, setTf] = useState<(boolean | null)[]>(() => initial.current?.statements?.map(() => null) ?? []);
  const [now, setNow] = useState(() => Date.now());
  const [ending, setEnding] = useState(initial.status === "finished");
  const [near, setNear] = useState<"object" | "door" | null>(null);
  const [pending, startTransition] = useTransition();
  const { muted, toggle, sfx: sfxNow } = useSound();
  const sfxRef = useRef(sfxNow);
  sfxRef.current = sfxNow;
  const sfx = sfxRef.current;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const sim = useRef({
    x: 90,
    dir: 1 as 1 | -1,
    target: null as number | null,
    left: false,
    right: false,
    phase: 0,
    walking: false,
    door: 0,
    fade: 1, // 1 = black, 0 = visible
    fadeTo: 0,
    afterFade: null as null | (() => void),
    openWhenThere: null as null | "object" | "door",
    stepAcc: 0,
    blink: 0,
    t: 0,
  });

  // Keep the latest state reachable from the animation loop.
  const live = useRef({ view, opened, modal, ending });
  live.current = { view, opened, modal, ending };

  const resetInputs = (v: EscapeView) => {
    setCode("");
    setChoice(null);
    setTf(v.current?.statements ? v.current.statements.map(() => null) : []);
    setMessage(null);
  };

  const showStory = useCallback((v: EscapeView) => {
    if (v.status === "playing" && v.current) {
      setBubble({ title: `Δωμάτιο ${v.stage + 1}: ${v.current.title}`, html: v.current.storyHtml || "Ψάξε γύρω σου… κάτι κρύβει τον γρίφο." });
    }
  }, []);

  useEffect(() => {
    if (initial.status === "playing") showStory(initial);
  }, [initial, showStory]);

  // ---------- actions ----------
  const start = () => {
    sfxRef.current.click();
    startTransition(async () => {
      const v = await startEscape(roomId);
      setOpened(null);
      setEnding(false);
      setModal(null);
      resetInputs(v);
      setNow(Date.now());
      sim.current.x = 90;
      sim.current.door = 0;
      sim.current.fade = 1;
      sim.current.fadeTo = 0;
      setView(v);
      showStory(v);
    });
  };

  const openPuzzle = () => {
    const { view: v, opened: o } = live.current;
    if (v.status !== "playing" || o) return;
    sfxRef.current.click();
    setBubble(null);
    setModal("puzzle");
  };

  const tryDoor = () => {
    const { opened: o } = live.current;
    if (!o) {
      sfxRef.current.wrong();
      setBubble({ html: "Η πόρτα είναι κλειδωμένη! 🔒 Βρες τον γρίφο στο δωμάτιο (το αντικείμενο με το <b>?</b>)." });
      return;
    }
    sfxRef.current.door();
    const s = sim.current;
    s.fadeTo = 1;
    s.afterFade = () => {
      const next = o.next;
      setOpened(null);
      if (next.status === "finished") {
        setEnding(true);
        setView(next);
        sfxRef.current.win();
      } else {
        resetInputs(next);
        setView(next);
        showStory(next);
      }
      s.x = 90;
      s.dir = 1;
      s.target = null;
      s.door = 0;
      s.fadeTo = 0;
    };
  };

  const submit = () => {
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
        sfxRef.current.open();
        setOpened({ explanationHtml: r.explanationHtml, next: r.view });
        setModal("solved");
        setMessage(null);
      } else if (r.message) {
        sfxRef.current.wrong();
        setMessage(r.message);
        setView(r.view);
      } else {
        setModal(null);
        resetInputs(r.view);
        setView(r.view);
      }
    });
  };

  // ---------- keyboard ----------
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (live.current.modal) return;
      const s = sim.current;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        s.left = true;
        s.target = null;
        e.preventDefault();
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        s.right = true;
        s.target = null;
        e.preventDefault();
      } else if (e.key === "e" || e.key === "E" || e.key === "Enter" || e.key === " ") {
        const n = nearOf(s.x);
        if (n === "object") openPuzzle();
        else if (n === "door") tryDoor();
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => {
      const s = sim.current;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") s.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") s.right = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- animation loop ----------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const dark = document.createElement("canvas");
    dark.width = W;
    dark.height = H;
    let raf = 0;
    let last = performance.now();
    let lastNear: "object" | "door" | null = null;
    let clock = 0;

    const loop = (nowMs: number) => {
      const dt = Math.min(0.05, (nowMs - last) / 1000);
      last = nowMs;
      const s = sim.current;
      const { view: v, opened: o, modal: m, ending: end } = live.current;
      s.t += dt;

      // movement
      let vx = 0;
      if (!m) {
        if (s.left) vx -= 1;
        if (s.right) vx += 1;
        if (s.target !== null && vx === 0) {
          const d = s.target - s.x;
          if (Math.abs(d) < 6) {
            s.target = null;
            const want = s.openWhenThere;
            s.openWhenThere = null;
            if (want === "object" && nearOf(s.x) === "object") openPuzzle();
            if (want === "door" && nearOf(s.x) === "door") tryDoor();
          } else vx = Math.sign(d);
        }
      }
      const playing = v.status === "playing" && !end;
      if (!playing && !end) vx = 0;
      s.walking = vx !== 0;
      if (vx) {
        s.dir = vx > 0 ? 1 : -1;
        s.x = Math.max(60, Math.min(W - 40, s.x + vx * 230 * dt));
        s.phase += dt * 11;
        s.stepAcc += dt;
        if (s.stepAcc > 0.28) {
          s.stepAcc = 0;
          sfxRef.current.step();
        }
      }

      // door animation & fade
      const wantDoor = o ? 1 : 0;
      s.door += (wantDoor - s.door) * Math.min(1, dt * 3);
      s.fade += (s.fadeTo - s.fade) * Math.min(1, dt * 4);
      if (s.afterFade && Math.abs(s.fade - s.fadeTo) < 0.03 && s.fadeTo === 1) {
        const f = s.afterFade;
        s.afterFade = null;
        f();
      }
      // owl blink
      s.blink = Math.max(0, s.blink - dt);
      if (Math.random() < dt * 0.3) s.blink = 0.15;

      // walking into the open doorway goes through it
      if (playing && o && !m && s.fadeTo === 0 && s.x > DOOR_X - 25) tryDoor();

      const n = playing ? nearOf(s.x) : null;
      if (n !== lastNear) {
        lastNear = n;
        setNear(n);
      }

      const room = end ? 99 : v.status === "playing" ? v.stage : 0;
      const roomTitle = v.current?.title ?? "";
      const state: SceneState = {
        room,
        kind: objectFor(roomTitle, room),
        t: s.t,
        solved: !!o,
        doorOpen: s.door,
        near: n,
        player: { x: s.x, dir: s.dir, walking: s.walking, phase: s.phase },
        owlBlink: s.blink,
        outdoor: end,
      };
      ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      drawScene(ctx, state, dark);
      if (s.fade > 0.01) {
        ctx.fillStyle = `rgba(0,0,0,${s.fade})`;
        ctx.fillRect(0, 0, W, H);
      }

      clock += dt;
      if (clock > 0.5) {
        clock = 0;
        setNow(Date.now());
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- pointer (tap to walk / tap objects) ----------
  const onCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { view: v, modal: m, ending: end } = live.current;
    if (m || end || v.status !== "playing") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    const s = sim.current;
    const onObject = Math.abs(x - OBJ_X) < 95 && y > FLOOR - 210 && y < FLOOR + 10;
    const onDoor = Math.abs(x - DOOR_X) < 65 && y > FLOOR - 200 && y < FLOOR + 10;
    if (onObject) {
      if (nearOf(s.x) === "object") return openPuzzle();
      s.target = OBJ_X - 70;
      s.openWhenThere = "object";
    } else if (onDoor) {
      if (nearOf(s.x) === "door") return tryDoor();
      s.target = DOOR_X - 60;
      s.openWhenThere = "door";
    } else {
      s.target = Math.max(60, Math.min(W - 40, x));
      s.openWhenThere = null;
    }
  };

  const hold = (dir: "left" | "right", on: boolean) => {
    const s = sim.current;
    s.target = null;
    s[dir] = on;
  };

  const fullscreen = () => {
    try {
      const el = wrapRef.current;
      if (document.fullscreenElement) document.exitFullscreen();
      else el?.requestFullscreen?.();
    } catch {
      /* not supported */
    }
  };

  const left = view.deadline ? view.deadline - now : null;
  const timeUp = !ending && !opened && (view.status === "timeup" || (view.status === "playing" && left !== null && left <= 0));
  const cur = view.current;
  const shownStage = opened ? opened.next.stage : view.stage;

  const overlayOpen = !!modal || view.status === "intro" || timeUp || (ending && view.status === "finished");
  return (
    <>
    <div ref={wrapRef} style={{ position: "relative", background: "#000", borderRadius: 12, overflow: "hidden", userSelect: "none", minHeight: overlayOpen ? 460 : undefined }}>
      {/* HUD */}
      <div style={{ position: "absolute", top: 8, left: 10, right: 10, display: "flex", justifyContent: "space-between", alignItems: "center", zIndex: 3, color: "#f4ecd8", fontSize: 14, pointerEvents: "none" }}>
        <span style={{ letterSpacing: 2, fontSize: 16 }}>
          {Array.from({ length: view.total }, (_, i) => (ending || i < shownStage ? "🔓" : i === shownStage ? "🚪" : "🔒")).join(" ")}
        </span>
        <span style={{ display: "flex", gap: 6, alignItems: "center", pointerEvents: "auto" }}>
          {view.status === "playing" && left !== null && !ending && (
            <span style={{ background: left < 60_000 ? "#7a1f1f" : "rgba(0,0,0,.5)", padding: "2px 8px", borderRadius: 99, fontVariantNumeric: "tabular-nums" }}>⏱ {fmt(left)}</span>
          )}
          <button type="button" onClick={toggle} aria-label={muted ? "Ήχος ανοιχτός" : "Σίγαση"} style={hudBtn}>{muted ? "🔇" : "🔊"}</button>
          <button type="button" onClick={fullscreen} aria-label="Πλήρης οθόνη" style={hudBtn}>⛶</button>
        </span>
      </div>

      <canvas
        ref={canvasRef}
        width={W * 2}
        height={H * 2}
        onPointerDown={onCanvasPointer}
        style={{ width: "100%", aspectRatio: `${W} / ${H}`, display: "block", touchAction: "manipulation", cursor: "pointer" }}
        aria-label={`Escape room: ${title}`}
      />

      {/* Owl speech bubble */}
      {bubble && !modal && !timeUp && view.status === "playing" && !ending && (
        <div style={{ position: "absolute", top: "12%", left: "19%", maxWidth: "min(32%, 300px)", minWidth: 180, zIndex: 2, ...parchment, padding: "8px 10px", fontSize: 13 }}>
          {bubble.title && <b style={{ display: "block", marginBottom: 4 }}>🦉 {bubble.title}</b>}
          <span dangerouslySetInnerHTML={{ __html: bubble.html }} />
          <div style={{ textAlign: "right", marginTop: 6 }}>
            <button type="button" className="secondary" style={{ fontSize: 12, padding: "2px 10px" }} onClick={() => setBubble(null)}>OK</button>
          </div>
        </div>
      )}

      {/* Context action + on-screen controls */}
      {view.status === "playing" && !modal && !timeUp && !ending && (
        <div style={{ position: "absolute", bottom: 8, left: 8, right: 8, display: "flex", justifyContent: "space-between", alignItems: "flex-end", zIndex: 2 }}>
          <span style={{ display: "flex", gap: 6 }}>
            {(["left", "right"] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-label={d === "left" ? "Αριστερά" : "Δεξιά"}
                style={padBtn}
                onPointerDown={(e) => { e.preventDefault(); hold(d, true); }}
                onPointerUp={() => hold(d, false)}
                onPointerLeave={() => hold(d, false)}
                onPointerCancel={() => hold(d, false)}
              >
                {d === "left" ? "◀" : "▶"}
              </button>
            ))}
          </span>
          {near === "object" && !opened && <button type="button" onClick={openPuzzle} style={actBtn}>🔍 Εξέτασε</button>}
          {near === "door" && <button type="button" onClick={tryDoor} style={actBtn}>{opened ? "🚪 Πέρνα την πόρτα" : "🔒 Πόρτα"}</button>}
        </div>
      )}

      {/* Intro */}
      {view.status === "intro" && (
        <Overlay>
          <h2 style={{ marginTop: 0 }}>🔐 {title}</h2>
          {view.introHtml && <p dangerouslySetInnerHTML={{ __html: view.introHtml }} />}
          <p style={{ fontSize: 13, opacity: 0.8 }}>
            {view.total} δωμάτια{view.timeLimit ? ` · ${view.timeLimit} λεπτά` : ""}. Περπάτα με τα βελάκια ή πατώντας στην οθόνη, βρες το αντικείμενο με το <b>?</b>, λύσε τον γρίφο και πέρνα την πόρτα.
          </p>
          <button onClick={start} disabled={pending}>Ξεκίνα 🔐</button>
        </Overlay>
      )}

      {/* Puzzle */}
      {modal === "puzzle" && cur && (
        <Overlay>
          <p style={{ margin: 0, fontSize: 13, opacity: 0.7 }}>Δωμάτιο {view.stage + 1} από {view.total}</p>
          <h2 style={{ marginTop: 4 }}>{cur.title}</h2>
          <p dangerouslySetInnerHTML={{ __html: cur.promptHtml }} />
          {cur.kind === "code" && (
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              placeholder="Κωδικός"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              style={{ fontSize: 22, letterSpacing: 3, maxWidth: 240 }}
            />
          )}
          {cur.kind === "mc" &&
            cur.options!.map((o) => (
              <label key={o.i} className="row" style={{ padding: "8px 10px", margin: "6px 0", border: "1px solid #c9b78f", borderRadius: 8, cursor: "pointer", background: choice === o.i ? "#efe2bf" : undefined }}>
                <input type="radio" name="mc" checked={choice === o.i} onChange={() => setChoice(o.i)} />
                <span dangerouslySetInnerHTML={{ __html: o.html }} />
              </label>
            ))}
          {cur.kind === "tf" &&
            cur.statements!.map((html, i) => (
              <div key={i} className="row" style={{ justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #d8c9a3" }}>
                <span dangerouslySetInnerHTML={{ __html: html }} />
                <span className="row">
                  {([true, false] as const).map((v) => (
                    <button key={String(v)} type="button" className={tf[i] === v ? "" : "secondary"} onClick={() => setTf((t) => t.map((x, j) => (j === i ? v : x)))}>
                      {v ? "Σ" : "Λ"}
                    </button>
                  ))}
                </span>
              </div>
            ))}
          {message && <p className="error">{message}</p>}
          <p className="row">
            <button onClick={submit} disabled={pending}>{cur.kind === "code" ? "Δοκίμασε τον κωδικό 🔑" : "Άνοιξε 🔑"}</button>
            <button type="button" className="secondary" onClick={() => { setModal(null); setMessage(null); }}>Πίσω στο δωμάτιο</button>
          </p>
        </Overlay>
      )}

      {/* Solved */}
      {modal === "solved" && opened && (
        <Overlay>
          <p style={{ marginTop: 0, fontSize: 22, color: "#1f7a43" }}>🔓 Κλικ! Η πόρτα ξεκλείδωσε!</p>
          {opened.explanationHtml && <p style={{ fontSize: 14 }} dangerouslySetInnerHTML={{ __html: opened.explanationHtml }} />}
          <button
            onClick={() => {
              setModal(null);
              sim.current.target = DOOR_X;
              sim.current.openWhenThere = null;
            }}
          >
            Πήγαινε στην πόρτα →
          </button>
        </Overlay>
      )}

      {/* Time up */}
      {timeUp && (
        <Overlay dark>
          <p style={{ fontSize: 40, margin: 0 }}>⌛</p>
          <p>Τα φώτα έσβησαν! Ο χρόνος τελείωσε στο δωμάτιο {Math.min(view.stage + 1, view.total)} από {view.total}.</p>
          <button onClick={start} disabled={pending}>Προσπάθησε ξανά</button>
        </Overlay>
      )}

      {/* Ending */}
      {ending && view.status === "finished" && (
        <Overlay>
          <p style={{ fontSize: 40, margin: 0 }}>🏆</p>
          {view.endingHtml ? <p dangerouslySetInnerHTML={{ __html: view.endingHtml }} /> : <p>Δραπέτευσες!</p>}
          {view.lastMs !== null && <p><b>Χρόνος: {fmt(view.lastMs)}</b></p>}
          {view.bestMs !== null && <p style={{ fontSize: 13, opacity: 0.8 }}>Καλύτερος χρόνος σου: {fmt(view.bestMs)}</p>}
          <button className="secondary" onClick={start} disabled={pending}>Ξαναπαίξε για καλύτερο χρόνο</button>
        </Overlay>
      )}

    </div>
    <p className="muted" style={{ textAlign: "right", fontSize: 12, marginTop: 6 }}>
      ⌨️ βελάκια + E · 📱 πάτα στην οθόνη · <a href={classicHref}>απλή προβολή (χωρίς παιχνίδι)</a>
    </p>
    </>
  );
}

function nearOf(x: number): "object" | "door" | null {
  if (Math.abs(x - OBJ_X) < 110) return "object";
  if (Math.abs(x - DOOR_X) < 130) return "door";
  return null;
}

export const parchment: React.CSSProperties = {
  background: "#f4ecd8",
  color: "#2b2117",
  border: "2px solid #b89b62",
  borderRadius: 10,
  boxShadow: "0 8px 30px rgba(0,0,0,.5)",
};

export function Overlay({ children, dark }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 4, display: "flex", alignItems: "center", justifyContent: "center", background: dark ? "rgba(0,0,0,.82)" : "rgba(0,0,0,.45)", padding: 10 }}>
      <div style={{ ...parchment, padding: 18, width: "min(560px, 100%)", maxHeight: "100%", overflowY: "auto", textAlign: dark ? "center" : undefined }}>{children}</div>
    </div>
  );
}

export const hudBtn: React.CSSProperties = { background: "rgba(0,0,0,.5)", color: "#f4ecd8", border: "1px solid rgba(244,236,216,.3)", borderRadius: 8, padding: "2px 8px", fontSize: 14 };
const padBtn: React.CSSProperties = { width: 52, height: 44, fontSize: 20, background: "rgba(20,16,30,.65)", color: "#f4ecd8", border: "1px solid rgba(244,236,216,.35)", borderRadius: 10, touchAction: "none" };
export const actBtn: React.CSSProperties = { background: "#c9a640", color: "#1b140c", border: "none", borderRadius: 10, padding: "10px 16px", fontWeight: 600, fontSize: 16 };
