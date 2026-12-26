// Canvas drawing for the 2D escape room: an original "mysterious laboratory" look,
// drawn with plain shapes (no images), so it is light, sharp on any screen and fully ours.

export const W = 960;
export const H = 540;
export const FLOOR = 410; // y of the floor line
export const OBJ_X = 520; // puzzle object position
export const DOOR_X = 860; // door centre

export type ObjectKind = "desk" | "chest" | "blackboard" | "safe" | "telescope" | "piano" | "scale" | "pedestal";
const KINDS: ObjectKind[] = ["desk", "chest", "blackboard", "safe", "telescope", "piano", "scale", "pedestal"];

/** Picks a fitting object from the room title, or cycles through them. */
export function objectFor(title: string, index: number): ObjectKind {
  const t = title.toLowerCase();
  if (/χρηματοκιβ|κλειδαρ|κλειδι/.test(t)) return "safe";
  if (/πίνακ|πινακ|μαυροπ/.test(t)) return "blackboard";
  if (/τηλεσκ|άστρ|αστρ|ουραν/.test(t)) return "telescope";
  if (/μουσ|πιάνο|πιανο|βιολ/.test(t)) return "piano";
  if (/ζυγαρ/.test(t)) return "scale";
  if (/γραφεί|γραφει|βιβλ|αρχεί|αρχει/.test(t)) return "desk";
  if (/μπαούλ|μπαουλ|κιβώτ|θησαυρ/.test(t)) return "chest";
  return KINDS[index % KINDS.length];
}

