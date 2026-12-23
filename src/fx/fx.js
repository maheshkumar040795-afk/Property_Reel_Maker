/* ======================= EFFECTS ENGINE =======================
   Photo grading, 3D camera and transitions run on the GPU (WebGL2).
   Everything falls back to plain canvas drawing if WebGL2 is missing. */
const FX_OPT = {
  look: { natural: 'Natural', warm: 'Warm home', cinematic: 'Cinematic', airy: 'Bright & airy', vivid: 'Vivid', none: 'Original colours' },
  motion: { depth: '3D depth', smooth: 'Smooth zoom & pan', ramp: 'Fast start, slow finish', none: 'Still' },
  trans: { cinematic: 'Cinematic', luxury: 'Luxury', dynamic: 'Fast & dynamic', smooth: 'Soft fade', mix: 'Mix of everything' },
  overlay: { leak: 'Light leaks', dust: 'Gold dust', bokeh: 'Soft bokeh', none: 'None' },
  textAnim: { rise: 'Word by word', pop: 'Pop', slide: 'Slide in', fade: 'Fade' }
};
const FX_STYLES = {
  cinematic: { name: 'Cinematic', icon: '🎬', note: '3D camera, film colours', look: 'cinematic', motion: 'depth', trans: 'cinematic', overlay: 'leak', textAnim: 'rise', hook: false, sfx: true, beat: true, countUp: true, mood: 'cinematic' },
  luxury: { name: 'Luxury', icon: '✨', note: 'Gold dust, warm tones', look: 'warm', motion: 'depth', trans: 'luxury', overlay: 'dust', textAnim: 'rise', hook: false, sfx: true, beat: true, countUp: true, mood: 'luxury' },
  energetic: { name: 'Energetic', icon: '⚡', note: 'Whip pans, fast opening', look: 'vivid', motion: 'ramp', trans: 'dynamic', overlay: 'none', textAnim: 'pop', hook: true, sfx: true, beat: true, countUp: true, mood: 'upbeat' },
  clean: { name: 'Clean', icon: '🤍', note: 'Simple and calm', look: 'natural', motion: 'smooth', trans: 'smooth', overlay: 'none', textAnim: 'fade', hook: false, sfx: false, beat: true, countUp: false, mood: 'warm' }
};
const FX_KEYS = ['look', 'motion', 'trans', 'overlay', 'textAnim', 'hook', 'sfx', 'beat', 'countUp'];
function fxFrom(style) { const s = FX_STYLES[style], o = { style }; FX_KEYS.forEach(k => o[k] = s[k]); return o; }
const FX = () => state.fx;
const QUALITY = {
  small: { name: 'Small file', fps: 30, bitrate: 6e6 },
  high: { name: 'High quality', fps: 30, bitrate: 14e6 },
  ultra: { name: 'Ultra smooth 60 fps', fps: 60, bitrate: 22e6 }
};
const hsh = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7 + 7.3) * 43758.5453; return x - Math.floor(x); };

/* --- WebGL helper --- */
const VS = `#version 300 es
in vec2 a; out vec2 v; void main(){ v = vec2(a.x*.5+.5, .5-a.y*.5); gl_Position = vec4(a,0.,1.); }`;
function mkGL(w, h) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true }); if (!gl) return null;
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const o = { cv, gl, lost: false };
  cv.addEventListener('webglcontextlost', () => { o.lost = true; });
  o.prog = fs => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; in vec2 v; out vec4 o;\n' + fs]]) { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(sh)); gl.attachShader(p, sh); }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
    const loc = {}; p.u = n => n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n)); return p;
  };
  o.tex = (src, mip) => { const t = gl.createTexture(); o.put(t, src, mip); return t; };
  o.put = (t, src, mip) => {
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  };
  o.use = (p, texs, w2, h2) => { gl.viewport(0, 0, w2, h2); gl.useProgram(p); Object.entries(texs).forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u(n), i); }); gl.activeTexture(gl.TEXTURE0); };
  o.draw = () => { gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  return o;
}
const _gl = {};
function getGL(kind) {   // 'grade' = photo/video colours, 'stage' = camera + transitions
  let g = _gl[kind]; if (g && !g.lost) return g; if (g === null) return null;
  try { g = mkGL(kind === 'stage' ? W : 16, kind === 'stage' ? H : 16); if (g) { if (kind === 'stage') { g.depth = g.prog(FS_DEPTH); g.trans = g.prog(FS_TRANS); g.cache = new Map(); } else g.grade = g.prog(FS_GRADE); } }
  catch (e) { console.warn('Effects engine off:', e.message); g = null; }
  return _gl[kind] = g;
}

