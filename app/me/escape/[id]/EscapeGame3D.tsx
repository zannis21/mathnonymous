"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { answerEscape, startEscape } from "./actions";
import type { EscapeView } from "./view";
import type { Hot, HoverInfo, World } from "./world3d";
import EscapeGame, { Overlay, actBtn, fmt, hudBtn, parchment, useSound } from "./EscapeGame";
import { createAudio, type Audio3D, type Sfx } from "./audio3d";

const SPOT_IDS = ["book", "drawer", "painting", "barrel", "vase", "globe"];
const EMPTY = ["Τίποτα εδώ… μόνο σκόνη.", "Άδειο. Ψάξε αλλού.", "Μόνο ιστοί αράχνης…", "Τίποτα. Κάπου αλλού κρύβεται ο γρίφος."];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

type Opened = { explanationHtml: string | null; next: EscapeView };

export default function EscapeGame3D({ roomId, title, initial, classicHref, flatHref }: { roomId: string; title: string; initial: EscapeView; classicHref: string; flatHref: string }) {
  const [view, setView] = useState(initial);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [modal, setModal] = useState<"puzzle" | "solved" | null>(null);
  const [foundNow, setFoundNow] = useState(false);
  const [scroll, setScroll] = useState(false);
  const [keyTaken, setKeyTaken] = useState(false);
  const [searched, setSearched] = useState<string[]>([]);
  const [bubble, setBubble] = useState<{ title?: string; html: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [choice, setChoice] = useState<number | null>(null);
  const [tf, setTf] = useState<(boolean | null)[]>(() => initial.current?.statements?.map(() => null) ?? []);
  const [now, setNow] = useState(() => Date.now());
  const [ending, setEnding] = useState(initial.status === "finished");
  const [black, setBlack] = useState(true);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [mobile, setMobile] = useState(false);
  const [fs, setFs] = useState(false);
  const [cam, setCam] = useState<"first" | "third">("third");
  const [pending, startTransition] = useTransition();
  const { muted, toggle } = useSound();
  const [musicOn, setMusicOn] = useState(true);
  const audioRef = useRef<Audio3D | null>(null);
  const audioPrefs = useRef({ muted, musicOn });
  audioPrefs.current = { muted, musicOn };
  const ensureAudio = useCallback(() => {
    if (!audioRef.current) {
      try {
        audioRef.current = createAudio();
      } catch {
        audioRef.current = null;
      }
      audioRef.current?.setMuted(audioPrefs.current.muted);
      audioRef.current?.setMusic(audioPrefs.current.musicOn);
    }
    audioRef.current?.resume();
  }, []);
  const play = (s: Sfx) => audioRef.current?.play(s);
  const playRef = useRef(play);
  playRef.current = play;
  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);
  useEffect(() => {
    try {
      if (localStorage.getItem("mn-escape-music") === "0") setMusicOn(false);
    } catch {
      /* ignore */
    }
    const first = () => ensureAudio();
    window.addEventListener("keydown", first, { once: true });
    return () => {
      window.removeEventListener("keydown", first);
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, [ensureAudio]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<World | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const live = useRef({ view, opened, scroll, keyTaken, searched, ending });
  live.current = { view, opened, scroll, keyTaken, searched, ending };

  const say = useCallback((t: string, ms = 2600) => {
    setToast(t);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), ms);
  }, []);

  const hiddenFor = (stage: number) => SPOT_IDS[hash(`${roomId}:${stage}`) % SPOT_IDS.length];

  const resetInputs = (v: EscapeView) => {
    setCode("");
    setChoice(null);
    setTf(v.current?.statements ? v.current.statements.map(() => null) : []);
    setMessage(null);
  };

  const enterRoom = useCallback((v: EscapeView) => {
    setScroll(false);
    setKeyTaken(false);
    setSearched([]);
    setOpened(null);
    setFoundNow(false);
    if (v.status === "playing" && v.current) {
      worldRef.current?.setRoom(v.stage, v.current.title);
      setBubble({
        title: `Δωμάτιο ${v.stage + 1}: ${v.current.title}`,
        html: `${v.current.storyHtml ? v.current.storyHtml + "<br/><br/>" : ""}Κάπου στο δωμάτιο κρύβεται ένας πάπυρος με τον γρίφο 📜. Ψάξε βιβλία, συρτάρια, πίνακες…`,
      });
    }
    setTimeout(() => setBlack(false), 150);
  }, []);

  // ---------- world setup
  useEffect(() => {
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    let startView: "first" | "third" = "third";
    try {
      if (localStorage.getItem("mn-escape-view") === "first") startView = "first";
    } catch {
      /* ignore */
    }
    setCam(startView);
    setMobile(coarse);
    let disposed = false;
    import("./world3d")
      .then(({ createWorld }) => {
        if (disposed || !canvasRef.current) return;
        try {
          const w = createWorld(
            canvasRef.current,
            {
              onHover: (h) => setHover(h),
              onActivate: (h) => handleRef.current(h),
              onStep: () => playRef.current("step"),
              onExitDoor: () => exitRef.current(),
            },
            { mobile: coarse, view: startView }
          );
          worldRef.current = w;
          setLoading(false);
          const v = live.current.view;
          if (v.status === "finished") {
            w.setRoom(Math.max(0, v.total - 1), "");
            w.setEnding();
            setBlack(false);
          } else if (v.status === "playing") enterRoom(v);
          else {
            w.setRoom(0, title);
            setBlack(false);
          }
        } catch {
          setFailed(true);
        }
      })
      .catch(() => setFailed(true));
    const onFs = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => {
      disposed = true;
      clearInterval(tick);
      document.removeEventListener("fullscreenchange", onFs);
      worldRef.current?.dispose();
      worldRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- interactions from the 3D world
  const handle = (h: Hot) => {
    const { view: v, opened: o, scroll: sc, keyTaken: kt, searched: se } = live.current;
    if (v.status !== "playing") return;
    const w = worldRef.current;
    if (h.kind === "search") {
      if (se.includes(h.id)) return say("Το έψαξες ήδη.");
      setSearched([...se, h.id]);
      w?.openSpot(h.id);
      play(h.id as Sfx);
      if (h.id === hiddenFor(v.stage) && !sc && !o) {
        setTimeout(() => {
          playRef.current("found");
          setScroll(true);
          setFoundNow(true);
          setBubble(null);
          setModal("puzzle");
        }, 650);
      } else {
        setTimeout(() => {
          playRef.current("empty");
          say(EMPTY[se.length % EMPTY.length]);
        }, 500);
      }
    } else if (h.kind === "chest") {
      if (o) return say(kt ? "Η κασέλα είναι άδεια." : "Πάρε το χρυσό κλειδί από την κασέλα! 🗝️");
      if (!sc) {
        play("wrong");
        return say("Η κασέλα έχει κλειδαριά με γρίφο. Ψάξε στο δωμάτιο για τον πάπυρο 📜.", 3200);
      }
      play("click");
      setFoundNow(false);
      setModal("puzzle");
    } else if (h.kind === "key") {
      if (!o || kt) return;
      setKeyTaken(true);
      w?.takeKey();
      play("key");
      say("🗝️ Πήρες το κλειδί! Τώρα άνοιξε την πόρτα.", 3000);
    } else if (h.kind === "door") {
      if (kt && o) {
        play("door");
        setBubble(null);
        w?.openDoor();
      } else {
        play("wrong");
        say(o ? "Η πόρτα θέλει το κλειδί από την κασέλα." : "Κλειδωμένη. Άνοιξε πρώτα την κασέλα με τον γρίφο.", 3000);
      }
    }
  };
  const handleRef = useRef(handle);
  handleRef.current = handle;

  const exit = () => {
    const { opened: o } = live.current;
    if (!o) return;
    setBlack(true);
    setTimeout(() => {
      const next = o.next;
      if (next.status === "finished") {
        setOpened(null);
        setView(next);
        setEnding(true);
        worldRef.current?.setEnding();
        playRef.current("win");
        setBlack(false);
      } else {
        resetInputs(next);
        setView(next);
        enterRoom(next);
      }
    }, 650);
  };
  const exitRef = useRef(exit);
  exitRef.current = exit;

  // pause the world while a card is open
  const left = view.deadline ? view.deadline - now : null;
  const timeUp = !ending && !opened && (view.status === "timeup" || (view.status === "playing" && left !== null && left <= 0));
  const tense = view.status === "playing" && left !== null && left < 60_000 && !ending;
  useEffect(() => {
    audioRef.current?.setTension(tense);
  }, [tense]);
  const paused = !!modal || view.status === "intro" || timeUp || ending || loading;
  useEffect(() => {
    worldRef.current?.setPaused(paused);
  }, [paused]);

  const start = () => {
    ensureAudio();
    play("click");
    startTransition(async () => {
      const v = await startEscape(roomId);
      setEnding(false);
      setModal(null);
      resetInputs(v);
      setNow(Date.now());
      setView(v);
      setBlack(true);
      setTimeout(() => enterRoom(v), 300);
    });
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
        play("unlock");
        setOpened({ explanationHtml: r.explanationHtml, next: r.view });
        worldRef.current?.setSolved(true);
        setModal("solved");
        setMessage(null);
      } else if (r.message) {
        play("wrong");
        setMessage(r.message.replace("Η πόρτα μένει κλειστή", "Η κασέλα μένει κλειστή"));
        setView(r.view);
      } else {
        setModal(null);
        resetInputs(r.view);
        setView(r.view);
        enterRoom(r.view);
      }
    });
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

  if (failed) return <EscapeGame roomId={roomId} title={title} initial={initial} classicHref={classicHref} />;

  const cur = view.current;
  const shownStage = opened ? opened.next.stage : view.stage;
  const playing = view.status === "playing" && !ending && !timeUp;

  return (
    <>
      <div
        ref={wrapRef}
        onPointerDown={ensureAudio}
        style={{
          position: "relative",
          background: "#000",
          borderRadius: fs ? 0 : 12,
          overflow: "hidden",
          userSelect: "none",
          width: "100%",
          height: fs ? "100%" : mobile ? "min(74vh, 620px)" : undefined,
          aspectRatio: fs || mobile ? undefined : "16 / 9",
          minHeight: paused ? 440 : 260,
        }}
      >
        <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", touchAction: "none" }} aria-label={`Escape room 3D: ${title}`} />
        {/* vignette */}
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,.55) 100%)" }} />
        {/* fade */}
        <div style={{ position: "absolute", inset: 0, background: "#000", opacity: black ? 1 : 0, transition: "opacity .6s", pointerEvents: "none", zIndex: 3 }} />
        {loading && <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#f4ecd8", zIndex: 5 }}>Φόρτωση δωματίου…</div>}

        {/* HUD */}
        <div style={{ position: "absolute", top: 8, left: 10, right: 10, display: "flex", justifyContent: "space-between", alignItems: "center", zIndex: 4, color: "#f4ecd8", fontSize: 14, pointerEvents: "none", gap: 8 }}>
          <span style={{ letterSpacing: 2, fontSize: 15, textShadow: "0 1px 3px #000" }}>
            {Array.from({ length: view.total }, (_, i) => (ending || i < shownStage ? "🔓" : i === shownStage ? "🚪" : "🔒")).join(" ")}
          </span>
          <span style={{ display: "flex", gap: 6, alignItems: "center", pointerEvents: "auto" }}>
            {playing && scroll && (
              <button type="button" title="Ο γρίφος" onClick={() => { setFoundNow(false); setModal("puzzle"); }} style={{ ...hudBtn, fontSize: 16 }} disabled={!!opened}>📜</button>
            )}
            {playing && keyTaken && <span style={{ ...hudBtn, fontSize: 16 }}>🗝️</span>}
            {view.status === "playing" && left !== null && !ending && (
              <span style={{ background: left < 60_000 ? "#7a1f1f" : "rgba(0,0,0,.5)", padding: "2px 8px", borderRadius: 99, fontVariantNumeric: "tabular-nums" }}>⏱ {fmt(left)}</span>
            )}
            <button
              type="button"
              title={cam === "third" ? "Δες με τα μάτια του ήρωα" : "Δες τον ήρωα"}
              aria-label="Αλλαγή κάμερας"
              style={hudBtn}
              onClick={() => {
                const v = cam === "third" ? "first" : "third";
                setCam(v);
                worldRef.current?.setView(v);
                try {
                  localStorage.setItem("mn-escape-view", v);
                } catch {
                  /* ignore */
                }
              }}
            >
              {cam === "third" ? "👁️" : "🧑‍🎓"}
            </button>
            <button
              type="button"
              title={musicOn ? "Χωρίς μουσική" : "Με μουσική"}
              aria-label="Μουσική"
              style={{ ...hudBtn, opacity: musicOn ? 1 : 0.5 }}
              onClick={() => {
                const v = !musicOn;
                setMusicOn(v);
                audioRef.current?.setMusic(v);
                try {
                  localStorage.setItem("mn-escape-music", v ? "1" : "0");
                } catch {
                  /* ignore */
                }
              }}
            >
              🎵
            </button>
            <button type="button" onClick={toggle} aria-label={muted ? "Ήχος ανοιχτός" : "Σίγαση"} style={hudBtn}>{muted ? "🔇" : "🔊"}</button>
            <button type="button" onClick={fullscreen} aria-label="Πλήρης οθόνη" style={hudBtn}>⛶</button>
          </span>
        </div>

        {/* crosshair */}
        {playing && !modal && (
          <div style={{ position: "absolute", left: "50%", top: "50%", width: 6, height: 6, marginLeft: -3, marginTop: -3, borderRadius: 99, background: hover ? "#ffd36a" : "rgba(255,255,255,.55)", boxShadow: "0 0 4px #000", zIndex: 2, pointerEvents: "none" }} />
        )}

        {/* hover label */}
        {playing && !modal && hover && (
          <div style={{ position: "absolute", left: "50%", bottom: mobile ? 90 : 22, transform: "translateX(-50%)", zIndex: 2, background: "rgba(10,8,14,.72)", color: "#f4ecd8", padding: "6px 12px", borderRadius: 99, fontSize: 14, pointerEvents: "none", whiteSpace: "nowrap" }}>
            {hover.kind === "door" ? "🚪" : hover.kind === "key" ? "🗝️" : hover.kind === "chest" ? "🧰" : "🔍"} {hover.label}
            <span style={{ opacity: 0.7 }}> · {hover.inReach ? (mobile ? "πάτα ✋" : "κλικ ή E") : "πλησίασε"}</span>
          </div>
        )}

        {/* toast */}
        {toast && playing && !modal && (
          <div style={{ position: "absolute", left: "50%", top: "18%", transform: "translateX(-50%)", zIndex: 3, ...parchment, padding: "8px 14px", fontSize: 14, maxWidth: "80%", textAlign: "center" }}>{toast}</div>
        )}

        {/* owl bubble */}
        {bubble && playing && !modal && (
          <div style={{ position: "absolute", top: 46, left: 10, right: mobile ? 10 : undefined, maxWidth: mobile ? undefined : "min(46%, 340px)", minWidth: 190, zIndex: 3, ...parchment, padding: "8px 10px", fontSize: 13 }}>
            {bubble.title && <b style={{ display: "block", marginBottom: 4 }}>🦉 {bubble.title}</b>}
            <span dangerouslySetInnerHTML={{ __html: bubble.html }} />
            <div style={{ textAlign: "right", marginTop: 6 }}>
              <button type="button" className="secondary" style={{ fontSize: 12, padding: "2px 10px" }} onClick={() => setBubble(null)}>OK</button>
            </div>
          </div>
        )}

        {/* mobile controls */}
        {playing && !modal && mobile && (
          <>
            <Joystick onMove={(x, y) => worldRef.current?.setMove(x, y)} />
            <button
              type="button"
              aria-label="Χρήση"
              onClick={() => worldRef.current?.activateCenter()}
              style={{ ...actBtn, position: "absolute", right: 14, bottom: 18, zIndex: 3, width: 64, height: 64, borderRadius: 99, fontSize: 26, padding: 0, opacity: hover ? 1 : 0.6 }}
            >
              ✋
            </button>
          </>
        )}

        {/* intro */}
        {view.status === "intro" && !loading && (
          <Overlay>
            <h2 style={{ marginTop: 0 }}>🔐 {title}</h2>
            {view.introHtml && <p dangerouslySetInnerHTML={{ __html: view.introHtml }} />}
            <p style={{ fontSize: 13, opacity: 0.85 }}>
              Είσαι ένας νεαρός μαθηματικός του 1830 με ένα φανάρι. {view.total} δωμάτια{view.timeLimit ? ` · ${view.timeLimit} λεπτά` : ""}. Σε κάθε δωμάτιο: ψάξε για τον πάπυρο με τον γρίφο 📜, λύσε τον για να ανοίξει η κασέλα, πάρε το κλειδί 🗝️ και άνοιξε την πόρτα.
            </p>
            <p style={{ fontSize: 13, opacity: 0.85 }}>
              {mobile ? "📱 Σύρε το δάχτυλο για να κοιτάξεις γύρω, κουμπί κάτω αριστερά για περπάτημα, πάτα πάνω σε κάτι για να το ψάξεις." : "🖱️ Σύρε με το ποντίκι για να κοιτάξεις γύρω · W A S D ή βελάκια για περπάτημα · κλικ ή E για να ψάξεις κάτι."}
            </p>
            <button onClick={start} disabled={pending}>Ξεκίνα 🔐</button>
          </Overlay>
        )}

        {/* puzzle */}
        {modal === "puzzle" && cur && (
          <Overlay>
            {foundNow && <p style={{ margin: "0 0 6px", color: "#1f7a43", fontWeight: 600 }}>📜 Βρήκες τον πάπυρο! Η λύση ανοίγει την κασέλα.</p>}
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
              <button onClick={submit} disabled={pending}>{cur.kind === "code" ? "Βάλε τον κωδικό στην κασέλα 🔑" : "Άνοιξε την κασέλα 🔑"}</button>
              <button type="button" className="secondary" onClick={() => { setModal(null); setMessage(null); }}>Πίσω στο δωμάτιο</button>
            </p>
          </Overlay>
        )}

        {/* solved */}
        {modal === "solved" && opened && (
          <Overlay>
            <p style={{ marginTop: 0, fontSize: 22, color: "#1f7a43" }}>🔓 Κλικ! Η κασέλα άνοιξε!</p>
            <p>Μέσα λάμπει ένα χρυσό κλειδί 🗝️. Πάρ’ το και άνοιξε την πόρτα.</p>
            {opened.explanationHtml && <p style={{ fontSize: 14 }} dangerouslySetInnerHTML={{ __html: opened.explanationHtml }} />}
            <button onClick={() => setModal(null)}>Πίσω στο δωμάτιο →</button>
          </Overlay>
        )}

        {timeUp && (
          <Overlay dark>
            <p style={{ fontSize: 40, margin: 0 }}>⌛</p>
            <p>Τα φώτα έσβησαν! Ο χρόνος τελείωσε στο δωμάτιο {Math.min(view.stage + 1, view.total)} από {view.total}.</p>
            <button onClick={start} disabled={pending}>Προσπάθησε ξανά</button>
          </Overlay>
        )}

        {ending && view.status === "finished" && !black && (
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
        {mobile ? "📱 σύρε για να κοιτάξεις · ✋ για χρήση" : "🖱️ σύρε για να κοιτάξεις · WASD/βελάκια · κλικ ή E"} · <a href={flatHref}>2D έκδοση</a> · <a href={classicHref}>απλή προβολή</a>
      </p>
    </>
  );
}

function Joystick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const [knob, setKnob] = useState<{ x: number; y: number } | null>(null);
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const R = 38;
  const move = (e: React.PointerEvent) => {
    const o = origin.current;
    if (!o || e.pointerId !== o.id) return;
    let dx = e.clientX - o.x, dy = e.clientY - o.y;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      dx = (dx / d) * R;
      dy = (dy / d) * R;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / R, -dy / R);
  };
  const end = () => {
    origin.current = null;
    setKnob(null);
    onMove(0, 0);
  };
  return (
    <div
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        origin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, id: e.pointerId };
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      style={{ position: "absolute", left: 14, bottom: 14, width: 2 * R + 28, height: 2 * R + 28, borderRadius: 99, background: "rgba(20,16,30,.45)", border: "1px solid rgba(244,236,216,.3)", zIndex: 3, touchAction: "none" }}
      aria-label="Περπάτημα"
    >
      <div style={{ position: "absolute", left: "50%", top: "50%", width: 44, height: 44, marginLeft: -22, marginTop: -22, borderRadius: 99, background: "rgba(244,236,216,.55)", transform: `translate(${knob?.x ?? 0}px, ${knob?.y ?? 0}px)` }} />
    </div>
  );
}