// Small deterministic random generator so each room always looks the same.
function rng(seed: number) {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export type SceneState = {
  room: number;
  kind: ObjectKind;
  t: number; // seconds
  solved: boolean;
  doorOpen: number; // 0..1
  near: "object" | "door" | null;
  player: { x: number; dir: 1 | -1; walking: boolean; phase: number };
  owlBlink: number;
  outdoor: boolean; // ending scene
};

export function drawScene(ctx: CanvasRenderingContext2D, s: SceneState, dark: HTMLCanvasElement) {
  if (s.outdoor) return drawOutdoor(ctx, s);
  const r = rng(s.room + 7);
  const hue = [265, 220, 200, 285, 240, 250, 210, 230][s.room % 8];

  // Back wall
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR);
  wall.addColorStop(0, `hsl(${hue} 30% 9%)`);
  wall.addColorStop(1, `hsl(${hue} 28% 17%)`);
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, FLOOR);

  // Stone blocks
  ctx.strokeStyle = `hsla(${hue} 20% 40% / 0.12)`;
  ctx.lineWidth = 2;
  for (let row = 0; row * 46 < FLOOR; row++) {
    const y = row * 46;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
    for (let x = (row % 2) * 45; x < W; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 46);
      ctx.stroke();
    }
  }

  // Floor (wooden planks)
  const floor = ctx.createLinearGradient(0, FLOOR, 0, H);
  floor.addColorStop(0, "#3a2717");
  floor.addColorStop(1, "#1c120a");
  ctx.fillStyle = floor;
  ctx.fillRect(0, FLOOR, W, H - FLOOR);
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  for (let y = FLOOR + 18; y < H; y += 22 + (y - FLOOR) * 0.12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillRect(0, FLOOR - 4, W, 6);

  // Window with moon
  drawWindow(ctx, 300, 70, s.t);

  // Bookshelf with owl on top
  drawBookshelf(ctx, 70, 150, r);
  drawOwl(ctx, 140, 140, s.t, s.owlBlink);

  // A framed diagram on the wall (changes per room)
  drawFrame(ctx, 600, 90, s.room);

  // Candles
  drawCandle(ctx, 95, 150, s.t, 0);
  drawCandle(ctx, 215, 150, s.t, 1.7);
  drawCandle(ctx, 700, 268, s.t, 3.1);
  ctx.fillStyle = "#2b1d12";
  ctx.fillRect(670, 268, 70, 8); // little wall shelf for the candle

  // Cobwebs
  drawWeb(ctx, 0, 0, 1);
  drawWeb(ctx, W, 0, -1);

  // Puzzle object
  drawObject(ctx, s.kind, OBJ_X, FLOOR, s.t, s.solved, s.near === "object");

  // Door
  drawDoor(ctx, DOOR_X, FLOOR, s.doorOpen, s.near === "door", s.t);

  // Player
  drawPlayer(ctx, s.player.x, FLOOR, s.player.dir, s.player.walking, s.player.phase, s.t);

  // Dust motes
  ctx.fillStyle = "rgba(255,230,180,0.35)";
  for (let i = 0; i < 24; i++) {
    const x = (r() * W + s.t * (6 + i)) % W;
    const y = (r() * FLOOR + Math.sin(s.t * 0.6 + i) * 12 + FLOOR) % FLOOR;
    ctx.beginPath();
    ctx.arc(x, y, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Darkness with light from the lantern, candles and (open) door
  const d = dark.getContext("2d")!;
  d.globalCompositeOperation = "source-over";
  d.clearRect(0, 0, W, H);
  d.fillStyle = "rgba(4,2,10,0.5)";
  d.fillRect(0, 0, W, H);
  d.globalCompositeOperation = "destination-out";
  const flick = 1 + Math.sin(s.t * 11) * 0.03 + Math.sin(s.t * 7.3) * 0.03;
  hole(d, s.player.x + s.player.dir * 26, FLOOR - 70, 230 * flick);
  hole(d, 95, 140, 110 * flick);
  hole(d, 215, 140, 110 * flick);
  hole(d, 700, 258, 120 * flick);
  hole(d, 360, 120, 140); // moonlight
  if (s.near === "object" || s.solved) hole(d, OBJ_X, FLOOR - 60, 150);
  if (s.doorOpen > 0) hole(d, DOOR_X, FLOOR - 90, 220 * s.doorOpen);
  ctx.drawImage(dark, 0, 0);

  // Warm glow
  const glow = ctx.createRadialGradient(s.player.x + s.player.dir * 26, FLOOR - 70, 0, s.player.x, FLOOR - 70, 200);
  glow.addColorStop(0, "rgba(255,190,90,0.18)");
  glow.addColorStop(1, "rgba(255,190,90,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
}

function hole(d: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const g = d.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, "rgba(0,0,0,1)");
  g.addColorStop(0.6, "rgba(0,0,0,0.6)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  d.fillStyle = g;
  d.fillRect(x - r, y - r, r * 2, r * 2);
}

function drawWindow(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  ctx.fillStyle = "#0b1230";
  ctx.beginPath();
  ctx.moveTo(x, y + 120);
  ctx.lineTo(x, y + 40);
  ctx.arc(x + 60, y + 40, 60, Math.PI, 0);
  ctx.lineTo(x + 120, y + 120);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  for (let i = 0; i < 9; i++) {
    const sx = x + 12 + ((i * 37) % 100);
    const sy = y + 20 + ((i * 53) % 90);
    const tw = 0.5 + 0.5 * Math.sin(t * 2 + i);
    ctx.globalAlpha = 0.3 + 0.7 * tw;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#f3eac2";
  ctx.beginPath();
  ctx.arc(x + 82, y + 36, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0b1230";
  ctx.beginPath();
  ctx.arc(x + 89, y + 31, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#3a2a1c";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x, y + 120);
  ctx.lineTo(x, y + 40);
  ctx.arc(x + 60, y + 40, 60, Math.PI, 0);
  ctx.lineTo(x + 120, y + 120);
  ctx.closePath();
  ctx.moveTo(x + 60, y - 20);
  ctx.lineTo(x + 60, y + 120);
  ctx.moveTo(x, y + 70);
  ctx.lineTo(x + 120, y + 70);
  ctx.stroke();
}

function drawBookshelf(ctx: CanvasRenderingContext2D, x: number, y: number, r: () => number) {
  ctx.fillStyle = "#3b2616";
  ctx.fillRect(x, y, 170, FLOOR - y);
  ctx.fillStyle = "#24170c";
  for (let i = 0; i < 4; i++) {
    const sy = y + 20 + i * 60;
    ctx.fillRect(x + 8, sy + 46, 154, 8);
    let bx = x + 12;
    while (bx < x + 150) {
      const w = 8 + r() * 12;
      const h = 26 + r() * 18;
      ctx.fillStyle = `hsl(${Math.floor(r() * 360)} 35% ${22 + r() * 18}%)`;
      ctx.fillRect(bx, sy + 46 - h, w, h);
      bx += w + 2;
    }
    ctx.fillStyle = "#24170c";
  }
}

function drawOwl(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, blink: number) {
  const bob = Math.sin(t * 1.5) * 1.5;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = "#6b4a2b";
  ctx.beginPath();
  ctx.ellipse(0, -24, 20, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c9a77a";
  ctx.beginPath();
  ctx.ellipse(0, -16, 12, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  // ears
  ctx.fillStyle = "#6b4a2b";
  ctx.beginPath();
  ctx.moveTo(-16, -42);
  ctx.lineTo(-10, -56);
  ctx.lineTo(-4, -44);
  ctx.moveTo(16, -42);
  ctx.lineTo(10, -56);
  ctx.lineTo(4, -44);
  ctx.fill();
  // eyes
  const open = blink > 0 ? 0.15 : 1;
  for (const ex of [-8, 8]) {
    ctx.fillStyle = "#f6e27a";
    ctx.beginPath();
    ctx.ellipse(ex, -32, 7, 7 * open, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.ellipse(ex, -32, 3, 3 * open, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#e2a33a";
  ctx.beginPath();
  ctx.moveTo(-3, -26);
  ctx.lineTo(3, -26);
  ctx.lineTo(0, -20);
  ctx.fill();
  // tiny graduation cap
  ctx.fillStyle = "#151515";
  ctx.fillRect(-14, -54, 28, 4);
  ctx.fillRect(-7, -60, 14, 7);
  ctx.strokeStyle = "#d9b34a";
  ctx.beginPath();
  ctx.moveTo(10, -52);
  ctx.lineTo(16, -42);
  ctx.stroke();
  ctx.restore();
}

function drawFrame(ctx: CanvasRenderingContext2D, x: number, y: number, room: number) {
  ctx.fillStyle = "#5a3f22";
  ctx.fillRect(x - 6, y - 6, 132, 102);
  ctx.fillStyle = "#e8dcc0";
  ctx.fillRect(x, y, 120, 90);
  ctx.strokeStyle = "#3a2f25";
  ctx.lineWidth = 2;
  ctx.beginPath();
  const v = room % 4;
  if (v === 0) {
    ctx.moveTo(x + 20, y + 75);
    ctx.lineTo(x + 100, y + 75);
    ctx.lineTo(x + 20, y + 20);
    ctx.closePath();
    ctx.rect(x + 20, y + 63, 12, 12);
  } else if (v === 1) {
    ctx.arc(x + 60, y + 45, 32, 0, Math.PI * 2);
    ctx.moveTo(x + 28, y + 45);
    ctx.lineTo(x + 92, y + 45);
    ctx.moveTo(x + 60, y + 45);
    ctx.lineTo(x + 82, y + 22);
  } else if (v === 2) {
    for (let i = 0; i <= 10; i++) {
      const px = x + 10 + i * 10;
      const py = y + 80 - ((i - 5) * (i - 5)) * 2.6;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.moveTo(x + 10, y + 80);
    ctx.lineTo(x + 110, y + 80);
  } else {
    ctx.moveTo(x + 60, y + 12);
    for (let i = 1; i <= 5; i++) {
      const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
      ctx.lineTo(x + 60 + Math.cos(a) * 34, y + 48 + Math.sin(a) * 34);
    }
  }
  ctx.stroke();
}

function drawCandle(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, off: number) {
  ctx.fillStyle = "#eadfc8";
  ctx.fillRect(x - 4, y - 20, 8, 20);
  const f = Math.sin(t * 9 + off) * 1.5;
  const g = ctx.createRadialGradient(x, y - 26, 0, x, y - 26, 10);
  g.addColorStop(0, "#fff3c4");
  g.addColorStop(0.5, "#ffb347");
  g.addColorStop(1, "rgba(255,120,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x + f * 0.5, y - 27, 4 + f * 0.3, 9, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawWeb(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.strokeStyle = "rgba(220,220,230,0.18)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 5) * (Math.PI / 2);
    ctx.moveTo(x, y);
    ctx.lineTo(x + s * Math.cos(a) * 90, y + Math.sin(a) * 90);
  }
  for (let k = 1; k <= 4; k++) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 5) * (Math.PI / 2);
      const px = x + s * Math.cos(a) * 22 * k;
      const py = y + Math.sin(a) * 22 * k;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
  }
  ctx.stroke();
}

function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  ctx.fillStyle = "#ffe9a8";
  for (let i = 0; i < 5; i++) {
    const a = t * 1.5 + (i * Math.PI * 2) / 5;
    const r = 34 + Math.sin(t * 3 + i) * 6;
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 4 + i);
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.6, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawObject(ctx: CanvasRenderingContext2D, kind: ObjectKind, x: number, floor: number, t: number, solved: boolean, near: boolean) {
  ctx.save();
  if (near && !solved) {
    ctx.shadowColor = "rgba(255,210,120,0.9)";
    ctx.shadowBlur = 18 + Math.sin(t * 5) * 6;
  }
  switch (kind) {
    case "desk": {
      ctx.fillStyle = "#4a2f18";
      ctx.fillRect(x - 80, floor - 80, 160, 14);
      ctx.fillRect(x - 74, floor - 66, 10, 66);
      ctx.fillRect(x + 64, floor - 66, 10, 66);
      ctx.fillStyle = "#3a2412";
      ctx.fillRect(x + 10, floor - 66, 54, 30);
      ctx.fillStyle = "#e9dfc5";
      ctx.save();
      ctx.translate(x - 30, floor - 86);
      ctx.rotate(-0.08);
      ctx.fillRect(-26, -4, 52, 8);
      ctx.restore();
      ctx.strokeStyle = "#ddd";
      ctx.beginPath();
      ctx.moveTo(x + 30, floor - 82);
      ctx.lineTo(x + 46, floor - 118);
      ctx.stroke();
      break;
    }
    case "chest": {
      ctx.fillStyle = "#5a3618";
      ctx.fillRect(x - 60, floor - 60, 120, 60);
      ctx.beginPath();
      ctx.ellipse(x, floor - 60, 60, 22, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = "#b8923a";
      ctx.fillRect(x - 60, floor - 44, 120, 6);
      ctx.fillRect(x - 6, floor - 56, 12, 18);
      break;
    }
    case "blackboard": {
      ctx.fillStyle = "#4a2f18";
      ctx.fillRect(x - 86, floor - 170, 172, 116);
      ctx.fillStyle = "#1f3a2b";
      ctx.fillRect(x - 78, floor - 162, 156, 100);
      ctx.strokeStyle = "rgba(240,240,230,0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 64, floor - 140);
      ctx.lineTo(x - 10, floor - 140);
      ctx.moveTo(x - 64, floor - 118);
      ctx.lineTo(x + 40, floor - 118);
      ctx.moveTo(x - 64, floor - 96);
      ctx.lineTo(x + 10, floor - 96);
      ctx.stroke();
      ctx.fillStyle = "#4a2f18";
      ctx.fillRect(x - 70, floor - 54, 8, 54);
      ctx.fillRect(x + 62, floor - 54, 8, 54);
      break;
    }
    case "safe": {
      ctx.fillStyle = "#3d434b";
      ctx.fillRect(x - 55, floor - 110, 110, 110);
      ctx.fillStyle = "#2b3036";
      ctx.fillRect(x - 46, floor - 101, 92, 92);
      ctx.fillStyle = "#9aa3ad";
      ctx.beginPath();
      ctx.arc(x, floor - 55, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#2b3036";
      ctx.lineWidth = 3;
      ctx.beginPath();
      const a = t * (solved ? 0 : 0.6);
      ctx.moveTo(x, floor - 55);
      ctx.lineTo(x + Math.cos(a) * 14, floor - 55 + Math.sin(a) * 14);
      ctx.stroke();
      ctx.fillStyle = "#c9ced4";
      ctx.fillRect(x + 28, floor - 66, 6, 22);
      break;
    }
    case "telescope": {
      ctx.strokeStyle = "#6b4a2b";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, floor - 70);
      ctx.lineTo(x - 30, floor);
      ctx.moveTo(x, floor - 70);
      ctx.lineTo(x + 30, floor);
      ctx.moveTo(x, floor - 70);
      ctx.lineTo(x, floor);
      ctx.stroke();
      ctx.save();
      ctx.translate(x, floor - 76);
      ctx.rotate(-0.55);
      ctx.fillStyle = "#b8923a";
      ctx.fillRect(-50, -9, 100, 18);
      ctx.fillStyle = "#8a6a26";
      ctx.fillRect(40, -12, 16, 24);
      ctx.restore();
      break;
    }
    case "piano": {
      ctx.fillStyle = "#1e1410";
      ctx.fillRect(x - 70, floor - 120, 140, 120);
      ctx.fillStyle = "#f3efe6";
      ctx.fillRect(x - 64, floor - 70, 128, 16);
      ctx.fillStyle = "#111";
      for (let i = 0; i < 9; i++) ctx.fillRect(x - 58 + i * 14, floor - 70, 7, 9);
      ctx.fillStyle = "#3a2a1c";
      ctx.fillRect(x - 70, floor - 54, 140, 6);
      break;
    }
    case "scale": {
      ctx.fillStyle = "#4a2f18";
      ctx.fillRect(x - 60, floor - 50, 120, 10);
      ctx.fillRect(x - 54, floor - 40, 8, 40);
      ctx.fillRect(x + 46, floor - 40, 8, 40);
      ctx.strokeStyle = "#c9a640";
      ctx.lineWidth = 3;
      const tilt = solved ? 0 : Math.sin(t * 1.2) * 0.12;
      ctx.beginPath();
      ctx.moveTo(x, floor - 50);
      ctx.lineTo(x, floor - 120);
      ctx.moveTo(x - 50 * Math.cos(tilt), floor - 120 - 50 * Math.sin(tilt));
      ctx.lineTo(x + 50 * Math.cos(tilt), floor - 120 + 50 * Math.sin(tilt));
      ctx.stroke();
      for (const sgn of [-1, 1]) {
        const px = x + sgn * 50 * Math.cos(tilt);
        const py = floor - 120 + sgn * 50 * Math.sin(tilt);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - 14, py + 26);
        ctx.moveTo(px, py);
        ctx.lineTo(px + 14, py + 26);
        ctx.moveTo(px - 18, py + 26);
        ctx.lineTo(px + 18, py + 26);
        ctx.stroke();
      }
      break;
    }
    default: {
      ctx.fillStyle = "#4b4652";
      ctx.fillRect(x - 30, floor - 80, 60, 80);
      ctx.fillRect(x - 40, floor - 88, 80, 10);
      ctx.fillStyle = "#e9dfc5";
      ctx.fillRect(x - 22, floor - 108, 44, 20);
      ctx.fillStyle = "#a33";
      ctx.beginPath();
      ctx.arc(x, floor - 98, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  if (!solved) {
    // floating question mark
    ctx.fillStyle = near ? "#ffd479" : "rgba(255,212,121,0.75)";
    ctx.font = "bold 30px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("?", x, floor - (kind === "blackboard" ? 190 : 150) + Math.sin(t * 2.5) * 6);
  } else {
    sparkle(ctx, x, floor - 70, t);
    ctx.fillStyle = "#7ddc9a";
    ctx.font = "bold 28px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("✓", x, floor - (kind === "blackboard" ? 190 : 150));
  }
}

function drawDoor(ctx: CanvasRenderingContext2D, x: number, floor: number, open: number, near: boolean, t: number) {
  const w = 96;
  const h = 170;
  const left = x - w / 2;
  const top = floor - h;
  // frame
  ctx.fillStyle = "#2a1a0e";
  ctx.beginPath();
  ctx.moveTo(left - 10, floor);
  ctx.lineTo(left - 10, top + 40);
  ctx.arc(x, top + 40, w / 2 + 10, Math.PI, 0);
  ctx.lineTo(left + w + 10, floor);
  ctx.closePath();
  ctx.fill();
  // doorway (light when open)
  const lg = ctx.createLinearGradient(0, top, 0, floor);
  lg.addColorStop(0, `rgba(255,214,140,${0.25 + 0.6 * open})`);
  lg.addColorStop(1, `rgba(255,170,80,${0.15 + 0.5 * open})`);
  ctx.fillStyle = open > 0 ? lg : "#0c0806";
  ctx.beginPath();
  ctx.moveTo(left, floor);
  ctx.lineTo(left, top + 40);
  ctx.arc(x, top + 40, w / 2, Math.PI, 0);
  ctx.lineTo(left + w, floor);
  ctx.closePath();
  ctx.fill();
  // door panel swinging (perspective: narrower as it opens)
  const pw = w * (1 - 0.82 * open);
  ctx.save();
  if (near && open < 1) {
    ctx.shadowColor = "rgba(255,210,120,0.8)";
    ctx.shadowBlur = 14 + Math.sin(t * 5) * 5;
  }
  ctx.fillStyle = "#6a4322";
  ctx.beginPath();
  ctx.moveTo(left, floor);
  ctx.lineTo(left, top + 40);
  ctx.quadraticCurveTo(left + pw / 2, top - 6 * (1 - open), left + pw, top + 40);
  ctx.lineTo(left + pw, floor);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(left + (pw * i) / 4, top + 30);
    ctx.lineTo(left + (pw * i) / 4, floor);
    ctx.stroke();
  }
  if (open < 0.5) {
    ctx.fillStyle = "#c9a640";
    ctx.beginPath();
    ctx.arc(left + pw - 16, floor - 80, 5, 0, Math.PI * 2);
    ctx.fill();
    // padlock
    ctx.fillStyle = "#b8bcc4";
    ctx.fillRect(left + pw - 26, floor - 70, 20, 16);
    ctx.strokeStyle = "#b8bcc4";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(left + pw - 16, floor - 72, 7, Math.PI, 0);
    ctx.stroke();
  }
}

function drawPlayer(ctx: CanvasRenderingContext2D, x: number, floor: number, dir: number, walking: boolean, phase: number, t: number) {
  ctx.save();
  ctx.translate(x, floor);
  ctx.scale(dir, 1);
  const bob = walking ? Math.abs(Math.sin(phase)) * -3 : Math.sin(t * 2) * -1;
  // shadow
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath();
  ctx.ellipse(0, 2, 26, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // legs
  ctx.strokeStyle = "#2a2230";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  const sw = walking ? Math.sin(phase) * 9 : 0;
  ctx.beginPath();
  ctx.moveTo(-6, -34 + bob);
  ctx.lineTo(-6 + sw, -2);
  ctx.moveTo(6, -34 + bob);
  ctx.lineTo(6 - sw, -2);
  ctx.stroke();
  // robe
  ctx.fillStyle = "#283c7a";
  ctx.beginPath();
  ctx.moveTo(-22, -26 + bob);
  ctx.lineTo(-13, -84 + bob);
  ctx.lineTo(13, -84 + bob);
  ctx.lineTo(22, -26 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#c9a640";
  ctx.fillRect(-14, -50 + bob, 28, 4); // belt
  // head + hood
  ctx.fillStyle = "#1f2f62";
  ctx.beginPath();
  ctx.arc(0, -96 + bob, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f0c9a0";
  ctx.beginPath();
  ctx.arc(4, -94 + bob, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1a1a1a";
  ctx.fillRect(8, -97 + bob, 3, 3); // eye
  // arm with lantern
  ctx.strokeStyle = "#283c7a";
  ctx.lineWidth = 7;
  const arm = walking ? Math.sin(phase + 1.2) * 4 : 0;
  ctx.beginPath();
  ctx.moveTo(8, -74 + bob);
  ctx.lineTo(24, -56 + bob + arm);
  ctx.stroke();
  ctx.strokeStyle = "#555";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(26, -56 + bob + arm);
  ctx.lineTo(26, -50 + bob + arm);
  ctx.stroke();
  const lg = ctx.createRadialGradient(26, -40 + bob + arm, 0, 26, -40 + bob + arm, 14);
  lg.addColorStop(0, "#fff4c8");
  lg.addColorStop(1, "#ff9d2e");
  ctx.fillStyle = lg;
  ctx.fillRect(20, -50 + bob + arm, 12, 16);
  ctx.strokeStyle = "#3a3a3a";
  ctx.strokeRect(20, -50 + bob + arm, 12, 16);
  ctx.restore();
}

function drawOutdoor(ctx: CanvasRenderingContext2D, s: SceneState) {
  const sky = ctx.createLinearGradient(0, 0, 0, FLOOR);
  sky.addColorStop(0, "#0a1033");
  sky.addColorStop(1, "#2b3a6b");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, FLOOR);
  for (let i = 0; i < 90; i++) {
    const x = (i * 97) % W;
    const y = (i * 53) % (FLOOR - 60);
    ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(s.t * 1.3 + i));
    ctx.fillStyle = "#fff";
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#f3eac2";
  ctx.beginPath();
  ctx.arc(780, 90, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#13301f";
  ctx.fillRect(0, FLOOR, W, H - FLOOR);
  ctx.fillStyle = "#1b4a2c";
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.arc(i * 90 + 20, FLOOR + 10, 60, Math.PI, 0);
    ctx.fill();
  }
  // fireworks of light
  for (let k = 0; k < 3; k++) {
    const cx = 220 + k * 260;
    const cy = 120 + (k % 2) * 50;
    const ph = (s.t * 0.7 + k * 0.33) % 1;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ctx.globalAlpha = 1 - ph;
      ctx.fillStyle = ["#ffd479", "#7ddc9a", "#8ab4ff"][k];
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * ph * 70, cy + Math.sin(a) * ph * 70, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  drawOwl(ctx, 640, FLOOR - 8, s.t, s.owlBlink);
  drawPlayer(ctx, s.player.x, FLOOR, s.player.dir, s.player.walking, s.player.phase, s.t);
}
