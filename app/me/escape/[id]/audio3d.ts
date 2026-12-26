// Atmosphere for the 3D escape room, synthesized with WebAudio (no sound files):
// mysterious background music, room ambience (wind, candle crackle, an owl now
// and then), and sound effects for footsteps, searching, locks, keys and doors.

export type Sfx =
  | "step" | "click" | "wrong" | "found" | "empty" | "unlock" | "key" | "door" | "win"
  | "book" | "drawer" | "painting" | "barrel" | "vase" | "globe";

export type Audio3D = {
  resume: () => void;
  play: (s: Sfx) => void;
  setMusic: (on: boolean) => void;
  setMuted: (m: boolean) => void;
  setTension: (on: boolean) => void;
  dispose: () => void;
};

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export function createAudio(): Audio3D | null {
  const AC = typeof window !== "undefined" ? (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
  if (!AC) return null;
  const ac = new AC();
  const master = ac.createGain();
  master.gain.value = 0.9;
  master.connect(ac.destination);

  // reverb (generated impulse response: a stone room)
  const verb = ac.createConvolver();
  {
    const len = ac.sampleRate * 2.6;
    const buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    verb.buffer = buf;
  }
  const verbGain = ac.createGain();
  verbGain.gain.value = 0.35;
  verb.connect(verbGain).connect(master);

  const music = ac.createGain();
  music.gain.value = 0;
  music.connect(master);
  music.connect(verb);
  const amb = ac.createGain();
  amb.gain.value = 0.5;
  amb.connect(master);
  const sfx = ac.createGain();
  sfx.gain.value = 1.3;
  sfx.connect(master);
  const sfxVerb = ac.createGain();
  sfxVerb.gain.value = 0.25;
  sfx.connect(sfxVerb).connect(verb);

  // shared noise buffer
  const noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  {
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const brownBuf = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate);
  {
    const d = brownBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
  }

  const now = () => ac.currentTime;
  function noise(dest: AudioNode, t: number, dur: number, opts: { type?: BiquadFilterType; f?: number; f2?: number; q?: number; vol?: number; attack?: number; brown?: boolean }) {
    const src = ac.createBufferSource();
    src.buffer = opts.brown ? brownBuf : noiseBuf;
    src.loop = true;
    const flt = ac.createBiquadFilter();
    flt.type = opts.type ?? "bandpass";
    flt.frequency.setValueAtTime(opts.f ?? 1000, t);
    if (opts.f2) flt.frequency.exponentialRampToValueAtTime(opts.f2, t + dur);
    flt.Q.value = opts.q ?? 1;
    const g = ac.createGain();
    const a = opts.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.vol ?? 0.3, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt).connect(g).connect(dest);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }
  function tone(dest: AudioNode, t: number, freq: number, dur: number, opts: { type?: OscillatorType; vol?: number; to?: number; attack?: number; detune?: number } = {}) {
    const o = ac.createOscillator();
    o.type = opts.type ?? "sine";
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    if (opts.detune) o.detune.value = opts.detune;
    const g = ac.createGain();
    const a = opts.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.vol ?? 0.2, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  function creak(t: number, dur: number, base: number, vol = 0.12) {
    // stick-slip creak: a sawtooth whose pitch wobbles, through a resonant band
    const o = ac.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(base, t);
    for (let k = 0; k < 10; k++) o.frequency.linearRampToValueAtTime(base * (0.7 + Math.random() * 0.7), t + (dur * (k + 1)) / 10);
    const f = ac.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 900;
    f.Q.value = 6;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.05);
    g.gain.setValueAtTime(vol, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  const thud = (t: number, vol = 0.5, f = 120) => {
    tone(sfx, t, f, 0.25, { vol, to: f * 0.5 });
    noise(sfx, t, 0.12, { type: "lowpass", f: 500, vol: vol * 0.6 });
  };

  // ---------------- ambience
  let ambNodes: AudioNode[] = [];
  let timers: ReturnType<typeof setTimeout>[] = [];
  const later = (ms: number, f: () => void) => timers.push(setTimeout(f, ms));
  {
    // wind: brown noise, slowly breathing
    const src = ac.createBufferSource();
    src.buffer = brownBuf;
    src.loop = true;
    const flt = ac.createBiquadFilter();
    flt.type = "lowpass";
    flt.frequency.value = 420;
    const g = ac.createGain();
    g.gain.value = 0.22;
    const lfo = ac.createOscillator();
    lfo.frequency.value = 0.07;
    const lg = ac.createGain();
    lg.gain.value = 0.14;
    lfo.connect(lg).connect(g.gain);
    const lfo2 = ac.createOscillator();
    lfo2.frequency.value = 0.05;
    const lg2 = ac.createGain();
    lg2.gain.value = 180;
    lfo2.connect(lg2).connect(flt.frequency);
    src.connect(flt).connect(g).connect(amb);
    src.start();
    lfo.start();
    lfo2.start();
    ambNodes = [src, lfo, lfo2];
  }
  const crackle = () => {
    const t = now();
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) noise(amb, t + i * 0.03 + Math.random() * 0.05, 0.02 + Math.random() * 0.03, { type: "highpass", f: 1500 + Math.random() * 2500, vol: 0.05 + Math.random() * 0.08 });
    later(150 + Math.random() * 900, crackle);
  };
  const owl = () => {
    const t = now() + 0.1;
    const hoot = (s: number, d: number, f: number) => {
      tone(amb, t + s, f, d, { vol: 0.09, to: f * 0.9, attack: 0.06 });
      tone(amb, t + s, f * 2, d, { vol: 0.012, to: f * 1.8, attack: 0.06 });
    };
    hoot(0, 0.35, 390);
    hoot(0.6, 0.18, 370);
    hoot(0.85, 0.5, 360);
    later(28000 + Math.random() * 30000, owl);
  };
  const drip = () => {
    const t = now();
    tone(amb, t, 1400 + Math.random() * 600, 0.12, { vol: 0.05, to: 2400 });
    later(9000 + Math.random() * 14000, drip);
  };
  let started = false;
  const startAmbience = () => {
    if (started) return;
    started = true;
    crackle();
    later(9000, owl);
    later(4000, drip);
    startMusic();
  };

  // ---------------- music: slow D-minor pads + sparse music-box melody
  let musicOn = true;
  let tension = false;
  const chords = [
    [50, 57, 62, 65], // Dm
    [46, 53, 58, 62], // Bb
    [43, 50, 55, 58], // Gm
    [45, 52, 57, 61], // A
  ];
  const scale = [62, 64, 65, 67, 69, 70, 72, 74, 76, 77];
  let bar = 0;
  const startMusic = () => {
    const step = () => {
      if (!musicOn) {
        later(1000, step);
        return;
      }
      const t = now() + 0.05;
      const len = tension ? 4 : 6.5;
      const ch = chords[bar % chords.length];
      // pad
      for (const n of ch) {
        for (const det of [-7, 7]) {
          const o = ac.createOscillator();
          o.type = "sawtooth";
          o.frequency.value = NOTE(n);
          o.detune.value = det;
          const f = ac.createBiquadFilter();
          f.type = "lowpass";
          f.frequency.setValueAtTime(350, t);
          f.frequency.linearRampToValueAtTime(900, t + len * 0.5);
          f.frequency.linearRampToValueAtTime(350, t + len);
          const g = ac.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.022, t + len * 0.35);
          g.gain.exponentialRampToValueAtTime(0.0001, t + len + 1.5);
          o.connect(f).connect(g).connect(music);
          o.start(t);
          o.stop(t + len + 1.6);
        }
      }
      // low bass note
      tone(music, t, NOTE(ch[0] - 12), len + 1, { type: "triangle", vol: 0.07, attack: 1.2 });
      // music box notes
      const notes = tension ? 8 : 4 + Math.floor(Math.random() * 3);
      for (let i = 0; i < notes; i++) {
        if (Math.random() < 0.25) continue;
        const nt = t + (i * len) / notes + Math.random() * 0.1;
        const pool = scale.filter((n) => ch.some((c) => (n - c) % 12 === 0) || Math.random() < 0.35);
        const n = pool[Math.floor(Math.random() * pool.length)] + 12;
        tone(music, nt, NOTE(n), 1.6, { type: "sine", vol: 0.05 });
        tone(music, nt, NOTE(n) * 3.01, 0.5, { type: "sine", vol: 0.008 });
      }
      if (tension) for (let i = 0; i < len * 2; i++) noise(music, t + i * 0.5, 0.03, { type: "highpass", f: 3500, vol: 0.08 }); // ticking clock
      bar++;
      later(len * 1000, step);
    };
    step();
  };

  // ---------------- effects
  let stepAlt = false;
  const play = (s: Sfx) => {
    if (ac.state !== "running") return;
    const t = now();
    switch (s) {
      case "step":
        stepAlt = !stepAlt;
        tone(sfx, t, stepAlt ? 95 : 82, 0.09, { vol: 0.18, to: 60 });
        noise(sfx, t, 0.07, { type: "lowpass", f: 700, vol: 0.12 });
        if (Math.random() < 0.15) creak(t + 0.02, 0.18, 140, 0.03); // old floorboards
        break;
      case "click":
        noise(sfx, t, 0.03, { type: "highpass", f: 3000, vol: 0.12 });
        break;
      case "book":
        noise(sfx, t, 0.35, { type: "bandpass", f: 2500, q: 0.8, vol: 0.12, attack: 0.05 });
        noise(sfx, t + 0.25, 0.15, { type: "bandpass", f: 4000, vol: 0.08 });
        break;
      case "drawer":
        noise(sfx, t, 0.5, { type: "bandpass", f: 600, f2: 900, q: 2, vol: 0.18, attack: 0.04 });
        creak(t, 0.45, 200, 0.05);
        thud(t + 0.5, 0.2, 160);
        break;
      case "painting":
        creak(t, 0.7, 260, 0.08);
        break;
      case "barrel":
        thud(t, 0.35, 110);
        noise(sfx, t + 0.05, 0.4, { type: "bandpass", f: 400, q: 1.5, vol: 0.1 });
        break;
      case "vase":
        for (let i = 0; i < 3; i++) tone(sfx, t + i * 0.09, 1800 + i * 450, 0.25, { vol: 0.05 });
        break;
      case "globe":
        noise(sfx, t, 1.2, { type: "bandpass", f: 300, f2: 1400, q: 3, vol: 0.1, attack: 0.1 });
        break;
      case "empty":
        noise(sfx, t, 0.6, { type: "lowpass", f: 900, f2: 300, vol: 0.06, attack: 0.1 }); // a puff of dust
        break;
      case "found":
        noise(sfx, t, 0.4, { type: "bandpass", f: 3200, q: 0.7, vol: 0.12, attack: 0.03 }); // parchment
        [74, 77, 81, 86].forEach((n, i) => tone(sfx, t + 0.2 + i * 0.12, NOTE(n), 1.2, { vol: 0.07 }));
        break;
      case "wrong":
        tone(sfx, t, 150, 0.45, { type: "sawtooth", vol: 0.06, to: 90 });
        noise(sfx, t, 0.08, { type: "bandpass", f: 2500, q: 4, vol: 0.12 }); // lock rattles
        noise(sfx, t + 0.1, 0.08, { type: "bandpass", f: 2300, q: 4, vol: 0.1 });
        break;
      case "unlock":
        for (let i = 0; i < 3; i++) noise(sfx, t + i * 0.12, 0.04, { type: "bandpass", f: 3500 - i * 300, q: 6, vol: 0.25 });
        tone(sfx, t + 0.4, 2093, 0.6, { vol: 0.05 });
        creak(t + 0.55, 0.9, 170, 0.07);
        [62, 69, 74, 78].forEach((n, i) => tone(sfx, t + 0.6 + i * 0.1, NOTE(n), 1.5, { vol: 0.06 }));
        break;
      case "key":
        for (let i = 0; i < 6; i++) tone(sfx, t + i * 0.05 + Math.random() * 0.03, 2600 + Math.random() * 2400, 0.3, { vol: 0.04 });
        break;
      case "door":
        noise(sfx, t, 0.06, { type: "bandpass", f: 2000, q: 5, vol: 0.25 }); // latch
        creak(t + 0.1, 1.6, 120, 0.11);
        noise(sfx, t + 0.1, 1.8, { type: "lowpass", f: 300, vol: 0.08, attack: 0.4, brown: true });
        break;
      case "win":
        [62, 66, 69, 74, 78, 81, 86].forEach((n, i) => {
          tone(sfx, t + i * 0.13, NOTE(n), 1.4, { vol: 0.07 });
          tone(sfx, t + i * 0.13, NOTE(n) * 2, 0.6, { vol: 0.015 });
        });
        break;
    }
  };

  const fade = (g: GainNode, v: number, s = 1.5) => {
    g.gain.cancelScheduledValues(now());
    g.gain.setValueAtTime(g.gain.value, now());
    g.gain.linearRampToValueAtTime(v, now() + s);
  };

  return {
    resume() {
      if (ac.state === "suspended") ac.resume().catch(() => {});
      startAmbience();
      if (musicOn) fade(music, 0.8, 3);
    },
    play,
    setMusic(on) {
      musicOn = on;
      fade(music, on ? 0.8 : 0, 1);
    },
    setMuted(m) {
      fade(master, m ? 0 : 0.9, 0.3);
    },
    setTension(on) {
      tension = on;
    },
    dispose() {
      timers.forEach(clearTimeout);
      timers = [];
      for (const n of ambNodes) {
        try {
          (n as AudioScheduledSourceNode).stop();
        } catch {
          /* already stopped */
        }
      }
      ac.close().catch(() => {});
    },
  };
}