/* --- 1. colour: auto-enhance + look --- */
const FS_GRADE = `
uniform sampler2D T, B; uniform vec2 px; uniform vec3 gain, shT, hiT; uniform float lo, hi, gam, con, sat, vib, clar, sharp, lift, fade;
float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
vec3 lev(vec3 c){ return pow(clamp((c-lo)/(hi-lo),0.,1.)*gain, vec3(gam)); }
void main(){
  vec3 s = texture(T,v).rgb;
  vec3 n = (texture(T,v+vec2(px.x,0.)).rgb+texture(T,v-vec2(px.x,0.)).rgb+texture(T,v+vec2(0.,px.y)).rgb+texture(T,v-vec2(0.,px.y)).rgb)*.25;
  float d = lum(s)-lum(n); s += clamp(d*sharp, -.09, .09)*smoothstep(.004,.02,abs(d));
  vec2 q = vec2(1./64.); vec3 b = (texture(B,v).rgb*2.+texture(B,v+q).rgb+texture(B,v-q).rgb+texture(B,v+vec2(q.x,-q.y)).rgb+texture(B,v+vec2(-q.x,q.y)).rgb)/6.;
  vec3 c = lev(s); float L = lum(c), Lb = lum(lev(b));
  c *= 1. + lift*(1.-smoothstep(.05,.55,Lb))*(1.-smoothstep(.3,.9,L));
  c += (L-Lb)*clar*(1.-pow(abs(2.*L-1.),2.));
  c = clamp(c,0.,1.); c = mix(c, c*c*(3.-2.*c), con); L = lum(c);
  c += shT*(1.-L)*(1.-L) + hiT*L*L*(1.-smoothstep(.9,1.,L)*.6);
  float mx = max(c.r,max(c.g,c.b)), mn = min(c.r,min(c.g,c.b));
  c = mix(vec3(lum(c)), c, sat + vib*(1.-clamp((mx-mn)*1.6,0.,1.)));
  o = vec4(clamp(c*(1.-fade)+fade*.45,0.,1.),1.);
}`;
const LOOKS = {
  none: null,
  natural: { con: .10, sat: 1.03, vib: .10, shT: [0, 0, 0], hiT: [0, 0, 0], fade: 0, g: 1 },
  warm: { con: .16, sat: 1.04, vib: .12, shT: [.012, .002, -.012], hiT: [.045, .016, -.045], fade: .01, g: .97 },
  cinematic: { con: .20, sat: .98, vib: .10, shT: [-.022, .004, .028], hiT: [.032, .010, -.030], fade: .02, g: 1 },
  airy: { con: .04, sat: 1.0, vib: .10, shT: [.01, .012, .02], hiT: [.012, .010, .006], fade: .045, g: .84 },
  vivid: { con: .26, sat: 1.12, vib: .24, shT: [0, 0, 0], hiT: [.01, .004, -.008], fade: 0, g: .97 }
};
function photoStats(src) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, 64, 64);
  const d = x.getImageData(0, 0, 64, 64).data, Ls = []; let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { const L = (.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]) / 255; Ls.push(L); if (L > .08 && L < .95) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } }
  Ls.sort((p, q) => p - q); const at = k => Ls[Math.floor(k * (Ls.length - 1))];
  const lo = Math.min(.10, at(.01) * .75), hi = Math.max(.80, Math.min(1, at(.99) * 1.01)), gm = Math.max(1, (r + g + b) / 3);
  const wb = [r, g, b].map(v => n ? clamp(1 + (gm / Math.max(1, v) - 1) * .3, .92, 1.08) : 1);
  let mean = 0; Ls.forEach(L => mean += clamp((L - lo) / (hi - lo))); mean = clamp(mean / Ls.length, .05, .95);
  return { lo, hi, wb, gam: clamp(1 + (Math.log(.48) / Math.log(mean) - 1) * .55, .62, 1.12), dark: clamp((.5 - mean) * 2.4) };
}
function softCopy(src) { const a = document.createElement('canvas'); a.width = a.height = 24; const x = a.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, 24, 24); const b = document.createElement('canvas'); b.width = b.height = 64; const y = b.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(a, 0, 0, 64, 64); return b; }
/* returns a canvas with the graded picture (valid until the next call) or null = use original */
function gradeTo(src, w, h, st, soft) {
  const lk = LOOKS[FX().look], en = FX().enhance; if (!lk && !en) return null;
  const G = getGL('grade'); if (!G) return null; const gl = G.gl, p = G.grade, k = lk || { con: 0, sat: 1, vib: 0, shT: [0, 0, 0], hiT: [0, 0, 0], fade: 0, g: 1 };
  if (Math.max(w, h) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) return null;
  if (G.cv.width !== w || G.cv.height !== h) { G.cv.width = w; G.cv.height = h; }
  if (!G.tA) { G.tA = gl.createTexture(); G.tB = gl.createTexture(); }
  G.put(G.tA, src); G.put(G.tB, soft);
  G.use(p, { T: G.tA, B: G.tB }, w, h); const f = (n, x) => gl.uniform1f(p.u(n), x), f3 = (n, x) => gl.uniform3f(p.u(n), ...x);
  gl.uniform2f(p.u('px'), 1 / w, 1 / h);
  f('lo', en ? st.lo : 0); f('hi', en ? st.hi : 1); f3('gain', en ? st.wb : [1, 1, 1]); f('gam', (en ? st.gam : 1) * k.g);
  f('clar', en ? .22 : 0); f('sharp', en ? .9 : 0); f('lift', en ? .10 + .45 * st.dark : 0);
  f('con', k.con); f('sat', k.sat); f('vib', k.vib + (en ? .05 : 0)); f3('shT', k.shT); f3('hiT', k.hiT); f('fade', k.fade); G.draw();
  return G.cv;
}
/* photos are graded once; clips are graded frame by frame */
function bakePhoto(ph) {
  if (ph.kind === 'video') { ph.blur = makeBlur(mediaSrc(ph), ph.w, ph.h); return; }
  const c = document.createElement('canvas'); c.width = ph.w; c.height = ph.h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(ph.img, 0, 0, ph.w, ph.h);
  if (!ph.st) { ph.st = photoStats(c); ph.soft = softCopy(c); }
  const g = gradeTo(c, ph.w, ph.h, ph.st, ph.soft); if (g) x.drawImage(g, 0, 0);
  ph.src = c; ph.blur = makeBlur(c, ph.w, ph.h);
}
function mediaSrc(ph) {
  if (ph.kind !== 'video') return ph.src;
  if (!ph.st) { ph.st = photoStats(ph.el); ph.soft = softCopy(ph.el); }
  try { return gradeTo(ph.el, ph.w, ph.h, ph.st, ph.soft) || ph.el; } catch (e) { return ph.el; }
}

