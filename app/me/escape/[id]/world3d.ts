// First-person 3D escape room ("mysterious workshop") built with three.js.
// Everything (textures included) is generated in code: no asset files.
import * as THREE from "three";
import { createHero } from "./hero3d";

export type HotKind = "search" | "chest" | "key" | "door";
export type Hot = { id: string; kind: HotKind; label: string };
export type HoverInfo = Hot & { inReach: boolean };
export type WorldCallbacks = {
  onHover: (h: HoverInfo | null) => void;
  onActivate: (h: Hot) => void;
  onStep: () => void;
  onExitDoor: () => void;
};
export type World = {
  setRoom: (stage: number, title: string) => void;
  openSpot: (id: string) => void;
  setSolved: (solved: boolean) => void;
  takeKey: () => void;
  openDoor: () => void;
  setEnding: () => void;
  setPaused: (p: boolean) => void;
  setView: (v: "first" | "third") => void;
  setMove: (x: number, y: number) => void;
  activateCenter: () => void;
  debug: () => { x: number; z: number; yaw: number };
  dispose: () => void;
};

export const SEARCH_SPOTS: Hot[] = [
  { id: "book", kind: "search", label: "Το κόκκινο βιβλίο" },
  { id: "drawer", kind: "search", label: "Το συρτάρι του γραφείου" },
  { id: "painting", kind: "search", label: "Ο πίνακας στον τοίχο" },
  { id: "barrel", kind: "search", label: "Το βαρέλι" },
  { id: "vase", kind: "search", label: "Το πήλινο βάζο" },
  { id: "globe", kind: "search", label: "Η υδρόγειος" },
];

const X0 = -4, X1 = 4, Z0 = -3.5, Z1 = 3.5, ROOM_H = 3.2;
const DOOR_X = 2.6, DOOR_W = 1.1, DOOR_H = 2.25;
const EYE = 1.6, REACH = 1.9, RADIUS = 0.3, SPEED = 2.1;

// ---------------------------------------------------------------- helpers
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

function tex(c: HTMLCanvasElement, color = true) {
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r);
  else g.rect(x, y, w, h);
  g.fill();
}

function stoneTextures() {
  const S = 512;
  const [c, g] = makeCanvas(S, S);
  const [b, gb] = makeCanvas(S, S);
  const r = rng(11);
  g.fillStyle = "#4a4038";
  g.fillRect(0, 0, S, S);
  gb.fillStyle = "#202020";
  gb.fillRect(0, 0, S, S);
  const rows = 10, bh = S / rows;
  for (let y = 0; y < rows; y++) {
    const n = 4 + Math.floor(r() * 3);
    const ws = Array.from({ length: n }, () => 0.6 + r());
    const sum = ws.reduce((a, v) => a + v, 0);
    let x = r() * S;
    for (const wv of ws) {
      const bw = (wv / sum) * S;
      const l = 0.62 + r() * 0.45;
      const hue = r() * 14 - 7;
      const base = [118 * l + hue, 108 * l, 97 * l - hue];
      for (const ox of [0, -S]) {
        const x0 = x + ox + 2, y0 = y * bh + 2, w = bw - 4, h = bh - 4;
        const gr = g.createLinearGradient(x0, y0, x0 + w * 0.6, y0 + h);
        gr.addColorStop(0, `rgb(${base[0] * 1.12 | 0},${base[1] * 1.12 | 0},${base[2] * 1.12 | 0})`);
        gr.addColorStop(1, `rgb(${base[0] * 0.82 | 0},${base[1] * 0.82 | 0},${base[2] * 0.82 | 0})`);
        g.fillStyle = gr;
        rr(g, x0, y0, w, h, 3 + r() * 4);
        const bv = 150 + r() * 60;
        const bg = gb.createRadialGradient(x0 + w / 2, y0 + h / 2, 2, x0 + w / 2, y0 + h / 2, Math.max(w, h) * 0.7);
        bg.addColorStop(0, `rgb(${bv | 0},${bv | 0},${bv | 0})`);
        bg.addColorStop(1, `rgb(${(bv * 0.6) | 0},${(bv * 0.6) | 0},${(bv * 0.6) | 0})`);
        gb.fillStyle = bg;
        rr(gb, x0 + 1, y0 + 1, w - 2, h - 2, 4);
        // chips and cracks
        for (let k = 0; k < 3; k++) {
          g.strokeStyle = `rgba(20,15,10,${0.15 + r() * 0.2})`;
          g.lineWidth = 0.8;
          g.beginPath();
          let cx = x0 + r() * w, cy = y0 + r() * h;
          g.moveTo(cx, cy);
          for (let q = 0; q < 4; q++) {
            cx += (r() - 0.5) * 18;
            cy += (r() - 0.5) * 10;
            g.lineTo(cx, cy);
          }
          g.stroke();
        }
      }
      x += bw;
    }
  }
  for (let i = 0; i < 26000; i++) {
    const x = r() * S, y = r() * S, a = r() * 0.14, s = 0.8 + r() * 1.8;
    g.fillStyle = `rgba(0,0,0,${a})`;
    g.fillRect(x, y, s, s);
    gb.fillStyle = `rgba(0,0,0,${a * 1.3})`;
    gb.fillRect(x, y, s, s);
    g.fillStyle = `rgba(255,240,220,${a * 0.4})`;
    g.fillRect(r() * S, r() * S, 1, 1);
  }
  for (let i = 0; i < 7; i++) {
    const x = r() * S;
    const gr = g.createLinearGradient(0, 0, 0, S);
    gr.addColorStop(0, "rgba(20,30,20,0)");
    gr.addColorStop(1, "rgba(25,32,22,0.28)");
    g.fillStyle = gr;
    g.fillRect(x, r() * S * 0.5, 14 + r() * 40, S);
  }
  return { map: tex(c), bump: tex(b, false) };
}

