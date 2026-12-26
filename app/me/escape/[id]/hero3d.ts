// A stylized young mathematician of the 1830s (inspired by Évariste Galois), wearing a Mathnonymous mask:
// dark wavy hair, sideburns, navy frock coat, waistcoat, high white collar and
// black cravat, carrying a lantern. Built from simple shapes; origin at the feet.
import * as THREE from "three";

export type Hero = {
  group: THREE.Group;
  lanternLight: THREE.PointLight;
  update: (dt: number, walking: boolean, phase: number, t: number) => void;
  dispose: () => void;
};

export function createHero(): Hero {
  const mats: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const M = (o: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(o);
    mats.push(m);
    return m;
  };
  const skin = M({ color: 0xf1d2b8, roughness: 0.75 });
  const hair = M({ color: 0x1b130d, roughness: 0.85 });
  const coat = M({ color: 0x1e2742, roughness: 0.8 });
  const coatDark = M({ color: 0x151b30, roughness: 0.85 });
  const vest = M({ color: 0x5b2a22, roughness: 0.7 });
  const white = M({ color: 0xf2efe6, roughness: 0.8 });
  const black = M({ color: 0x0f0f12, roughness: 0.6 });
  const trousers = M({ color: 0x3a3a40, roughness: 0.85 });
  const boot = M({ color: 0x1a1410, roughness: 0.4, metalness: 0.1 });
  const brass = M({ color: 0xb08a3c, metalness: 1, roughness: 0.35 });
  const glow = M({ color: 0xffe2a0, emissive: 0xffb84a, emissiveIntensity: 2.2 });
  const eye = M({ color: 0x2a1d14, roughness: 0.3 });
  const lip = M({ color: 0xb9786a, roughness: 0.7 });

  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    geos.push(g);
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    parent.add(o);
    return o;
  };

  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  // legs
  const legs: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(s * 0.09, 0.9, 0);
    body.add(hip);
    mesh(new THREE.CapsuleGeometry(0.065, 0.62, 6, 12), trousers, hip, 0, -0.4, 0);
    const b = mesh(new THREE.BoxGeometry(0.11, 0.1, 0.25), boot, hip, 0, -0.84, 0.04);
    b.scale.set(1, 1, 1);
    legs.push(hip);
  }

  // torso: frock coat
  const torso = mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.66, 20), coat, body, 0, 1.2, 0);
  torso.scale.z = 0.72;
  const tails = mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.42, 20, 1, true, Math.PI * 0.55, Math.PI * 0.9), coatDark, body, 0, 0.72, 0);
  tails.scale.z = 0.75;
  (tails.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  // waistcoat + shirt front
  mesh(new THREE.BoxGeometry(0.2, 0.3, 0.02), vest, body, 0, 1.26, 0.125);
  mesh(new THREE.BoxGeometry(0.1, 0.14, 0.02), white, body, 0, 1.44, 0.13);
  for (const y of [1.17, 1.24, 1.31]) mesh(new THREE.SphereGeometry(0.012, 8, 6), brass, body, 0, y, 0.14);
  // lapels
  for (const s of [-1, 1]) {
    const l = mesh(new THREE.BoxGeometry(0.07, 0.32, 0.02), coatDark, body, s * 0.09, 1.36, 0.135);
    l.rotation.z = s * 0.25;
  }
  // high collar & cravat
  mesh(new THREE.CylinderGeometry(0.062, 0.07, 0.08, 16), white, body, 0, 1.56, 0.01);
  mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.035, 16), black, body, 0, 1.53, 0.012);
  const bow = mesh(new THREE.SphereGeometry(0.03, 10, 8), black, body, 0, 1.52, 0.085);
  bow.scale.set(1.8, 0.8, 0.6);
  // shoulders
  for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.075, 14, 10), coat, body, s * 0.19, 1.46, 0);

  // arms
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(s * 0.23, 1.46, 0);
    body.add(sh);
    mesh(new THREE.CapsuleGeometry(0.055, 0.46, 6, 12), coat, sh, 0, -0.28, 0);
    mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.04, 12), white, sh, 0, -0.53, 0);
    mesh(new THREE.SphereGeometry(0.045, 12, 10), skin, sh, 0, -0.59, 0);
    arms.push(sh);
  }

  // lantern in the right hand
  const lantern = new THREE.Group();
  lantern.position.set(0, -0.72, 0.02);
  arms[1].add(lantern);
  mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 12, Math.PI), brass, lantern, 0, 0.1, 0);
  mesh(new THREE.BoxGeometry(0.09, 0.012, 0.09), brass, lantern, 0, 0.07, 0);
  mesh(new THREE.BoxGeometry(0.09, 0.012, 0.09), brass, lantern, 0, -0.06, 0);
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 10), glow, lantern, 0, 0.005, 0).castShadow = false;
  for (const [x, z] of [[-0.04, -0.04], [0.04, -0.04], [-0.04, 0.04], [0.04, 0.04]]) mesh(new THREE.BoxGeometry(0.008, 0.13, 0.008), brass, lantern, x, 0.005, z);
  const lanternLight = new THREE.PointLight(0xffc27a, 1.6, 6, 2);
  lanternLight.position.set(0, 0.02, 0.05);
  lantern.add(lanternLight);

  // head
  const head = new THREE.Group();
  head.position.set(0, 1.69, 0.01);
  body.add(head);
  mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 12), skin, head, 0, -0.1, 0);
  const face = mesh(new THREE.SphereGeometry(0.11, 24, 18), skin, head, 0, 0, 0);
  face.scale.set(0.9, 1.1, 0.98);
  // hair: a full dark mop with curls, swept back, plus sideburns
  const cap = mesh(new THREE.SphereGeometry(0.118, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.4), hair, head, 0, 0.03, -0.015);
  cap.scale.set(1.02, 1.1, 1.08);
  cap.rotation.x = -0.35;
  const back = mesh(new THREE.SphereGeometry(0.112, 20, 14), hair, head, 0, 0.0, -0.05);
  back.scale.set(1.02, 1.05, 0.95);
  const curls: [number, number, number, number][] = [
    [-0.065, 0.1, 0.055, 0.036], [-0.02, 0.118, 0.06, 0.038], [0.03, 0.115, 0.058, 0.036], [0.072, 0.092, 0.045, 0.034],
    [-0.1, 0.03, 0.02, 0.04], [0.1, 0.035, 0.015, 0.04], [-0.095, -0.02, -0.03, 0.038], [0.095, -0.02, -0.03, 0.038],
    [0, 0.12, 0.0, 0.05], [-0.05, 0.11, -0.05, 0.045], [0.05, 0.11, -0.05, 0.045],
  ];
  for (const [x, y, z, r] of curls) mesh(new THREE.SphereGeometry(r, 10, 8), hair, head, x, y, z);
  for (const s of [-1, 1]) {
    const sb = mesh(new THREE.BoxGeometry(0.02, 0.08, 0.04), hair, head, s * 0.096, -0.03, 0.025);
    sb.rotation.z = s * 0.08;
  }
  // face details
  for (const s of [-1, 1]) {
    mesh(new THREE.SphereGeometry(0.016, 10, 8), white, head, s * 0.037, 0.008, 0.094);
    mesh(new THREE.SphereGeometry(0.011, 10, 8), eye, head, s * 0.037, 0.008, 0.106);
  }
  void lip;

  // Mathnonymous mask, "night" design (original): matte black with glowing
  // geometry — a circle with an inscribed triangle, an ∞ on the forehead and
  // glowing eye rims. The glow lives in a separate emissive map.
  const mk = (glowOnly: boolean) => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const g = c.getContext("2d")!;
    g.fillStyle = glowOnly ? "#000" : "#121218";
    g.fillRect(0, 0, 256, 256);
    if (!glowOnly) {
      for (let i = 0; i < 2500; i++) {
        g.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`;
        g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
      }
    }
    const line = glowOnly ? "#6fe7ff" : "#cfefff";
    g.strokeStyle = line;
    g.fillStyle = line;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(128, 132, 70, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
      const x = 128 + Math.cos(a) * 70, y = 132 + Math.sin(a) * 70;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    g.font = "bold 34px Georgia, serif";
    g.textAlign = "center";
    g.fillText("∞", 128, 236);
    g.lineWidth = 3;
    for (const sx of [77, 179]) {
      g.beginPath();
      g.moveTo(sx - 25, 129);
      g.quadraticCurveTo(sx, 110, sx + 25, 129);
      g.quadraticCurveTo(sx, 146, sx - 25, 129);
      g.stroke();
    }
    g.lineWidth = 6;
    g.strokeRect(3, 3, 250, 250);
    if (!glowOnly) {
      g.globalCompositeOperation = "destination-out";
      for (const sx of [77, 179]) {
        g.beginPath();
        g.ellipse(sx, 129, 17, 9, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const maskTex = mk(false);
  const glowTex = mk(true);
  const maskMat = M({ map: maskTex, emissiveMap: glowTex, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.55, metalness: 0.2, alphaTest: 0.5, side: THREE.DoubleSide });
  const mask = mesh(new THREE.SphereGeometry(0.118, 32, 24, Math.PI / 2 - 0.9, 1.8, 0.5, 2.0), maskMat, head, 0, 0, 0.002);
  mask.scale.set(0.9, 1.1, 0.98);
  // the mask ribbon
  const ribbon = mesh(new THREE.TorusGeometry(0.108, 0.006, 6, 30), black, head, 0, 0.0, -0.005);
  ribbon.rotation.x = Math.PI / 2;
  ribbon.scale.set(0.92, 1, 1);

  let swing = 0;
  return {
    group,
    lanternLight,
    update(dt, walking, phase, t) {
      swing += ((walking ? 1 : 0) - swing) * Math.min(1, dt * 8);
      const a = Math.sin(phase) * 0.55 * swing;
      legs[0].rotation.x = a;
      legs[1].rotation.x = -a;
      arms[0].rotation.x = -a * 0.8;
      arms[1].rotation.x = a * 0.25 - 0.25; // lantern arm held slightly forward
      lantern.rotation.x = -arms[1].rotation.x; // lantern hangs straight down
      body.position.y = Math.abs(Math.cos(phase)) * 0.03 * swing + Math.sin(t * 2) * 0.004 * (1 - swing);
      head.rotation.y = Math.sin(t * 0.7) * 0.15 * (1 - swing);
      lanternLight.intensity = 1.5 + Math.sin(t * 11) * 0.08 + Math.sin(t * 23) * 0.05;
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      maskTex.dispose();
      glowTex.dispose();
      mats.forEach((m) => m.dispose());
    },
  };
}