/* --- 2. camera --- */
const FS_DEPTH = `
uniform sampler2D T; uniform vec4 crop; uniform vec2 vp; uniform float k, sx, asp;
void main(){ vec2 d = v-vp; float r = length(d*vec2(asp,1.)); float n = smoothstep(.02,.95,r);
  vec2 p = vp + d/(1.+k*n); p.x += sx*(n-.4); o = vec4(texture(T, crop.xy + p*crop.zw, -.6).rgb, 1.); }`;
const MOVES = { auto: 'Camera: Auto', depth: '3D depth', in: 'Zoom in', out: 'Zoom out', left: 'Move left', right: 'Move right', up: 'Move up', down: 'Move down', none: 'Still' };
function pickMove(ph, alt, overX, overY) {
  if (ph.move && ph.move !== 'auto') return ph.move;
  const m = FX().motion; if (m === 'none') return 'none';
  if (overX > .25) return alt ? 'left' : 'right';
  if (overY > .35) return alt ? 'down' : 'up';
  if (m === 'depth') return 'depth';
  return alt ? 'out' : 'in';
}
/* draws ph so that it covers the box, with camera movement; never shows an empty edge */
function camDraw(ctx, ph, x, y, w, h, p, alt) {
  const vid = ph.kind === 'video', ramp = FX().motion === 'ramp'; p = clamp(p); p = ramp ? p * .4 + ease(p) * .6 : p * .8 + ease(p) * .2;
  const s0 = Math.max(w / ph.w, h / ph.h), ox = ph.w * s0 / w - 1, oy = ph.h * s0 / h - 1, mv = vid ? (FX().motion === 'none' ? 'none' : 'vid') : pickMove(ph, alt, ox, oy);
  const dir = alt ? -1 : 1; let z = 1, cx = 0, cy = 0, k = 0, sx = 0;
  if (mv === 'vid') z = 1.01 + .04 * p;
  else if (mv === 'in') z = 1.02 + (ramp ? .2 : .13) * p;
  else if (mv === 'out') z = 1.02 + (ramp ? .2 : .13) * (1 - p);
  else if (mv === 'depth') { const q = alt ? 1 - p : p; z = 1.05 + .07 * q; k = .12 * q; sx = dir * (p - .5) * .045; }
  else if (mv !== 'none') z = 1.10;
  let dw = ph.w * s0 * z, dh = ph.h * s0 * z; const hx = (dw - w) / 2, hy = (dh - h) / 2;
  if (mv === 'left' || mv === 'right') cx = (mv === 'right' ? 1 : -1) * (p - .5) * 2 * Math.min(hx * .94, w * .30);
  if (mv === 'up' || mv === 'down') cy = (mv === 'up' ? 1 : -1) * (p - .5) * 2 * Math.min(hy * .94, h * .15);
  const sxp = hx + cx, syp = hy + cy;           // offset of the box inside the scaled picture
  if (mv === 'depth') {
    const G = getGL('stage');
    if (G && w <= W && h <= H) {
      const gl = G.gl, src = ph.src, pr = G.depth; let t = G.cache.get(src);
      if (!t) { t = G.tex(src, true); G.cache.set(src, t); if (G.cache.size > 3) { const f = G.cache.keys().next().value; gl.deleteTexture(G.cache.get(f)); G.cache.delete(f); } }
      else { G.cache.delete(src); G.cache.set(src, t); }
      const vw = Math.round(w), vh = Math.round(h); G.use(pr, { T: t }, vw, vh);
      gl.uniform4f(pr.u('crop'), sxp / dw, syp / dh, w / dw, h / dh); gl.uniform2f(pr.u('vp'), .5, .45); gl.uniform1f(pr.u('k'), k); gl.uniform1f(pr.u('sx'), sx); gl.uniform1f(pr.u('asp'), w / h); G.draw();
      ctx.drawImage(G.cv, 0, H - vh, vw, vh, x, y, w, h); return;
    }
    const zz = 1.02 + .12 * (alt ? 1 - p : p); dw = ph.w * s0 * zz; dh = ph.h * s0 * zz; ctx.drawImage(mediaSrc(ph), x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); return;
  }
  ctx.drawImage(mediaSrc(ph), x - sxp, y - syp, dw, dh);
}

