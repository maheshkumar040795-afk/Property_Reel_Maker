/* ======================= MUSIC + SOUND EFFECTS (made in the browser, royalty free) ======================= */
const MOODS = {
  warm: { name: 'Warm', bpm: 100, ch: [[48, 60, 64, 67], [43, 59, 62, 67], [45, 60, 64, 69], [41, 57, 60, 65]], kick: 'x.......x.......', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: 'x.......x.....x.', arp: '0.1.2.3.2.1.3.2.', pad: .75, pluck: .8, hatG: .5 },
  luxury: { name: 'Luxury', bpm: 84, ch: [[41, 57, 60, 64], [40, 55, 59, 62], [38, 53, 57, 60], [48, 55, 59, 64]], kick: 'x.........x.....', clap: '............x...', hat: '..x...x...x...x.', bass: 'x.........x.....', arp: '0..1..2..3..2.1.', pad: 1, pluck: 1, hatG: .3 },
  upbeat: { name: 'Upbeat', bpm: 116, ch: [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]], kick: 'x...x...x...x...', clap: '....x.......x...', hat: '..x...x...x...x.', bass: 'x.x...x.x.x...x.', arp: '3..2..1.3..2.1..', pad: .55, pluck: 1, hatG: .9 },
  cinematic: { name: 'Cinematic', bpm: 90, ch: [[45, 57, 60, 64], [41, 53, 57, 60], [48, 55, 60, 64], [43, 55, 59, 62]], kick: 'x.........x.x...', clap: '........x.......', hat: '................', bass: 'x.x.x.x.x.x.x.x.', arp: '0...2...1...3...', pad: 1.15, pluck: .7, hatG: 0 }
};
const curMood = () => MOODS[state.music.mood] ? state.music.mood : (FX_STYLES[FX().style] || FX_STYLES.cinematic).mood;
const beatLen = () => FX().beat && state.music.mode === 'builtin' ? 60 / MOODS[curMood()].bpm : 0;
const TBL = 4096, _tbl = {};
function wave(name, harm) { if (_tbl[name]) return _tbl[name]; const t = new Float32Array(TBL + 1); let pk = 0; for (let i = 0; i <= TBL; i++) { let v = 0; harm.forEach((a, h) => v += a * Math.sin(2 * Math.PI * (h + 1) * i / TBL)); t[i] = v; pk = Math.max(pk, Math.abs(v)); } for (let i = 0; i <= TBL; i++) t[i] /= pk; return _tbl[name] = t; }
function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function reverb(L, R, wet, len) {   // small Schroeder reverb
  const mono = new Float32Array(len); for (let i = 0; i < len; i++) mono[i] = (L[i] + R[i]) * .5;
  [[L, [1687, 1931, 2203, 2503]], [R, [1753, 2011, 2269, 2591]]].forEach(([out, ds]) => {
    const sum = new Float32Array(len); ds.forEach(d => { const b = new Float32Array(d); let j = 0, lp = 0; for (let i = 0; i < len; i++) { const y = b[j]; lp = y * .65 + lp * .35; b[j] = mono[i] + lp * .8; sum[i] += y * .25; if (++j === d) j = 0; } });
    for (const d of [241, 83]) { const b = new Float32Array(d); let j = 0; for (let i = 0; i < len; i++) { const x = sum[i], y = b[j] - .6 * x; b[j] = x + .6 * y; sum[i] = y; if (++j === d) j = 0; } }
    for (let i = 0; i < len; i++) out[i] += sum[i] * wet; });
}
/* drums enter at dropAt (the price reveal) */
function synthMusic(dur, dropAt, mood) {
  const M = MOODS[mood] || MOODS.warm, n = Math.ceil(dur * SR), mk = () => new Float32Array(n), mL = mk(), mR = mk(), dL = mk(), dR = mk(), duck = mk().fill(1), rnd = rng(77);
  const s16 = 60 / M.bpm / 4, bar = s16 * 16, hz = m => 440 * Math.pow(2, (m - 69) / 12), end = dur - 1.0, bars = Math.ceil(dur / bar), drop = Math.round(dropAt / (s16 * 4)) * s16 * 4;
  const wP = wave('pad', [1, .5, .33, .2, .12, .08]), wK = wave('key', [1, .45, .22, .14, .05, .04]), wS = wave('sin', [1]), wB = wave('bass', [1, .5, .18, .06]);
  const note = (t, f, w, g, pan, att, dec, hold) => { const s0 = Math.floor(t * SR), len = Math.floor((hold + dec) * SR), st = f * TBL / SR; let ph = rnd() * TBL * (att > .05 ? 1 : 0); const gl = g * Math.cos((pan + 1) * Math.PI / 4), gr = g * Math.sin((pan + 1) * Math.PI / 4), A = att * SR, HH = hold * SR, k5 = 5 / (dec * SR);
    for (let k = 0; k < len && s0 + k < n; k++) { const e = (k < A ? k / A : 1) * (k > HH ? Math.exp(-(k - HH) * k5) : 1), v = w[ph | 0] * e; mL[s0 + k] += v * gl; mR[s0 + k] += v * gr; ph += st; if (ph >= TBL) ph -= TBL; } };
  for (let b = 0; b < bars; b++) {
    const t0 = b * bar, c = M.ch[b % 4]; if (t0 >= end) break;
    c.slice(1).forEach((m, i) => { for (const [d, p] of [[-.07, -.7], [.07, .7]]) note(t0, hz(m + d), wP, .042 * M.pad, p * (.5 + i * .2), .35, .9, bar - .25); });
    for (let s = 0; s < 16; s++) { const t = t0 + s * s16; if (t >= end) break; const inDrop = t >= drop - .01;
      if (M.arp[s] !== '.') { const m = c[(+M.arp[s]) % 4 || 1] + 12, v = .085 * M.pluck * (.8 + .3 * rnd()); note(t, hz(m), wK, v, s % 4 < 2 ? -.35 : .35, .003, .9, .02); if (b % 4 === 3 && s > 8) note(t, hz(m + 12), wS, v * .35, .1, .003, .6, .01); }
      if (M.bass[s] === 'x' && (inDrop || s === 0)) note(t, hz(c[0] - (c[0] > 44 ? 12 : 0)), wB, inDrop ? .20 : .11, 0, .006, .35, mood === 'upbeat' ? .12 : mood === 'cinematic' ? .1 : .4);
      if (!inDrop) continue; const s0 = Math.floor(t * SR);
      if (M.kick[s] === 'x') { let ph = 0; const lo = mood === 'cinematic' ? 38 : 48, dk = mood === 'cinematic' ? 5 : 8; for (let k = 0; k < SR * .5 && s0 + k < n; k++) { const x = k / SR; ph += 2 * Math.PI * (lo + 110 * Math.exp(-x * 34)) / SR; const v = .5 * Math.exp(-x * dk) * Math.sin(ph) + (k < 180 ? .08 * (rnd() * 2 - 1) : 0); dL[s0 + k] += v; dR[s0 + k] += v; const q = 1 - .45 * Math.exp(-x * 9); if (duck[s0 + k] > q) duck[s0 + k] = q; } }
      if (M.clap[s] === 'x') { let lp = 0; for (let k = 0; k < SR * .22 && s0 + k < n; k++) { const x = k / SR, z = rnd() * 2 - 1; lp += (z - lp) * .18; const bst = x < .03 ? (Math.floor(x / .01) + x % .01 < 3 ? Math.exp(-(x % .01) * 260) : 0) : Math.exp(-(x - .03) * 26), v = (z - lp) * .13 * bst; dL[s0 + k] += v; dR[Math.min(n - 1, s0 + k + 140)] += v; mL[s0 + k] += v * .3; } }
      if (M.hat[s] === 'x' && M.hatG) { let pz = 0; const g = .055 * M.hatG * (.7 + .5 * rnd()); for (let k = 0; k < SR * .06 && s0 + k < n; k++) { const z = rnd() * 2 - 1, v = (z - pz) * g * Math.exp(-k / SR * 70); pz = z; dL[s0 + k] += v * .7; dR[s0 + k] += v; } } }
  }
  if (drop > 1.2) { const a = Math.floor((drop - 1.2) * SR), m = Math.floor(1.2 * SR); let lp = 0; for (let k = 0; k < m && a + k < n; k++) { const q = k / m, z = rnd() * 2 - 1; lp += (z - lp) * (.02 + .3 * q * q); const v = lp * .16 * q * q; mL[a + k] += v; mR[a + k] += v * .9; } }   // riser
  M.ch[0].forEach(m => note(Math.max(0, end), hz(m), wK, .07, 0, .003, .9, .1));
  for (let i = 0; i < n; i++) { mL[i] *= duck[i]; mR[i] *= duck[i]; }
  reverb(mL, mR, .55, n);
  let pk = 0; for (let i = 0; i < n; i++) { mL[i] = Math.tanh((mL[i] + dL[i]) * 1.2); mR[i] = Math.tanh((mR[i] + dR[i]) * 1.2); pk = Math.max(pk, Math.abs(mL[i]), Math.abs(mR[i])); }
  const g = .82 / (pk || 1); for (let i = 0; i < n; i++) { mL[i] *= g; mR[i] *= g; }
  return [mL, mR];
}
function synthSfx(kind) {
  const len = { whoosh: .7, air: 1.1, hit: .9, shine: 1.4, tick: .16 }[kind], n = Math.floor(len * SR), L = new Float32Array(n), R = new Float32Array(n), rnd = rng(kind.length * 31); let a = 0, b = 0, c = 0, d = 0, ph = 0;
  for (let i = 0; i < n; i++) { const x = i / n, t = i / SR;
    if (kind === 'whoosh' || kind === 'air') { const env = Math.pow(Math.sin(Math.PI * Math.pow(x, .8)), 2.2), f = kind === 'air' ? .02 + .07 * env : .03 + .30 * env, z = rnd() * 2 - 1, z2 = rnd() * 2 - 1; a += (z - a) * f; b += (a - b) * f; c += (z2 - c) * f; d += (c - d) * f; const g = env * (kind === 'air' ? 2.6 : 1.5), pan = x; L[i] = (b * (1 - pan * .7) + d * .3) * g; R[i] = (b * (.3 + pan * .7) + d * .3) * g; }
    else if (kind === 'hit') { ph += 2 * Math.PI * (36 + 90 * Math.exp(-t * 26)) / SR; L[i] = R[i] = Math.sin(ph) * Math.exp(-t * 5) * .8; }
    else if (kind === 'shine') { [1568, 2093, 2637, 3136].forEach((f, k) => { const u = t - k * .055; if (u > 0) { const v = Math.sin(2 * Math.PI * f * u) * Math.exp(-u * 5.5) * .12 * Math.min(1, u * 400); L[i] += v * (1 - k * .2); R[i] += v * (.4 + k * .2); } }); L[i] *= Math.min(1, (len - t) * 8); R[i] *= Math.min(1, (len - t) * 8); }
    else { a = rnd() * 2 - 1; const v = (a - b) * .4 * Math.exp(-t * 60) + Math.sin(2 * Math.PI * 180 * t) * Math.exp(-t * 40) * .5; b = a; L[i] = R[i] = v; } }
  return [L, R];
}
/* loudness of the parts that are not silent */
function speechLevel(buf) { const d = buf.getChannelData(0), w = Math.floor(buf.sampleRate * .05), e = []; for (let i = 0; i + w < d.length; i += w) { let s = 0; for (let k = 0; k < w; k++) s += d[i + k] * d[i + k]; e.push(s / w); } if (!e.length) return .1; const mx = Math.max(...e), v = e.filter(x => x > mx * .02); return Math.sqrt(v.reduce((a, b) => a + b, 0) / v.length) || .1; }
async function buildAudio(TL) {
  const dur = TL.total, len = Math.ceil(dur * SR), hasVoice = TL.scenes.some(s => state.voices[s.key]), sfx = FX().sfx, mode = state.music.mode;
  if (mode === 'none' && !hasVoice && !sfx) return null;
  const oc = new OfflineAudioContext(2, len, SR), out = oc.createDynamicsCompressor(); out.threshold.value = -5; out.knee.value = 4; out.ratio.value = 12; out.attack.value = .002; out.release.value = .12; out.connect(oc.destination);
  const put = ([l, r]) => { const b = oc.createBuffer(2, l.length, SR); b.copyToChannel(l, 0); b.copyToChannel(r, 1); return b; };
  if (mode !== 'none') {
    const buf = mode === 'builtin' ? put(synthMusic(dur, (TL.scenes.find(x => x.type === 'price') || { start: 2.8 }).start, curMood())) : state.music.buffer;
    if (buf) {
      const src = oc.createBufferSource(); src.buffer = buf; src.loop = mode === 'upload';
      const g = oc.createGain(), base = state.music.vol * .8, low = base * .28;
      g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(base, .25);
      for (const s of TL.scenes) { const v = state.voices[s.key]; if (!v) continue; const a = s.vStart, b = s.vEnd;
        g.gain.setValueAtTime(base, Math.max(.26, a - .3)); g.gain.linearRampToValueAtTime(low, Math.max(.28, a)); g.gain.setValueAtTime(low, b); g.gain.linearRampToValueAtTime(base, b + .4); }
      const f = oc.createGain(); f.gain.setValueAtTime(1, Math.max(0, dur - 1.6)); f.gain.linearRampToValueAtTime(0, dur);
      src.connect(g).connect(f).connect(out); src.start(0);
    }
  }
  if (hasVoice) {   // clean the voice: remove rumble, even out, add clarity, same loudness in every line
    const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 85; const pr = oc.createBiquadFilter(); pr.type = 'peaking'; pr.frequency.value = 3200; pr.Q.value = .8; pr.gain.value = 2.5;
    const cp = oc.createDynamicsCompressor(); cp.threshold.value = -22; cp.ratio.value = 3; cp.attack.value = .006; cp.release.value = .18; hp.connect(pr).connect(cp).connect(out);
    for (const s of TL.scenes) { const v = state.voices[s.key]; if (!v) continue; const src = oc.createBufferSource(), g = oc.createGain(); src.buffer = v; g.gain.value = clamp(.14 / speechLevel(v), .3, 6); src.connect(g).connect(hp); src.start(s.vStart); }
  }
  if (sfx) {
    const cache = {}, play = (k, t, vol) => { const src = oc.createBufferSource(), g = oc.createGain(); src.buffer = cache[k] || (cache[k] = put(synthSfx(k))); g.gain.value = vol * (hasVoice ? .7 : 1); src.connect(g).connect(out); src.start(Math.max(0, t)); };
    TL.scenes.forEach((s, i) => {
      if (i) { const tr = TR[transOf(i, TL)]; if (tr[3]) play(tr[3], s.start + tr[2] * .5 - (tr[3] === 'air' ? .5 : .32), tr[3] === 'air' ? .5 : .55); }
      if (s.type === 'price') { play('hit', s.start + .5, .45); play('shine', s.start + 1.05, .5); }
      if (s.type === 'hook') for (let k = 0; k < s.cuts; k++) play(k ? 'tick' : 'hit', s.start + k * s.cut, k ? .6 : .5);
    });
  }
  return await oc.startRendering();
}