function woodCanvas(base: [number, number, number], planks: number, seed: number, joints = false, S = 512) {
  const [c, g] = makeCanvas(S, S);
  const r = rng(seed);
  const pw = S / planks;
  for (let i = 0; i < planks; i++) {
    const x0 = i * pw;
    const cuts = joints ? [0, 0.3 + r() * 0.4, 1] : [0, 1];
    for (let k = 0; k < cuts.length - 1; k++) {
      const l = 0.78 + r() * 0.35;
      g.fillStyle = `rgb(${(base[0] * l) | 0},${(base[1] * l) | 0},${(base[2] * l) | 0})`;
      g.fillRect(x0, cuts[k] * S, pw, (cuts[k + 1] - cuts[k]) * S);
      if (k > 0) {
        g.fillStyle = "rgba(0,0,0,.55)";
        g.fillRect(x0, cuts[k] * S - 1, pw, 2);
      }
    }
    for (let k = 0; k < 26; k++) {
      g.strokeStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,220,170"},${0.05 + r() * 0.12})`;
      g.lineWidth = 0.6 + r() * 1.4;
      g.beginPath();
      const gx = x0 + r() * pw, amp = 1 + r() * 4, f = 0.005 + r() * 0.02, ph = r() * 6;
      for (let y = 0; y <= S; y += 8) {
        const xx = gx + Math.sin(y * f + ph) * amp;
        if (y === 0) g.moveTo(xx, y);
        else g.lineTo(xx, y);
      }
      g.stroke();
    }
    if (r() < 0.5) {
      const ky = r() * S, kx = x0 + pw * (0.3 + r() * 0.4);
      g.fillStyle = "rgba(40,20,8,.55)";
      g.beginPath();
      g.ellipse(kx, ky, 3 + r() * 4, 7 + r() * 8, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "rgba(0,0,0,.6)";
    g.fillRect(x0, 0, 2, S);
  }
  return c;
}

function boardCanvas() {
  return makeCanvas(1024, 512);
}

const FORMULAS = [
  ["α² + β² = γ²", "Δ = β² − 4αγ", "π ≈ 3,14159"],
  ["(α+β)² = α²+2αβ+β²", "x = (−β ± √Δ) / 2α", "ημ²ω + συν²ω = 1"],
  ["Ε = ½ · β · υ", "1 + 2 + … + ν = ν(ν+1)/2", "√2 ≈ 1,414"],
  ["α² − β² = (α−β)(α+β)", "Γωνίες τριγώνου: 180°", "e ≈ 2,718"],
];

function drawBoard(g: CanvasRenderingContext2D, stage: number, title: string) {
  const W = 1024, H = 512;
  const gr = g.createLinearGradient(0, 0, W, H);
  gr.addColorStop(0, "#22302a");
  gr.addColorStop(1, "#18221d");
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  const r = rng(100 + stage);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(230,235,225,${0.015 + r() * 0.03})`;
    g.beginPath();
    g.ellipse(r() * W, r() * H, 40 + r() * 140, 10 + r() * 40, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "rgba(240,240,228,.9)";
  g.textBaseline = "top";
  g.font = "600 48px Georgia, 'Times New Roman', serif";
  g.fillText(`Δωμάτιο ${stage + 1}`, 48, 36);
  g.font = "italic 40px Georgia, 'Times New Roman', serif";
  let t = title;
  while (g.measureText(t).width > W - 96 && t.length > 4) t = t.slice(0, -2);
  if (t !== title) t += "…";
  g.fillText(t, 48, 100);
  g.fillStyle = "rgba(240,240,228,.75)";
  g.font = "36px Georgia, 'Times New Roman', serif";
  FORMULAS[stage % FORMULAS.length].forEach((f, i) => g.fillText(f, 48, 200 + i * 70));
  // chalk drawings
  g.strokeStyle = "rgba(240,240,228,.7)";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(700, 440);
  g.lineTo(940, 440);
  g.lineTo(700, 230);
  g.closePath();
  g.stroke();
  g.strokeRect(700, 412, 28, 28);
  g.beginPath();
  g.arc(860, 300, 60, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "rgba(240,240,228,.75)";
  g.fillText("γ", 830, 320);
}

function paintingCanvas() {
  const [c, g] = makeCanvas(512, 400);
  const gr = g.createRadialGradient(256, 180, 20, 256, 200, 320);
  gr.addColorStop(0, "#5a4426");
  gr.addColorStop(1, "#140d07");
  g.fillStyle = gr;
  g.fillRect(0, 0, 512, 400);
  const r = rng(5);
  for (let i = 0; i < 3000; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,220,160"},${r() * 0.06})`;
    g.fillRect(r() * 512, r() * 400, 3, 3);
  }
  g.strokeStyle = "#d8b15a";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(256, 175, 110, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
    const x = 256 + Math.cos(a) * 110, y = 175 + Math.sin(a) * 110;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.stroke();
  g.beginPath();
  g.arc(256, 175, 55, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "#d8b15a";
  g.font = "600 22px Georgia, serif";
  g.textAlign = "center";
  g.fillText("ΑΓΕΩΜΕΤΡΗΤΟΣ ΜΗΔΕΙΣ ΕΙΣΙΤΩ", 256, 340);
  return c;
}

function skyCanvas() {
  const [c, g] = makeCanvas(512, 640);
  const gr = g.createLinearGradient(0, 0, 0, 640);
  gr.addColorStop(0, "#050a1e");
  gr.addColorStop(0.75, "#1b2a55");
  gr.addColorStop(1, "#2b3560");
  g.fillStyle = gr;
  g.fillRect(0, 0, 512, 640);
  const r = rng(3);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`;
    const s = r() < 0.92 ? 1.2 : 2.4;
    g.fillRect(r() * 512, r() * 470, s, s);
  }
  const mg = g.createRadialGradient(330, 170, 10, 330, 170, 130);
  mg.addColorStop(0, "rgba(255,250,225,.55)");
  mg.addColorStop(1, "rgba(255,250,225,0)");
  g.fillStyle = mg;
  g.fillRect(0, 0, 512, 640);
  g.fillStyle = "#f6f0d6";
  g.beginPath();
  g.arc(330, 170, 44, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(160,150,120,.35)";
  for (const [x, y, s] of [[315, 160, 9], [345, 185, 6], [335, 150, 4]]) {
    g.beginPath();
    g.arc(x, y, s, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#070912";
  g.beginPath();
  g.moveTo(0, 640);
  for (let x = 0; x <= 512; x += 16) g.lineTo(x, 540 - Math.sin(x * 0.012) * 40 - Math.sin(x * 0.05) * 10);
  g.lineTo(512, 640);
  g.fill();
  return c;
}

function rugCanvas() {
  const [c, g] = makeCanvas(512, 340);
  g.fillStyle = "#5a1414";
  g.fillRect(0, 0, 512, 340);
  g.strokeStyle = "#c39a48";
  g.lineWidth = 8;
  g.strokeRect(18, 18, 476, 304);
  g.lineWidth = 3;
  g.strokeRect(40, 40, 432, 260);
  // meander border
  g.strokeStyle = "#1f2a4a";
  g.lineWidth = 4;
  for (let x = 50; x < 460; x += 28) {
    g.beginPath();
    g.moveTo(x, 58);
    g.lineTo(x, 48);
    g.lineTo(x + 18, 48);
    g.lineTo(x + 18, 62);
    g.lineTo(x + 8, 62);
    g.stroke();
    g.beginPath();
    g.moveTo(x, 282);
    g.lineTo(x, 292);
    g.lineTo(x + 18, 292);
    g.lineTo(x + 18, 278);
    g.lineTo(x + 8, 278);
    g.stroke();
  }
  g.fillStyle = "#c39a48";
  g.beginPath();
  g.moveTo(256, 90);
  g.lineTo(370, 170);
  g.lineTo(256, 250);
  g.lineTo(142, 170);
  g.closePath();
  g.fill();
  g.fillStyle = "#1f2a4a";
  g.beginPath();
  g.moveTo(256, 120);
  g.lineTo(325, 170);
  g.lineTo(256, 220);
  g.lineTo(187, 170);
  g.closePath();
  g.fill();
  const r = rng(9);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(0,0,0,${r() * 0.12})`;
    g.fillRect(r() * 512, r() * 340, 2, 2);
  }
  return c;
}

function globeCanvas() {
  const [c, g] = makeCanvas(512, 256);
  g.fillStyle = "#4f7a78";
  g.fillRect(0, 0, 512, 256);
  const r = rng(21);
  g.fillStyle = "#c8a86a";
  for (let i = 0; i < 9; i++) {
    const cx = r() * 512, cy = 50 + r() * 156;
    for (let k = 0; k < 14; k++) {
      g.beginPath();
      g.ellipse(cx + (r() - 0.5) * 70, cy + (r() - 0.5) * 50, 10 + r() * 26, 8 + r() * 18, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.strokeStyle = "rgba(40,30,20,.35)";
  g.lineWidth = 1;
  for (let x = 0; x < 512; x += 32) g.strokeRect(x, 0, 0.5, 256);
  for (let y = 0; y < 256; y += 32) g.strokeRect(0, y, 512, 0.5);
  return c;
}

function flameCanvas() {
  const [c, g] = makeCanvas(64, 128);
  const gr = g.createRadialGradient(32, 84, 2, 32, 74, 50);
  gr.addColorStop(0, "rgba(255,255,235,1)");
  gr.addColorStop(0.25, "rgba(255,210,110,.95)");
  gr.addColorStop(0.6, "rgba(255,120,30,.45)");
  gr.addColorStop(1, "rgba(255,80,0,0)");
  g.fillStyle = gr;
  g.beginPath();
  g.ellipse(32, 74, 22, 50, 0, 0, Math.PI * 2);
  g.fill();
  return c;
}

function dotCanvas() {
  const [c, g] = makeCanvas(32, 32);
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, "rgba(255,240,210,1)");
  gr.addColorStop(1, "rgba(255,240,210,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  return c;
}

function plane(w: number, h: number, mat: THREE.Material, uvScale = 0) {
  const geo = new THREE.PlaneGeometry(w, h);
  if (uvScale) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / uvScale, (uv.getY(i) * h) / uvScale);
  }
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0, parent?: THREE.Object3D) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent?.add(m);
  return m;
}

type Box2 = { x0: number; x1: number; z0: number; z1: number };

// ---------------------------------------------------------------- world
export function createWorld(canvas: HTMLCanvasElement, cb: WorldCallbacks, opts: { mobile: boolean; view?: "first" | "third" }): World {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !opts.mobile, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.mobile ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  renderer.shadowMap.enabled = !opts.mobile;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050308);
  scene.fog = new THREE.FogExp2(0x0a0710, 0.045);
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.05, 40);
  camera.rotation.order = "YXZ";
  scene.add(camera);

  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => {
    disposables.push(x);
    return x;
  };

  // ---------- materials
  const stone = stoneTextures();
  keep(stone.map);
  keep(stone.bump);
  const wallMat = keep(new THREE.MeshStandardMaterial({ map: stone.map, bumpMap: stone.bump, bumpScale: 2.2, roughness: 0.92 }));
  const floorTex = keep(tex(woodCanvas([96, 62, 36], 6, 2, true)));
  const floorMat = keep(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.8, bumpMap: floorTex, bumpScale: 0.6 }));
  const darkWoodTex = keep(tex(woodCanvas([70, 42, 24], 3, 4)));
  const woodMat = keep(new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.7 }));
  const lightWoodTex = keep(tex(woodCanvas([120, 82, 48], 3, 8)));
  const lightWoodMat = keep(new THREE.MeshStandardMaterial({ map: lightWoodTex, roughness: 0.65 }));
  const doorTex = keep(tex(woodCanvas([84, 52, 28], 5, 6)));
  const doorMat = keep(new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.75, bumpMap: doorTex, bumpScale: 0.8 }));
  const ceilMat = keep(new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.9, color: 0x6b5a4a }));
  const ironMat = keep(new THREE.MeshStandardMaterial({ color: 0x2a2724, metalness: 0.8, roughness: 0.45 }));
  const brassMat = keep(new THREE.MeshStandardMaterial({ color: 0xb08a3c, metalness: 1, roughness: 0.35 }));
  const goldMat = keep(new THREE.MeshStandardMaterial({ color: 0xffc94a, metalness: 1, roughness: 0.25, emissive: 0x6a4200, emissiveIntensity: 0.8 }));
  const waxMat = keep(new THREE.MeshStandardMaterial({ color: 0xeee3c8, roughness: 0.6 }));
  const paperMat = keep(new THREE.MeshStandardMaterial({ color: 0xe8dcb8, roughness: 0.9, side: THREE.DoubleSide }));
  const clayMat = keep(new THREE.MeshStandardMaterial({ color: 0xa65a32, roughness: 0.75 }));
  const stonePlainMat = keep(new THREE.MeshStandardMaterial({ color: 0x77706a, roughness: 0.9 }));
  const holeMat = keep(new THREE.MeshStandardMaterial({ color: 0x050403, roughness: 1 }));
  const boardTexCanvas = boardCanvas();
  const boardTex = keep(tex(boardTexCanvas[0]));
  const boardMat = keep(new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.92 }));
  const paintTex = keep(tex(paintingCanvas()));
  const paintMat = keep(new THREE.MeshStandardMaterial({ map: paintTex, roughness: 0.7 }));
  const skyTex = keep(tex(skyCanvas()));
  const skyMat = keep(new THREE.MeshBasicMaterial({ map: skyTex, fog: false }));
  const rugTex = keep(tex(rugCanvas()));
  const rugMat = keep(new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 }));
  const globeTex = keep(tex(globeCanvas()));
  const globeMat = keep(new THREE.MeshStandardMaterial({ map: globeTex, roughness: 0.5 }));
  const flameTex = keep(tex(flameCanvas()));
  const glowInsideMat = keep(new THREE.MeshStandardMaterial({ color: 0x3a2808, emissive: 0xffb030, emissiveIntensity: 0 }));
  const corridorMat = keep(new THREE.MeshStandardMaterial({ color: 0x2a1c10, emissive: 0xffb060, emissiveIntensity: 0.05, side: THREE.BackSide }));

  // ---------- room shell
  const room = new THREE.Group();
  scene.add(room);
  const floor = plane(X1 - X0, Z1 - Z0, floorMat, 2.2);
  floor.rotation.x = -Math.PI / 2;
  room.add(floor);
  const ceil = plane(X1 - X0, Z1 - Z0, ceilMat, 2);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = ROOM_H;
  room.add(ceil);
  for (const z of [-2.6, -0.9, 0.8, 2.5]) box(X1 - X0, 0.22, 0.2, woodMat, 0, ROOM_H - 0.11, z, room).castShadow = false;

  const addWall = (w: number, h: number, x: number, y: number, z: number, ry: number) => {
    const m = plane(w, h, wallMat, 2.0);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    room.add(m);
    return m;
  };
  const dl = DOOR_X - DOOR_W / 2, dr = DOOR_X + DOOR_W / 2;
  addWall(dl - X0, ROOM_H, (X0 + dl) / 2, ROOM_H / 2, Z0, 0);
  addWall(X1 - dr, ROOM_H, (dr + X1) / 2, ROOM_H / 2, Z0, 0);
  addWall(DOOR_W, ROOM_H - DOOR_H, DOOR_X, DOOR_H + (ROOM_H - DOOR_H) / 2, Z0, 0);
  addWall(X1 - X0, ROOM_H, 0, ROOM_H / 2, Z1, Math.PI);
  addWall(Z1 - Z0, ROOM_H, X0, ROOM_H / 2, 0, Math.PI / 2);
  addWall(Z1 - Z0, ROOM_H, X1, ROOM_H / 2, 0, -Math.PI / 2);
  // skirting
  box(dl - X0, 0.14, 0.04, woodMat, (X0 + dl) / 2, 0.07, Z0 + 0.02, room);
  box(X1 - dr, 0.14, 0.04, woodMat, (dr + X1) / 2, 0.07, Z0 + 0.02, room);
  box(X1 - X0, 0.14, 0.04, woodMat, 0, 0.07, Z1 - 0.02, room);
  box(0.04, 0.14, Z1 - Z0, woodMat, X0 + 0.02, 0.07, 0, room);
  box(0.04, 0.14, Z1 - Z0, woodMat, X1 - 0.02, 0.07, 0, room);

  // corridor behind the door
  const corridor = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W, DOOR_H, 2.4), corridorMat);
  corridor.position.set(DOOR_X, DOOR_H / 2, Z0 - 1.2);
  room.add(corridor);
  const doorLight = new THREE.PointLight(0xffc27a, 0, 0, 2);
  doorLight.position.set(DOOR_X, 1.9, Z0 - 1.4);
  room.add(doorLight);

  // ---------- door
  const doorHinge = new THREE.Group();
  doorHinge.position.set(dl, 0, Z0 - 0.04);
  room.add(doorHinge);
  const doorPanel = new THREE.Group();
  doorHinge.add(doorPanel);
  box(DOOR_W - 0.02, DOOR_H - 0.02, 0.07, doorMat, DOOR_W / 2, DOOR_H / 2, 0, doorPanel);
  for (const y of [0.35, 1.15, 1.95]) box(DOOR_W - 0.06, 0.07, 0.02, ironMat, DOOR_W / 2, y, 0.045, doorPanel);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 20), brassMat);
  handle.position.set(DOOR_W - 0.16, 1.05, 0.07);
  doorPanel.add(handle);
  box(0.08, 0.14, 0.015, brassMat, DOOR_W - 0.16, 0.9, 0.045, doorPanel);
  // frame
  box(0.12, DOOR_H + 0.1, 0.16, woodMat, dl - 0.06, (DOOR_H + 0.1) / 2, Z0 + 0.04, room);
  box(0.12, DOOR_H + 0.1, 0.16, woodMat, dr + 0.06, (DOOR_H + 0.1) / 2, Z0 + 0.04, room);
  box(DOOR_W + 0.36, 0.14, 0.18, woodMat, DOOR_X, DOOR_H + 0.07, Z0 + 0.05, room);

  // ---------- candles & flames
  const flames: { s: THREE.Sprite; base: number; ph: number }[] = [];
  const candleLights: { l: THREE.PointLight; base: number; ph: number }[] = [];
  const flameMat = keep(new THREE.SpriteMaterial({ map: flameTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  const candle = (parent: THREE.Object3D, x: number, y: number, z: number, h = 0.16, light = 0) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, h, 12), waxMat);
    c.position.set(x, y + h / 2, z);
    c.castShadow = true;
    parent.add(c);
    const s = new THREE.Sprite(flameMat);
    s.position.set(x, y + h + 0.045, z);
    s.scale.set(0.05, 0.1, 1);
    parent.add(s);
    flames.push({ s, base: 1, ph: Math.random() * 10 });
    if (light) {
      const l = new THREE.PointLight(0xffa64d, light, 0, 2);
      l.position.set(x, y + h + 0.1, z);
      parent.add(l);
      candleLights.push({ l, base: light, ph: Math.random() * 10 });
    }
  };

  // ---------- hotspots
  type HotEntry = { hot: Hot; root: THREE.Object3D; box: THREE.Box3; mats: { m: THREE.MeshStandardMaterial; e: THREE.Color; ei: number }[]; enabled: () => boolean };
  const hots: HotEntry[] = [];
  const hotById = new Map<string, HotEntry>();
  const addHot = (hot: Hot, root: THREE.Object3D, enabled: () => boolean = () => true) => {
    const e: HotEntry = { hot, root, box: new THREE.Box3(), mats: [], enabled };
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.userData.hot = hot.id;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      keep(mat);
      mesh.material = mat;
      e.mats.push({ m: mat, e: mat.emissive.clone(), ei: mat.emissiveIntensity });
    });
    hots.push(e);
    hotById.set(hot.id, e);
  };
  const obstacles: Box2[] = [];

  // spot animations
  type Spot = { p: number; target: number; apply: (p: number, t: number) => void };
  const spots = new Map<string, Spot>();

  // ---------- bookshelf (left wall)
  {
    const g = new THREE.Group();
    g.position.set(X0 + 0.24, 0, -1.2);
    g.rotation.y = Math.PI / 2;
    room.add(g);
    box(0.06, 2.4, 0.45, woodMat, -0.97, 1.2, 0, g);
    box(0.06, 2.4, 0.45, woodMat, 0.97, 1.2, 0, g);
    box(2.0, 2.4, 0.03, woodMat, 0, 1.2, -0.21, g);
    const levels = [0.08, 0.62, 1.16, 1.7, 2.24];
    for (const y of levels) box(2.0, 0.05, 0.45, woodMat, 0, y, 0, g);
    box(2.08, 0.07, 0.5, woodMat, 0, 2.42, 0, g);
    const r = rng(77);
    const palette = [0x6b1e1e, 0x1f3d2b, 0x23304f, 0x5a3b1c, 0x7a5a1e, 0x3b2440, 0x2c2c2c, 0x6a4a2a];
    const bookMats = palette.map((c) => keep(new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 })));
    for (let li = 0; li < 4; li++) {
      let x = -0.92;
      while (x < 0.9) {
        const w = 0.035 + r() * 0.05, h = 0.28 + r() * 0.16, d = 0.24 + r() * 0.08;
        const special = li === 2 && x > 0.2 && x < 0.3;
        if (special) {
          const sg = new THREE.Group();
          sg.position.set(x + 0.035, levels[li] + 0.025, 0.06);
          g.add(sg);
          box(0.07, 0.4, 0.3, keep(new THREE.MeshStandardMaterial({ color: 0x9b1c1c, roughness: 0.55 })), 0, 0.2, 0, sg);
          box(0.072, 0.03, 0.302, goldMat, 0, 0.31, 0, sg);
          box(0.072, 0.03, 0.302, goldMat, 0, 0.09, 0, sg);
          addHot(SEARCH_SPOTS[0], sg);
          spots.set("book", { p: 0, target: 0, apply: (p) => { sg.position.z = 0.06 + p * 0.22; sg.rotation.x = p * 0.25; } });
          x += 0.08;
          continue;
        }
        if (r() < 0.06) { x += 0.06; continue; }
        const lean = r() < 0.08 ? 0.15 : 0;
        const b = box(w, h, d, bookMats[Math.floor(r() * bookMats.length)], x + w / 2, levels[li] + 0.025 + h / 2, 0.04, g);
        b.rotation.z = -lean;
        x += w + 0.004;
      }
    }
    // owl on top
    const owl = new THREE.Group();
    owl.position.set(-0.4, 2.46, 0.05);
    g.add(owl);
    const feather = keep(new THREE.MeshStandardMaterial({ color: 0x6d5333, roughness: 0.9 }));
    const belly = keep(new THREE.MeshStandardMaterial({ color: 0xc9b089, roughness: 0.9 }));
    const bodyM = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), feather);
    bodyM.scale.set(1, 1.25, 0.9);
    bodyM.position.y = 0.15;
    owl.add(bodyM);
    const bel = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), belly);
    bel.scale.set(1, 1.2, 0.6);
    bel.position.set(0, 0.13, 0.07);
    owl.add(bel);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 18, 14), feather);
    head.position.y = 0.36;
    owl.add(head);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 8), feather);
      ear.position.set(s * 0.06, 0.46, 0);
      owl.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), keep(new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0xffa800, emissiveIntensity: 0.6 })));
      eye.position.set(s * 0.04, 0.37, 0.085);
      owl.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), holeMat);
      pupil.position.set(s * 0.04, 0.37, 0.11);
      owl.add(pupil);
    }
    owlRef = owl;
    candle(g, 0.5, 2.455, 0.05, 0.18, 1.6);
    candle(g, 0.62, 2.455, 0.1, 0.12);
    obstacles.push({ x0: X0, x1: X0 + 0.5, z0: -2.25, z1: -0.15 });
  }

  // ---------- desk (right wall)
  {
    const g = new THREE.Group();
    g.position.set(X1 - 0.42, 0, -0.6);
    g.rotation.y = -Math.PI / 2;
    room.add(g);
    box(1.6, 0.06, 0.78, lightWoodMat, 0, 0.78, 0, g);
    for (const [x, z] of [[-0.74, -0.33], [0.74, -0.33], [-0.74, 0.33], [0.74, 0.33]]) box(0.07, 0.75, 0.07, woodMat, x, 0.375, z, g);
    box(1.5, 0.16, 0.04, woodMat, 0, 0.67, -0.35, g);
    const drawer = new THREE.Group();
    drawer.position.set(0.3, 0.665, 0);
    g.add(drawer);
    box(0.56, 0.15, 0.04, lightWoodMat, 0, 0, 0.37, drawer);
    box(0.52, 0.12, 0.62, woodMat, 0, -0.005, 0.05, drawer);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), brassMat);
    knob.position.set(0, 0, 0.4);
    drawer.add(knob);
    addHot(SEARCH_SPOTS[1], drawer);
    spots.set("drawer", { p: 0, target: 0, apply: (p) => { drawer.position.z = p * 0.38; } });
    box(0.4, 0.15, 0.04, woodMat, -0.35, 0.665, 0.37, g);
    // items
    candle(g, -0.55, 0.81, -0.15, 0.2, 2.2);
    const ink = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.07, 14), keep(new THREE.MeshStandardMaterial({ color: 0x101820, roughness: 0.2, metalness: 0.2 })));
    ink.position.set(0.15, 0.845, -0.1);
    g.add(ink);
    const quill = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.32, 6), paperMat);
    quill.position.set(0.17, 0.99, -0.1);
    quill.rotation.z = 0.35;
    g.add(quill);
    for (let i = 0; i < 3; i++) {
      const p = plane(0.24, 0.32, paperMat);
      p.rotation.x = -Math.PI / 2;
      p.rotation.z = 0.2 * i - 0.2;
      p.position.set(0.45 + i * 0.03, 0.812 + i * 0.002, 0.05);
      g.add(p);
    }
    for (let i = 0; i < 3; i++) box(0.3 - i * 0.03, 0.05, 0.22, keep(new THREE.MeshStandardMaterial({ color: [0x4a1d1d, 0x1d3a2a, 0x3a2a12][i], roughness: 0.7 })), -0.2, 0.835 + i * 0.05, 0.1 - i * 0.01, g);
    obstacles.push({ x0: X1 - 0.85, x1: X1, z0: -1.45, z1: 0.25 });
  }

  // ---------- painting (back wall, hides a niche)
  {
    const niche = plane(0.9, 0.7, holeMat);
    niche.position.set(-2.7, 1.75, Z0 + 0.006);
    room.add(niche);
    const hinge = new THREE.Group();
    hinge.position.set(-3.22, 1.75, Z0 + 0.04);
    room.add(hinge);
    const fr = new THREE.Group();
    hinge.add(fr);
    const frame = keep(new THREE.MeshStandardMaterial({ color: 0x8a6428, metalness: 0.6, roughness: 0.45 }));
    box(1.04, 0.07, 0.05, frame, 0.52, 0.42, 0, fr);
    box(1.04, 0.07, 0.05, frame, 0.52, -0.42, 0, fr);
    box(0.07, 0.9, 0.05, frame, 0.035, 0, 0, fr);
    box(0.07, 0.9, 0.05, frame, 1.005, 0, 0, fr);
    const canvasM = plane(0.94, 0.78, paintMat);
    canvasM.position.set(0.52, 0, 0.005);
    fr.add(canvasM);
    addHot(SEARCH_SPOTS[2], fr);
    spots.set("painting", { p: 0, target: 0, apply: (p) => { hinge.rotation.y = -p * 1.0; } });
  }

  // ---------- blackboard (back wall)
  {
    const b = plane(2.2, 1.1, boardMat);
    b.position.set(-0.35, 1.62, Z0 + 0.03);
    room.add(b);
    box(2.32, 0.06, 0.06, woodMat, -0.35, 2.2, Z0 + 0.03, room);
    box(2.32, 0.06, 0.06, woodMat, -0.35, 1.04, Z0 + 0.03, room);
    box(0.06, 1.2, 0.06, woodMat, -1.48, 1.62, Z0 + 0.03, room);
    box(0.06, 1.2, 0.06, woodMat, 0.78, 1.62, Z0 + 0.03, room);
    box(2.2, 0.03, 0.1, woodMat, -0.35, 1.0, Z0 + 0.07, room);
    box(0.08, 0.02, 0.02, waxMat, -0.1, 1.025, Z0 + 0.07, room);
  }

  // ---------- chest with key
  const chest = new THREE.Group();
  chest.position.set(0.1, 0, -2.0);
  room.add(chest);
  const lidHinge = new THREE.Group();
  const padlock = new THREE.Group();
  const keyG = new THREE.Group();
  const chestLight = new THREE.PointLight(0xffb84a, 0, 0, 2);
  {
    box(0.9, 0.45, 0.55, doorMat, 0, 0.225, 0, chest);
    for (const x of [-0.33, 0.33]) box(0.05, 0.46, 0.56, ironMat, x, 0.23, 0, chest);
    const inside = plane(0.84, 0.5, glowInsideMat);
    inside.rotation.x = -Math.PI / 2;
    inside.position.y = 0.452;
    chest.add(inside);
    lidHinge.position.set(0, 0.45, -0.275);
    chest.add(lidHinge);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.9, 24, 1, false, 0, Math.PI), doorMat);
    lid.rotation.z = Math.PI / 2;
    lid.scale.set(0.6, 1, 1);
    lid.position.set(0, 0, 0.275);
    lid.castShadow = true;
    lidHinge.add(lid);
    for (const x of [-0.33, 0.33]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 24, 1, true, 0, Math.PI), ironMat);
      band.rotation.z = Math.PI / 2;
      band.scale.set(0.6, 1, 1);
      band.position.set(x, 0, 0.275);
      lidHinge.add(band);
    }
    padlock.position.set(0, 0.38, 0.29);
    chest.add(padlock);
    box(0.11, 0.12, 0.045, brassMat, 0, 0, 0, padlock);
    const sh = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 8, 16, Math.PI), ironMat);
    sh.position.y = 0.06;
    padlock.add(sh);
    box(0.012, 0.03, 0.01, holeMat, 0, -0.01, 0.024, padlock);
    chestLight.position.set(0.1, 0.7, -1.95);
    room.add(chestLight);
    // key
    keyG.position.set(0.1, 0.72, -2.0);
    room.add(keyG);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 10, 24), goldMat);
    bow.position.x = -0.13;
    keyG.add(bow);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 10), goldMat);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = 0.03;
    keyG.add(shaft);
    box(0.02, 0.05, 0.012, goldMat, 0.12, -0.03, 0, keyG);
    box(0.02, 0.035, 0.012, goldMat, 0.08, -0.025, 0, keyG);
    keyG.visible = false;
    obstacles.push({ x0: -0.42, x1: 0.62, z0: -2.32, z1: -1.68 });
  }
  addHot({ id: "chest", kind: "chest", label: "Η κλειδωμένη κασέλα" }, chest);
  addHot({ id: "key", kind: "key", label: "Το χρυσό κλειδί" }, keyG, () => keyG.visible);
  addHot({ id: "door", kind: "door", label: "Η πόρτα" }, doorPanel);

  const rug = plane(3.2, 2.1, rugMat);
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0.1, 0.006, -1.4);
  room.add(rug);

  // ---------- window (left wall)
  {
    const sky = plane(1.0, 1.3, skyMat);
    sky.position.set(X0 + 0.01, 1.75, 1.9);
    sky.rotation.y = Math.PI / 2;
    room.add(sky);
    const wx = X0 + 0.04;
    box(0.08, 0.08, 1.12, woodMat, wx, 2.44, 1.9, room);
    box(0.14, 0.08, 1.24, woodMat, wx + 0.03, 1.06, 1.9, room);
    box(0.08, 1.4, 0.08, woodMat, wx, 1.75, 1.36, room);
    box(0.08, 1.4, 0.08, woodMat, wx, 1.75, 2.44, room);
    box(0.04, 1.3, 0.035, ironMat, wx, 1.75, 1.9, room);
    box(0.04, 0.035, 1.0, ironMat, wx, 1.85, 1.9, room);
    candle(room, X0 + 0.07, 1.1, 1.55, 0.1);
  }

  // ---------- globe (left, near window)
  {
    const g = new THREE.Group();
    g.position.set(-3.25, 0, 0.55);
    room.add(g);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.06, 20), woodMat);
    base.position.y = 0.03;
    base.castShadow = true;
    g.add(base);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.75, 10), woodMat);
    post.position.y = 0.42;
    g.add(post);
    const spin = new THREE.Group();
    spin.position.y = 1.0;
    spin.rotation.z = 0.41;
    g.add(spin);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.22, 32, 20), globeMat);
    sphere.castShadow = true;
    spin.add(sphere);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.01, 8, 40), brassMat);
    spin.add(ring);
    addHot(SEARCH_SPOTS[5], g);
    spots.set("globe", { p: 0, target: 0, apply: (p) => { sphere.rotation.y = p * Math.PI * 6; } });
    obstacles.push({ x0: -3.55, x1: -2.95, z0: 0.25, z1: 0.85 });
  }

  // ---------- barrel (front right corner)
  {
    const g = new THREE.Group();
    g.position.set(3.35, 0, 2.85);
    room.add(g);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.33, 0.9, 24), keep(new THREE.MeshStandardMaterial({ map: darkWoodTex, roughness: 0.75 })));
    barrel.position.y = 0.45;
    barrel.castShadow = true;
    barrel.receiveShadow = true;
    g.add(barrel);
    for (const y of [0.15, 0.45, 0.75]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(y === 0.45 ? 0.365 : 0.35, 0.015, 6, 32), ironMat);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = y;
      g.add(hoop);
    }
    const lidG = new THREE.Group();
    lidG.position.set(-0.3, 0.9, 0);
    g.add(lidG);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.04, 24), lightWoodMat);
    lid.position.set(0.3, 0.02, 0);
    lid.castShadow = true;
    lidG.add(lid);
    addHot(SEARCH_SPOTS[3], lidG);
    spots.set("barrel", { p: 0, target: 0, apply: (p) => { lidG.rotation.z = p * 1.25; } });
    const inside = new THREE.Mesh(new THREE.CircleGeometry(0.33, 24), holeMat);
    inside.rotation.x = -Math.PI / 2;
    inside.position.y = 0.89;
    g.add(inside);
    obstacles.push({ x0: 2.95, x1: 3.8, z0: 2.45, z1: 3.3 });
  }

  // ---------- vase on pedestal (right wall)
  {
    const g = new THREE.Group();
    g.position.set(3.55, 0, 1.3);
    room.add(g);
    box(0.4, 0.95, 0.4, stonePlainMat, 0, 0.475, 0, g);
    box(0.46, 0.05, 0.46, stonePlainMat, 0, 0.97, 0, g);
    const pivot = new THREE.Group();
    pivot.position.y = 0.995;
    g.add(pivot);
    const pts = [[0.0, 0], [0.09, 0], [0.13, 0.05], [0.16, 0.16], [0.13, 0.3], [0.07, 0.38], [0.065, 0.44], [0.09, 0.47]].map(([x, y]) => new THREE.Vector2(x, y));
    const vase = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), clayMat);
    vase.castShadow = true;
    pivot.add(vase);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.008, 6, 28), keep(new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.8 })));
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.17;
    pivot.add(band);
    addHot(SEARCH_SPOTS[4], pivot);
    spots.set("vase", { p: 0, target: 0, apply: (p) => { pivot.rotation.x = -p * 0.45; } });
    obstacles.push({ x0: 3.3, x1: X1, z0: 1.05, z1: 1.55 });
  }

  // ---------- chandelier
  const chandLight = new THREE.PointLight(0xffb066, 11, 0, 2);
  {
    const g = new THREE.Group();
    g.position.set(0, 2.72, 0.2);
    room.add(g);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, ROOM_H - 2.72, 6), ironMat);
    chain.position.y = (ROOM_H - 2.72) / 2;
    g.add(chain);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.022, 8, 40), ironMat);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      candle(g, Math.cos(a) * 0.38, 0.02, Math.sin(a) * 0.38, 0.1);
    }
    chandLight.position.set(0, 2.55, 0.2);
    chandLight.castShadow = !opts.mobile;
    chandLight.shadow.mapSize.set(1024, 1024);
    chandLight.shadow.bias = -0.003;
    chandLight.shadow.radius = 4;
    room.add(chandLight);
    candleLights.push({ l: chandLight, base: 11, ph: 1.3 });
  }

  // ---------- other light
  const hemi = new THREE.HemisphereLight(0x3c4060, 0x24180e, 0.7);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0x9fb4ff, 1.1);
  moon.position.set(X0 - 3, 4.2, 1.9);
  moon.target.position.set(-1, 0, 1.6);
  scene.add(moon, moon.target);
  const lantern = new THREE.PointLight(0xffdcb4, 0.75, 7, 2);
  lantern.position.set(0.2, -0.25, -0.1);
  camera.add(lantern);

  // ---------- dust
  const dustN = opts.mobile ? 120 : 260;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustN * 3);
  const dr2 = rng(5);
  for (let i = 0; i < dustN; i++) {
    dustPos[i * 3] = X0 + dr2() * (X1 - X0);
    dustPos[i * 3 + 1] = dr2() * ROOM_H;
    dustPos[i * 3 + 2] = Z0 + dr2() * (Z1 - Z0);
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  keep(dustGeo);
  const dustTex = keep(tex(dotCanvas()));
  const dust = new THREE.Points(dustGeo, keep(new THREE.PointsMaterial({ size: 0.025, map: dustTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.45, color: 0xffe2b0 })));
  scene.add(dust);

  // ---------- raycast targets
  const solids: THREE.Object3D[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) solids.push(o);
  });
  for (const h of hots) h.box.setFromObject(h.root);

  // ---------- hero (added after the pick list, so he never blocks clicks)
  const hero = createHero();
  scene.add(hero.group);
  let viewMode: "first" | "third" = opts.view ?? "third";
  const camPos = new THREE.Vector3(0, EYE, 2.6);
  const lookAt = new THREE.Vector3();
  let heroYaw = Math.PI;
  let camInit = false;

  // ---------- state
  const st = {
    x: 0, z: 1.7, yaw: 0, pitch: -0.05,
    keys: new Set<string>(),
    joy: { x: 0, y: 0 },
    walk: null as null | { x: number; z: number; hot?: HotEntry },
    paused: false,
    solved: 0, solvedTarget: 0,
    door: 0, doorTarget: 0,
    exited: false,
    stepAcc: 0, bob: 0,
    hover: null as HotEntry | null,
    hoverReach: false,
    pointer: null as null | { x: number; y: number },
    t: 0,
    padDrop: 0,
    ending: false,
  };

  function distToBox(b: THREE.Box3) {
    const cx = Math.max(b.min.x, Math.min(st.x, b.max.x));
    const cz = Math.max(b.min.z, Math.min(st.z, b.max.z));
    return Math.hypot(st.x - cx, st.z - cz);
  }

  const ray = new THREE.Raycaster();
  ray.far = 12;
  const ndc = new THREE.Vector2();
  function pick(nx: number, ny: number): { hot?: HotEntry; floor?: THREE.Vector3 } {
    ndc.set(nx, ny);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(solids, false)[0];
    if (!hit) return {};
    const id = hit.object.userData.hot as string | undefined;
    if (id) {
      const h = hotById.get(id)!;
      if (h.enabled()) return { hot: h };
      return {};
    }
    if (hit.object === floor || hit.object === rug) return { floor: hit.point.clone() };
    return {};
  }

  function activate(h: HotEntry) {
    st.walk = null;
    cb.onActivate(h.hot);
  }

  function useHot(h: HotEntry) {
    if (distToBox(h.box) < REACH) return activate(h);
    const c = h.box.getCenter(new THREE.Vector3());
    const cx = Math.max(h.box.min.x, Math.min(st.x, h.box.max.x));
    const cz = Math.max(h.box.min.z, Math.min(st.z, h.box.max.z));
    const dx = st.x - cx, dz = st.z - cz, d = Math.hypot(dx, dz) || 1;
    st.walk = { x: cx + (dx / d) * 1.0, z: cz + (dz / d) * 1.0, hot: h };
    void c;
  }

  // ---------- input
  let down: null | { x: number; y: number; id: number; moved: boolean; yaw: number; pitch: number } = null;
  const onPointerDown = (e: PointerEvent) => {
    if (down) return;
    down = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false, yaw: st.yaw, pitch: st.pitch };
    canvas.setPointerCapture?.(e.pointerId);
  };
  const toNdc = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 };
  };
  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === "mouse") st.pointer = toNdc(e);
    if (!down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (!down.moved && Math.hypot(dx, dy) > 7) down.moved = true;
    if (down.moved && !st.paused) {
      const k = e.pointerType === "mouse" ? 0.005 : 0.007;
      st.yaw = down.yaw - dx * k;
      st.pitch = Math.max(-1.1, Math.min(1.0, down.pitch - dy * k));
      st.walk = st.walk?.hot ? null : st.walk;
    }
  };
  const onPointerUp = (e: PointerEvent) => {
    if (!down || e.pointerId !== down.id) return;
    const wasClick = !down.moved;
    down = null;
    if (!wasClick || st.paused) return;
    const p = toNdc(e);
    const r = pick(p.x, p.y);
    if (r.hot) useHot(r.hot);
    else if (r.floor) st.walk = { x: r.floor.x, z: r.floor.z };
  };
  const onLeave = () => {
    st.pointer = null;
  };
  const isTyping = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (st.paused || isTyping(e)) return;
    const k = e.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "q"].includes(k)) {
      st.keys.add(k);
      st.walk = null;
      e.preventDefault();
    } else if (k === "e" || k === "enter" || k === " ") {
      if (st.hover) useHot(st.hover);
      e.preventDefault();
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    st.keys.delete(e.key.toLowerCase());
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", onLeave);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  // ---------- resize
  const resize = () => {
    const w = canvas.clientWidth || 640, h = canvas.clientHeight || 360;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 88 : w / h < 1.2 ? 78 : 68;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  // ---------- movement & collisions
  function collide(nx: number, nz: number) {
    const inDoorway = st.door > 0.6 && Math.abs(nx - DOOR_X) < DOOR_W / 2 - 0.15;
    const zMin = inDoorway ? Z0 - 2.2 : Z0 + RADIUS;
    if (nz < Z0 + RADIUS && !inDoorway) nz = Z0 + RADIUS;
    if (nz < Z0) nx = Math.max(DOOR_X - DOOR_W / 2 + 0.15, Math.min(DOOR_X + DOOR_W / 2 - 0.15, nx));
    nx = Math.max(X0 + RADIUS, Math.min(X1 - RADIUS, nx));
    nz = Math.max(zMin, Math.min(Z1 - RADIUS, nz));
    for (const b of obstacles) {
      const cx = Math.max(b.x0, Math.min(nx, b.x1));
      const cz = Math.max(b.z0, Math.min(nz, b.z1));
      const dx = nx - cx, dz = nz - cz;
      const d = Math.hypot(dx, dz);
      if (d < RADIUS) {
        if (d > 1e-4) {
          nx = cx + (dx / d) * RADIUS;
          nz = cz + (dz / d) * RADIUS;
        } else {
          // inside the box: push out on the shortest axis
          const opts2 = [
            [b.x0 - RADIUS - nx, 0], [b.x1 + RADIUS - nx, 0], [0, b.z0 - RADIUS - nz], [0, b.z1 + RADIUS - nz],
          ].sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]));
          nx += opts2[0][0];
          nz += opts2[0][1];
        }
      }
    }
    return [nx, nz] as const;
  }

  function angleTo(a: number, b: number, k: number) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * k;
  }

  let raf = 0;
  let last = performance.now();
  let hoverTick = 0;
  let lastHoverKey = "";
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    st.t += dt;

    // input → velocity in local frame
    let f = 0, s = 0, turn = 0;
    if (!st.paused) {
      const K = st.keys;
      if (K.has("w") || K.has("arrowup")) f += 1;
      if (K.has("s") || K.has("arrowdown")) f -= 1;
      if (K.has("a")) s -= 1;
      if (K.has("d")) s += 1;
      if (K.has("arrowleft") || K.has("q")) turn += 1;
      if (K.has("arrowright")) turn -= 1;
      f += st.joy.y;
      s += st.joy.x * 0.8;
    }
    st.yaw += turn * 2.0 * dt;
    let vx = 0, vz = 0;
    const sin = Math.sin(st.yaw), cos = Math.cos(st.yaw);
    if (f || s) {
      st.walk = null;
      const len = Math.min(1, Math.hypot(f, s));
      const a = Math.hypot(f, s) || 1;
      f /= a; s /= a;
      vx = (-sin * f + cos * s) * SPEED * len;
      vz = (-cos * f - sin * s) * SPEED * len;
    } else if (st.walk && !st.paused) {
      const w = st.walk;
      if (w.hot && distToBox(w.hot.box) < REACH - 0.2) {
        const h = w.hot;
        st.walk = null;
        activate(h);
      } else {
        const dx = w.x - st.x, dz = w.z - st.z, d = Math.hypot(dx, dz);
        if (d < 0.08) {
          const h = w.hot;
          st.walk = null;
          if (h && distToBox(h.box) < REACH) activate(h);
        } else {
          vx = (dx / d) * SPEED * Math.min(1, d * 2 + 0.3);
          vz = (dz / d) * SPEED * Math.min(1, d * 2 + 0.3);
          const look = w.hot ? w.hot.box.getCenter(new THREE.Vector3()) : new THREE.Vector3(w.x, EYE, w.z);
          st.yaw = angleTo(st.yaw, Math.atan2(-(look.x - st.x), -(look.z - st.z)), Math.min(1, dt * 5));
          if (w.hot) st.pitch += (Math.atan2(look.y - EYE, Math.max(0.5, Math.hypot(look.x - st.x, look.z - st.z))) - st.pitch) * Math.min(1, dt * 3);
        }
      }
    }
    const walkingNow = !!(vx || vz);
    if (walkingNow) heroYaw = angleTo(heroYaw, Math.atan2(vx, vz), Math.min(1, dt * 10));
    if (vx || vz) {
      const [nx, nz] = collide(st.x + vx * dt, st.z + vz * dt);
      const moved = Math.hypot(nx - st.x, nz - st.z);
      st.x = nx;
      st.z = nz;
      if (moved < 0.002 && st.walk) st.walk = null; // stuck against something
      st.bob += moved * 6;
      st.stepAcc += moved;
      if (st.stepAcc > 0.75) {
        st.stepAcc = 0;
        cb.onStep();
      }
    }
    if (!st.exited && st.z < Z0 - 0.45) {
      st.exited = true;
      cb.onExitDoor();
    }
    hero.group.visible = viewMode === "third";
    hero.group.position.set(st.x, 0, st.z);
    hero.group.rotation.y = heroYaw;
    hero.update(dt, walkingNow, st.bob * 1.6, st.t);
    lantern.intensity = viewMode === "third" ? 0.25 : 0.75;
    hero.lanternLight.visible = viewMode === "third";
    if (viewMode === "first") {
      camera.position.set(st.x, EYE + Math.sin(st.bob) * 0.025, st.z);
      camera.rotation.set(st.pitch, st.yaw, 0);
    } else {
      // over-the-shoulder camera behind the hero, kept inside the room
      const sy = Math.sin(st.yaw), cy = Math.cos(st.yaw);
      const D = 2.5, side = 0.5;
      let tx = st.x + sy * D + cy * side;
      let tz = st.z + cy * D - sy * side;
      const ty = 2.05 - st.pitch * 0.9;
      const inCorr = st.z < Z0 + 0.2;
      tx = Math.max(X0 + 0.2, Math.min(X1 - 0.2, tx));
      tz = Math.max(inCorr ? Z0 - 2.2 : Z0 + 0.2, Math.min(Z1 - 0.2, tz));
      const k = camInit ? Math.min(1, dt * 8) : 1;
      camInit = true;
      camPos.x += (tx - camPos.x) * k;
      camPos.y += (ty - camPos.y) * k;
      camPos.z += (tz - camPos.z) * k;
      camera.position.copy(camPos);
      lookAt.set(st.x - sy * 2.2 + cy * side * 0.5, 1.25 + st.pitch * 1.8, st.z - cy * 2.2 - sy * side * 0.5);
      camera.lookAt(lookAt);
    }

    // animations
    for (const sp of spots.values()) {
      if (sp.p !== sp.target) {
        sp.p += Math.sign(sp.target - sp.p) * Math.min(Math.abs(sp.target - sp.p), dt * 1.6);
        sp.apply(easeOut(sp.p), st.t);
      }
    }
    st.solved += (st.solvedTarget - st.solved) * Math.min(1, dt * 2.5);
    lidHinge.rotation.x = -easeOut(st.solved) * 1.85;
    if (st.solvedTarget) {
      st.padDrop = Math.min(1, st.padDrop + dt * 2);
      padlock.position.y = 0.38 - st.padDrop * 0.36;
      padlock.position.z = 0.29 + st.padDrop * 0.12;
      padlock.rotation.z = st.padDrop * 1.4;
    }
    glowInsideMat.emissiveIntensity = st.solved * 1.6;
    chestLight.intensity = keyG.visible ? st.solved * 2.5 : st.solved * 0.8;
    if (keyG.visible) {
      keyG.position.y = 0.72 + Math.sin(st.t * 2) * 0.04 + st.solved * 0.1;
      keyG.rotation.y = st.t * 1.5;
    }
    st.door += (st.doorTarget - st.door) * Math.min(1, dt * 1.6);
    doorHinge.rotation.y = st.door * 1.45;
    doorLight.intensity = st.door * (st.ending ? 14 : 7);
    corridorMat.emissiveIntensity = 0.05 + st.door * (st.ending ? 1.2 : 0.5);

    for (const fl of flames) {
      const n = Math.sin(st.t * 13 + fl.ph) * 0.5 + Math.sin(st.t * 23.3 + fl.ph * 2) * 0.3;
      fl.s.scale.set(0.05 + n * 0.006, 0.1 + n * 0.015, 1);
    }
    for (const cl of candleLights) {
      cl.l.intensity = cl.base * (0.88 + Math.sin(st.t * 9 + cl.ph) * 0.06 + Math.sin(st.t * 17.7 + cl.ph) * 0.05);
    }
    if (owlRef) owlRef.rotation.y = Math.sin(st.t * 0.4) * 0.5 + Math.atan2(st.x - X0, 0.01) * 0;
    const dp = dustGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dustN; i++) {
      let y = dp.getY(i) + Math.sin(st.t * 0.5 + i) * 0.0008 - 0.0012;
      if (y < 0) y = ROOM_H;
      dp.setY(i, y);
      dp.setX(i, dp.getX(i) + Math.sin(st.t * 0.3 + i * 1.7) * 0.0008);
    }
    dp.needsUpdate = true;

    // hover
    if (++hoverTick % 3 === 0) {
      const p = !st.paused ? (opts.mobile || !st.pointer ? { x: 0, y: 0 } : st.pointer) : null;
      const r = p ? pick(p.x, p.y) : {};
      const h = r.hot ?? null;
      const reach = h ? distToBox(h.box) < REACH : false;
      if (h !== st.hover) {
        if (st.hover) for (const m of st.hover.mats) { m.m.emissive.copy(m.e); m.m.emissiveIntensity = m.ei; }
        st.hover = h;
      }
      st.hoverReach = reach;
      const key = h ? `${h.hot.id}:${reach}` : "";
      if (key !== lastHoverKey) {
        lastHoverKey = key;
        cb.onHover(h ? { ...h.hot, inReach: reach } : null);
      }
      canvas.style.cursor = h ? "pointer" : "grab";
    }
    if (st.hover) {
      const k = 0.1 + Math.sin(st.t * 6) * 0.05;
      for (const m of st.hover.mats) { m.m.emissive.setRGB(m.e.r + 0.9 * k, m.e.g + 0.6 * k, m.e.b + 0.25 * k); m.m.emissiveIntensity = Math.max(1, m.ei); }
    }

    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  function easeOut(p: number) {
    return 1 - Math.pow(1 - p, 3);
  }

  const TINTS = [0xffffff, 0xffe2c4, 0xc9d6ff, 0xd8f0d2, 0xf2d0d0, 0xe8e0ff, 0xfff3c0];

  return {
    setRoom(stage, title) {
      for (const sp of spots.values()) {
        sp.p = 0;
        sp.target = 0;
        sp.apply(0, 0);
      }
      st.solved = st.solvedTarget = 0;
      st.padDrop = 0;
      padlock.position.set(0, 0.38, 0.29);
      padlock.rotation.set(0, 0, 0);
      keyG.visible = false;
      st.door = st.doorTarget = 0;
      st.exited = false;
      st.ending = false;
      st.x = 0;
      st.z = 1.7;
      st.yaw = 0;
      st.pitch = -0.08;
      st.walk = null;
      heroYaw = Math.PI;
      camInit = false;
      wallMat.color.setHex(TINTS[stage % TINTS.length]);
      drawBoard(boardTexCanvas[1], stage, title);
      boardTex.needsUpdate = true;
    },
    openSpot(id) {
      const sp = spots.get(id);
      if (sp) sp.target = 1;
    },
    setSolved(s) {
      st.solvedTarget = s ? 1 : 0;
      keyG.visible = s;
    },
    takeKey() {
      keyG.visible = false;
    },
    openDoor() {
      st.doorTarget = 1;
      setTimeout(() => {
        if (!st.ending) st.walk = { x: DOOR_X, z: Z0 - 1.0 };
      }, 700);
    },
    setEnding() {
      st.ending = true;
      st.doorTarget = 1;
      keyG.visible = false;
      st.solvedTarget = 1;
      st.x = DOOR_X - 0.2;
      st.z = -1.0;
      st.yaw = 0;
      st.pitch = 0;
    },
    setPaused(p) {
      st.paused = p;
      if (p) {
        st.keys.clear();
        st.walk = null;
      }
    },
    setView(v) {
      viewMode = v;
      camInit = false;
    },
    setMove(x, y) {
      st.joy.x = x;
      st.joy.y = y;
    },
    debug() {
      return { x: st.x, z: st.z, yaw: st.yaw };
    },
    activateCenter() {
      const r = pick(0, 0);
      if (r.hot) useHot(r.hot);
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
      for (const d of disposables) d.dispose();
      hero.dispose();
      renderer.dispose();
    },
  };
}

let owlRef: THREE.Object3D | null = null;