/* --- 3. light overlays (drawn over the photo, under the text) --- */
let _T = 0, _dot = null, _vig = null;
function dot() { if (_dot) return _dot; _dot = {}; for (const [k, c] of [['gold', '255,214,130'], ['warm', '255,140,60'], ['rose', '255,90,80'], ['white', '255,255,255']]) { const s = document.createElement('canvas'); s.width = s.height = 128; const g = s.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, `rgba(${c},1)`); r.addColorStop(.35, `rgba(${c},.45)`); r.addColorStop(1, `rgba(${c},0)`); g.fillStyle = r; g.fillRect(0, 0, 128, 128); _dot[k] = s; }
  const s = document.createElement('canvas'); s.width = s.height = 128; const g = s.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 62); r.addColorStop(0, 'rgba(255,226,170,.45)'); r.addColorStop(.86, 'rgba(255,226,170,.6)'); r.addColorStop(.93, 'rgba(255,240,205,.8)'); r.addColorStop(1, 'rgba(255,226,170,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); _dot.ring = s; return _dot; }
function ambient(ctx) {
  const o = FX().overlay, t = _T, S = dot(); 
  if (['cinematic', 'warm', 'vivid'].includes(FX().look)) {
    if (!_vig) { _vig = document.createElement('canvas'); _vig.width = 270; _vig.height = 480; const g = _vig.getContext('2d'); g.scale(1, 480 / 270); const r = g.createRadialGradient(135, 135, 70, 135, 135, 195); r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(0,0,0,.30)'); g.fillStyle = r; g.fillRect(0, 0, 270, 270); }
    ctx.drawImage(_vig, 0, 0, W, H);
  }
  if (o === 'none') return;
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  const blob = (s, x, y, r, a) => { if (a <= 0) return; ctx.globalAlpha = Math.min(1, a); ctx.drawImage(s, x - r, y - r, r * 2, r * 2); };
  if (o === 'leak') {
    const a = .5 + .5 * Math.sin(t * .9), b = .5 + .5 * Math.sin(t * .63 + 2);
    blob(S.warm, W * (1.02 + .1 * Math.sin(t * .5)), H * (.22 + .1 * Math.sin(t * .37)), 620, .16 + .26 * a);
    blob(S.rose, W * (-.04 + .08 * Math.sin(t * .43)), H * (.62 + .1 * Math.cos(t * .3)), 520, .08 + .2 * b);
    blob(S.gold, W * (.8 + .25 * Math.sin(t * .31 + 1)), -60, 460, .1 + .18 * b);
  } else if (o === 'dust') {
    for (let i = 0; i < 46; i++) { const r = 4 + 11 * hsh(i, 1) ** 3, v = 30 + 70 * hsh(i, 2), x = W * hsh(i, 3) + 40 * Math.sin(t * (.4 + hsh(i, 4)) + i), y = H + 40 - ((hsh(i, 5) * (H + 80) + t * v) % (H + 80)); blob(S.gold, x, y, r * 1.8, .25 + .75 * Math.pow(.5 + .5 * Math.sin(t * (1.5 + 2 * hsh(i, 6)) + i * 2), 2)); }
    blob(S.gold, W * .9, H * .1, 520, .12 + .06 * Math.sin(t));
  } else if (o === 'bokeh') for (let i = 0; i < 13; i++) { const r = 40 + 85 * hsh(i, 1), x = W * hsh(i, 2) + 60 * Math.sin(t * .3 + i), y = H - ((hsh(i, 3) * (H + 300) + t * (14 + 24 * hsh(i, 4))) % (H + 300)) + 150; blob(S.ring, x, y, r, .10 + .14 * (.5 + .5 * Math.sin(t * .8 + i * 1.7))); }
  ctx.restore();
}

/* --- 4. text --- */
/* counts the first number of a price up from zero: "₹ 48 Lakhs" */
function countUp(s, lt, start) {
  if (!FX().countUp) return s; const e = ease((lt - start) / 1.0); if (e >= 1) return s;
  return String(s).replace(/\d[\d,]*(\.\d+)?/, m => { const dec = (m.split('.')[1] || '').length, n = parseFloat(m.replace(/,/g, '')) * e; return m.includes(',') ? n.toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : n.toFixed(dec); });
}
/* draws lines word by word; a is the eased 0..1 value from an() */
function animLines(ctx, L, x, y, size, a, o) {
  const mode = FX().textAnim, lh = o.serif === 'display' ? 1.0 : o.serif ? 1.18 : 1.12; if (a <= 0) return y + L.length * size * lh;
  if (a >= .9999 || mode === 'fade') return lines(ctx, L, x, y + (1 - a) * (o.dy || 50), size, { ...o, alpha: a });
  const q = 1 - Math.cbrt(1 - a), rows = L.map(l => l.split(' ')), N = rows.reduce((n, r) => n + r.length, 0); let i = 0;
  setFont(ctx, o.w, size, o.serif); const m = rows.map((r, j) => { let pre = ''; return r.map(w => { const at = ctx.measureText(pre).width; pre += w + ' '; return [w, at, ctx.measureText(w).width]; }); }), wd = L.map(l => ctx.measureText(l).width);
  m.forEach((r, j) => { const ly = y + j * size * lh, x0 = o.align === 'center' ? x - wd[j] / 2 : x;
    r.forEach(([w, at, ww]) => { const k = clamp((q - i++ / N * .55) / .45), e = ease(k); if (k <= 0) return; ctx.save(); const wx = x0 + at;
      if (mode === 'rise') { ctx.beginPath(); ctx.rect(wx - 24, ly - size * .25, ww + 48, size * 1.55); ctx.clip(); text(ctx, w, wx, ly + (1 - e) * size * 1.3, { ...o, align: 'left', size, alpha: Math.min(1, k * 3) }); }
      else if (mode === 'pop') { const s = .3 + .7 * easeBack(k), cx = wx + ww / 2, cy = ly + size * .6; ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy); text(ctx, w, wx, ly, { ...o, align: 'left', size, alpha: Math.min(1, k * 3) }); }
      else text(ctx, w, wx - (1 - e) * 90, ly, { ...o, align: 'left', size, alpha: e });
      ctx.restore(); }); });
  return y + L.length * size * lh;
}
/* captions: a few words at a time, the spoken word highlighted */
function wordCaption(ctx, s, k) {
  const ws = s.trim().split(/\s+/); if (!ws[0]) return; const P = PAL(), wt = ws.map(w => w.length + 2 + (/[.,!?:]$/.test(w) ? 3 : 0)), tot = wt.reduce((a, b) => a + b, 0);
  let acc = 0, cur = ws.length - 1; for (let i = 0; i < ws.length; i++) { acc += wt[i]; if (k * tot < acc) { cur = i; break; } }
  ctx.save(); const z = 52; setFont(ctx, 700, z); const gap = 20, groups = []; let g = [], gw = 0;
  ws.forEach((w, i) => { const ww = ctx.measureText(w).width; if (g.length && (gw + gap + ww > 780 || g.length >= 5)) { groups.push([g, gw]); g = []; gw = 0; } gw += (g.length ? gap : 0) + ww; g.push([w, ww, i]); }); groups.push([g, gw]);
  const [G, wid] = groups.find(([q]) => q[q.length - 1][2] >= cur), y = 1412; ctx.textBaseline = 'middle'; const f = Math.min(1, 820 / wid); ctx.translate(W / 2, y + 45); ctx.scale(f, f); let x = -wid / 2;
  G.forEach(([w, ww, i]) => { const on = i === cur; if (on) { rr(ctx, x - 14, -40, ww + 28, 80, 16); ctx.fillStyle = P.accent; ctx.fill(); ctx.fillStyle = P.main; } else { ctx.lineJoin = 'round'; ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(0,0,0,.72)'; ctx.strokeText(w, x, 3); ctx.fillStyle = '#fff'; } ctx.fillText(w, x, 3); x += ww + gap; });
  ctx.restore();
}

/* --- 5. transitions --- */
const FS_TRANS = `
uniform sampler2D A, B; uniform float p, sd; uniform int m; uniform vec3 acc; uniform vec2 dir;
const float PI = 3.14159265; const int N = 28;
float h21(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7))+sd)*43758.5453); }
float ns(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 q){ return ns(q)*.55+ns(q*2.1+3.)*.3+ns(q*4.3+9.)*.15; }
float io(float x){ x=clamp(x,0.,1.); return x<.5 ? 8.*x*x*x*x : 1.-pow(-2.*x+2.,4.)/2.; }
vec3 a(vec2 u){ return texture(A,u).rgb; } vec3 b(vec2 u){ return texture(B,u).rgb; }
vec3 pushTap(vec2 q, vec2 d){ float s = dot(q,abs(d)); bool f = dot(d,vec2(1.))>0.; return f ? (s<1. ? a(q) : b(q-d)) : (s>=0. ? a(q) : b(q-d)); }
void main(){
  float bell = sin(PI*p), j = h21(v*913.)-.5; vec3 c = vec3(0.); vec2 u = v-.5;
  if (m==0) { float e = smoothstep(0.,1.,p); c = mix(a(.5+u/(1.+.07*p)), b(.5+u/(1.07-.07*e)), e); }
  else if (m==1) { float e = io(p), w = (io(p+.02)-io(p-.02))*.9; for(int i=0;i<N;i++){ float t=(float(i)+.5+j)/float(N)-.5; c += pushTap(v+dir*(e+t*w), dir); } c/=float(N); }
  else if (m==2) { float e = io(p), za = 1.+1.4*e, zb = .45+.55*e, bl = bell*.32, f = smoothstep(.38,.62,p);
    for(int i=0;i<N;i++){ float s = 1.-bl*(float(i)+.5+j)/float(N); vec2 q=u*s; c += mix(a(.5+q/za), b(.5+q/zb), f); } c/=float(N); c += c*bell*bell*.18; }
  else if (m==3) { float e = io(p), f = smoothstep(.38,.62,p), aw = 1.4, sp = bell*.32; vec2 r=u*vec2(1.,16./9.);
    for(int i=0;i<N;i++){ float t = ((float(i)+.5+j)/float(N)-.5)*sp; float ga=e*aw+t, gb=(e-1.)*aw+t; float z=1.+.5*bell;
      vec2 qa=mat2(cos(ga),-sin(ga),sin(ga),cos(ga))*r/z*vec2(1.,9./16.), qb=mat2(cos(gb),-sin(gb),sin(gb),cos(gb))*r/z*vec2(1.,9./16.); c += mix(a(.5+qa), b(.5+qb), f); } c/=float(N); }
  else if (m==4) { float n = fbm(v*vec2(2.2,3.4))*.55+ (dir.x>0.?v.x:1.-v.x)*.45, th = p*1.5-.25, f = smoothstep(n-.16,n+.02,th), ed = smoothstep(n-.34,n-.04,th)*(1.-smoothstep(n+.02,n+.34,th));
    c = mix(a(.5+u/(1.+.05*p)), b(.5+u/(1.05-.05*p)), f); vec3 fire = mix(vec3(1.,.28,.06), vec3(1.,.86,.55), ed); c = 1.-(1.-c)*(1.-fire*ed*.7*bell); c = 1.-(1.-c)*(1.-vec3(1.,.55,.2)*bell*.22); }
  else if (m==5) { float e = p*p*(3.-2.*p), d = (dir.x>0.?v.x:1.-v.x)*.8+v.y*.2, x = e*1.5-.12 - d; vec3 bb = b(v+vec2(dir.x*.10*(1.-e),0.)), aa = a(v+vec2(dir.x*.06*e,0.))*(1.-.25*e);
    c = mix(aa, acc, smoothstep(-.002,.002,x)); c = mix(c, vec3(1.), smoothstep(-.002,.002,x-.10)); c = mix(c, acc*.75, smoothstep(-.002,.002,x-.112)); c = mix(c, bb, smoothstep(-.002,.002,x-.17)); }
  else { float n = 5., i = floor(v.x*n), sg = mod(i,2.)<.5?1.:-1., x = clamp(p*1.45-i*.1,0.,1.), e = io(x), w=(io(x+.02)-io(x-.02))*.8;
    for(int k=0;k<10;k++){ float t=(float(k)+.5+j)/10.-.5; c += pushTap(v+vec2(0.,sg)*(e+t*w), vec2(0.,sg)); } c/=10.; float ex=abs(fract(v.x*n)-.5); c *= 1.-.35*bell*smoothstep(.47,.5,ex); }
  o = vec4(c,1.);
}`;
/* name: [shader mode, direction, seconds, sound] */
const TR = { cut: [0, [1, 0], 0, ''], fade: [0, [1, 0], .6, ''], whipL: [1, [1, 0], .5, 'whoosh'], whipR: [1, [-1, 0], .5, 'whoosh'], whipU: [1, [0, 1], .5, 'whoosh'], zoom: [2, [1, 0], .55, 'whoosh'], spin: [3, [1, 0], .55, 'whoosh'], burn: [4, [1, 0], .8, 'air'], burnR: [4, [-1, 0], .8, 'air'], wipe: [5, [1, 0], .7, 'air'], wipeR: [5, [-1, 0], .7, 'air'], slices: [6, [1, 0], .65, 'whoosh'] };
const TR_SETS = { smooth: ['fade'], cinematic: ['burn', 'zoom', 'fade', 'burnR', 'whipU'], luxury: ['wipe', 'burn', 'fade', 'wipeR'], dynamic: ['whipL', 'zoom', 'slices', 'whipU', 'spin', 'whipR'], mix: ['burn', 'whipL', 'wipe', 'zoom', 'slices', 'burnR', 'spin', 'whipU', 'wipeR'] };
function transOf(i, TL) { const S = TR_SETS[FX().trans] || TR_SETS.smooth, off = Math.floor(hsh(FX().seed || 1, 3) * S.length); if (TL.scenes[i].type === 'hook') return 'cut'; if (TL.scenes[i - 1].type === 'thumb') return FX().trans === 'smooth' ? 'fade' : 'zoom'; return S[(i + off) % S.length]; }
const XF = (TL, i) => i > 0 ? TR[transOf(i, TL)][2] : 0;
let _oa = null, _ob = null;
const offs = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').imageSmoothingQuality = 'high'; return c; };
/* draws scene i-1 → i at progress p; ra/rb paint the two scenes on a given context */
function drawTransition(ctx, name, p, ra, rb, seed) {
  if (!_oa) { _oa = offs(); _ob = offs(); }
  ra(_oa.getContext('2d')); rb(_ob.getContext('2d'));
  const G = getGL('stage');
  if (G) {
    const gl = G.gl, pr = G.trans, t = TR[name]; if (!G.t1) { G.t1 = gl.createTexture(); G.t2 = gl.createTexture(); }
    G.put(G.t1, _oa); G.put(G.t2, _ob); G.use(pr, { A: G.t1, B: G.t2 }, W, H);
    gl.uniform1f(pr.u('p'), p); gl.uniform1f(pr.u('sd'), seed); gl.uniform1i(pr.u('m'), t[0]); gl.uniform2f(pr.u('dir'), ...t[1]); gl.uniform3f(pr.u('acc'), ...hexRgb(PAL().accent).map(x => x / 255)); G.draw();
    ctx.drawImage(G.cv, 0, 0); return;
  }
  const e = ease(p); ctx.save(); ctx.drawImage(_oa, 0, 0); ctx.globalAlpha = e; const k = 1.08 - .08 * e; ctx.translate(W / 2, H / 2); ctx.scale(k, k); ctx.drawImage(_ob, -W / 2, -H / 2); ctx.restore();
}
