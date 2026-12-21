"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabaseBrowser";
import { compressImage, uploadFile } from "@/lib/browserUpload";
import type { BoardPage, Pt, Role, Stroke } from "@/lib/boardTypes";
import { addPage, addStroke, boardUploadUrl, clearPage, deletePage, loadPage, undoStroke } from "./actions";

const COLORS = [
  { c: "#d62828", label: "Κόκκινο" },
  { c: "#1d4ed8", label: "Μπλε" },
  { c: "#111111", label: "Μαύρο" },
  { c: "#15803d", label: "Πράσινο" },
];
const BLANK_ASPECT = 1.414; // A4 portrait
const THIN = 0.004;
const THICK = 0.009;

type Draft = Stroke & { pageId: string };

function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, w: number) {
  const pts = s.points;
  if (!pts.length) return;
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const lw = (p: number) => Math.max(1, s.width * w * (0.4 + 0.9 * p));
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0][0] * w, pts[0][1] * w, lw(pts[0][2]) / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    ctx.beginPath();
    ctx.lineWidth = lw((a[2] + b[2]) / 2);
    ctx.moveTo(a[0] * w, a[1] * w);
    ctx.lineTo(b[0] * w, b[1] * w);
    ctx.stroke();
  }
}

export default function Board(props: {
  studentId: string;
  token: string;
  role: Role;
  alias: string;
  initialPages: BoardPage[];
  initialStrokes: Stroke[];
}) {
  const { studentId, token, role } = props;
  const [pages, setPages] = useState<BoardPage[]>(props.initialPages);
  const [pageId, setPageId] = useState<string | null>(props.initialPages[0]?.id ?? null);
  const [color, setColor] = useState(role === "teacher" ? COLORS[0].c : COLORS[1].c);
  const [thick, setThick] = useState(false);
  const [penOnly, setPenOnly] = useState(false);
  const [aspect, setAspect] = useState(BLANK_ASPECT);
  const [size, setSize] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);

  const strokes = useRef<Record<string, Stroke[]>>(props.initialPages[0] ? { [props.initialPages[0].id]: props.initialStrokes } : {});
  const drafts = useRef<Partial<Record<Role, Draft>>>({});
  const current = useRef<Stroke | null>(null);
  const lastSent = useRef(0);
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const channel = useRef<RealtimeChannel | null>(null);
  const pageRef = useRef<string | null>(pageId);
  pageRef.current = pageId;
  const raf = useRef(0);

  const page = pages.find((p) => p.id === pageId) ?? null;

  // ---------- drawing ----------
  const draw = useCallback(() => {
    const cv = canvas.current;
    if (!cv || !size) return;
    const dpr = window.devicePixelRatio || 1;
    const w = size;
    const h = size * aspect;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const ctx = cv.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const pid = pageRef.current;
    if (!pid) return;
    for (const s of strokes.current[pid] ?? []) drawStroke(ctx, s, w);
    for (const d of Object.values(drafts.current)) if (d && d.pageId === pid) drawStroke(ctx, d, w);
    if (current.current) drawStroke(ctx, current.current, w);
  }, [size, aspect]);

  const requestDraw = useCallback(() => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(draw);
  }, [draw]);

  useEffect(() => requestDraw(), [requestDraw, pageId, size, aspect]);

  // ---------- sizing: fit the page in the visible area ----------
  useEffect(() => {
    const fit = () => {
      const el = wrap.current;
      if (!el) return;
      const maxH = window.innerHeight * 0.74;
      setSize(Math.floor(Math.min(el.clientWidth, maxH / aspect)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (wrap.current) ro.observe(wrap.current);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [aspect]);

  // ---------- load strokes when switching page ----------
  useEffect(() => {
    if (!pageId) return;
    if (!page?.imageUrl) setAspect(BLANK_ASPECT);
    if (strokes.current[pageId]) return;
    loadPage(studentId, pageId)
      .then((s) => {
        strokes.current[pageId] = s;
        requestDraw();
      })
      .catch((e) => setMsg((e as Error).message));
  }, [pageId, page?.imageUrl, studentId, requestDraw]);

  // ---------- live channel ----------
  const send = useCallback((event: string, payload: unknown) => {
    channel.current?.send({ type: "broadcast", event, payload });
  }, []);

  useEffect(() => {
    const ch = supabaseBrowser.channel(`board-${token}`, { config: { broadcast: { self: false } } });
    ch.on("broadcast", { event: "draft" }, ({ payload }) => {
      const d = payload as Draft;
      drafts.current[d.author] = d;
      requestDraw();
    })
      .on("broadcast", { event: "stroke" }, ({ payload }) => {
        const { pageId: pid, stroke } = payload as { pageId: string; stroke: Stroke };
        const list = strokes.current[pid];
        if (list && !list.some((s) => s.id === stroke.id)) list.push(stroke);
        if (drafts.current[stroke.author]?.id === stroke.id) delete drafts.current[stroke.author];
        requestDraw();
      })
      .on("broadcast", { event: "undo" }, ({ payload }) => {
        const { pageId: pid, id } = payload as { pageId: string; id: string };
        if (strokes.current[pid]) strokes.current[pid] = strokes.current[pid].filter((s) => s.id !== id);
        requestDraw();
      })
      .on("broadcast", { event: "clear" }, ({ payload }) => {
        strokes.current[(payload as { pageId: string }).pageId] = [];
        requestDraw();
      })
      .on("broadcast", { event: "page" }, ({ payload }) => {
        const p = (payload as { page: BoardPage }).page;
        setPages((ps) => (ps.some((x) => x.id === p.id) ? ps : [p, ...ps]));
        strokes.current[p.id] = strokes.current[p.id] ?? [];
        setPageId(p.id);
      })
      .on("broadcast", { event: "goto" }, ({ payload }) => {
        if (role === "student") setPageId((payload as { pageId: string }).pageId);
      })
      .on("broadcast", { event: "deletePage" }, ({ payload }) => {
        const pid = (payload as { pageId: string }).pageId;
        setPages((ps) => ps.filter((x) => x.id !== pid));
        setPageId((cur) => (cur === pid ? null : cur));
      })
      .subscribe((status) => setLive(status === "SUBSCRIBED"));
    channel.current = ch;
    return () => {
      supabaseBrowser.removeChannel(ch);
      channel.current = null;
    };
  }, [token, role, requestDraw]);

  // ---------- pointer input ----------
  function point(e: PointerEvent | React.PointerEvent): Pt {
    const r = canvas.current!.getBoundingClientRect();
    const p = e.pointerType === "pen" ? e.pressure || 0.5 : 0.5;
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width, p];
  }

  function onDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!pageId) return;
    if (penOnly && e.pointerType !== "pen") return;
    e.preventDefault();
    canvas.current!.setPointerCapture(e.pointerId);
    current.current = { id: crypto.randomUUID(), author: role, color, width: thick ? THICK : THIN, points: [point(e)] };
    requestDraw();
  }

  function onMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const s = current.current;
    if (!s) return;
    const events = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [e.nativeEvent];
    for (const ev of events) s.points.push(point(ev));
    requestDraw();
    const now = performance.now();
    if (now - lastSent.current > 60) {
      lastSent.current = now;
      send("draft", { ...s, pageId });
    }
  }

  async function onUp() {
    const s = current.current;
    current.current = null;
    if (!s || !pageId) return;
    (strokes.current[pageId] ??= []).push(s);
    requestDraw();
    send("stroke", { pageId, stroke: s });
    const res = await addStroke(studentId, pageId, { id: s.id, color: s.color, width: s.width, points: s.points }).catch((e) => ({ error: (e as Error).message }));
    if (res?.error) setMsg(`Η γραμμή δεν αποθηκεύτηκε: ${res.error}`);
  }

  // ---------- actions ----------
  async function undo() {
    if (!pageId) return;
    const list = strokes.current[pageId] ?? [];
    const idx = list.map((s) => s.author).lastIndexOf(role);
    if (idx < 0) return;
    const [s] = list.splice(idx, 1);
    requestDraw();
    send("undo", { pageId, id: s.id });
    await undoStroke(studentId, pageId, s.id).catch(() => undefined);
  }

  async function clearAll() {
    if (!pageId || !confirm("Σβήσιμο όλων των γραμμών αυτής της σελίδας;")) return;
    strokes.current[pageId] = [];
    requestDraw();
    send("clear", { pageId });
    await clearPage(studentId, pageId).catch((e) => setMsg((e as Error).message));
  }

  async function removePage() {
    if (!pageId || !confirm("Διαγραφή αυτής της σελίδας;")) return;
    const pid = pageId;
    setPages((ps) => ps.filter((x) => x.id !== pid));
    setPageId(null);
    send("deletePage", { pageId: pid });
    await deletePage(studentId, pid).catch((e) => setMsg((e as Error).message));
  }

  async function newPage(file: File | null) {
    setBusy(true);
    setMsg(file ? "Ανέβασμα φωτογραφίας…" : null);
    try {
      let path: string | null = null;
      if (file) {
        const blob = await compressImage(file);
        path = await uploadFile((name) => boardUploadUrl(studentId, name), blob, "photo.jpg");
      }
      const p = await addPage(studentId, path, file ? `Φωτογραφία ${new Date().toLocaleTimeString("el-GR", { hour: "2-digit", minute: "2-digit" })}` : "Κενή σελίδα");
      strokes.current[p.id] = [];
      setPages((ps) => [p, ...ps]);
      setPageId(p.id);
      send("page", { page: p });
      setMsg(null);
    } catch (e) {
      setMsg(`Σφάλμα: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  function selectPage(id: string) {
    setPageId(id);
    if (role === "teacher") send("goto", { pageId: id });
  }

  // ---------- UI ----------
  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
        <span className="muted">
          {live ? "🟢 Ζωντανή σύνδεση" : "⚪ Σύνδεση…"} · {role === "teacher" ? `Πίνακας του ${props.alias}` : "Ο καθηγητής βλέπει ό,τι ανεβάζεις"}
        </span>
        <span className="row">
          <label className="btn" style={{ cursor: busy ? "wait" : "pointer" }}>
            📷 Φωτογραφία
            <input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) newPage(f); }} />
          </label>
          <button className="secondary" disabled={busy} onClick={() => newPage(null)}>+ Κενή σελίδα</button>
        </span>
      </div>

      {msg && <p className="error">{msg}</p>}

      <div className="row" style={{ gap: 6, marginBottom: 8 }}>
        {COLORS.map((c) => (
          <button
            key={c.c}
            title={c.label}
            onClick={() => setColor(c.c)}
            style={{ width: 34, height: 34, padding: 0, borderRadius: 99, background: c.c, borderColor: color === c.c ? "#000" : c.c, outline: color === c.c ? "3px solid #ffd166" : "none" }}
          />
        ))}
        <button className="secondary" onClick={() => setThick(!thick)}>{thick ? "Χοντρή" : "Λεπτή"}</button>
        <button className="secondary" onClick={undo}>↶ Αναίρεση</button>
        {role === "teacher" && (
          <>
            <button className="secondary" onClick={clearAll}>Σβήσιμο σελίδας</button>
            <button className="danger" onClick={removePage}>Διαγραφή σελίδας</button>
          </>
        )}
        <label className="row" style={{ margin: 0, color: "var(--ink)" }}>
          <input type="checkbox" checked={penOnly} onChange={(e) => setPenOnly(e.target.checked)} /> Μόνο γραφίδα
        </label>
      </div>

      <div ref={wrap} style={{ width: "100%" }}>
        {page ? (
          <div style={{ position: "relative", width: size, height: size * aspect, margin: "0 auto", background: "#fff", border: "1px solid var(--line)", borderRadius: 8, overflow: "hidden" }}>
            {page.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={page.imageUrl}
                alt=""
                draggable={false}
                onLoad={(e) => setAspect(e.currentTarget.naturalHeight / e.currentTarget.naturalWidth || BLANK_ASPECT)}
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", userSelect: "none" }}
              />
            )}
            <canvas
              ref={canvas}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", touchAction: "none", cursor: "crosshair" }}
            />
          </div>
        ) : (
          <div className="card muted" style={{ textAlign: "center", padding: 40 }}>
            Ανέβασε μια φωτογραφία ή άνοιξε κενή σελίδα για να ξεκινήσετε.
          </div>
        )}
      </div>

      {pages.length > 0 && (
        <>
          <h3>Σελίδες</h3>
          <div className="row" style={{ gap: 8, overflowX: "auto", flexWrap: "nowrap", paddingBottom: 8 }}>
            {pages.map((p) => (
              <button
                key={p.id}
                onClick={() => selectPage(p.id)}
                className={p.id === pageId ? "" : "secondary"}
                style={{ flex: "0 0 auto", padding: 4, width: 92 }}
                title={p.title ?? ""}
              >
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.imageUrl} alt="" style={{ width: 82, height: 82, objectFit: "cover", borderRadius: 6, display: "block" }} />
                ) : (
                  <div style={{ width: 82, height: 82, background: "#fff", borderRadius: 6 }} />
                )}
                <span style={{ fontSize: 11 }}>{new Date(p.createdAt).toLocaleDateString("el-GR", { day: "numeric", month: "numeric" })}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
