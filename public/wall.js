// The tier list as a lit 3D wall, drawn with plain WebGL. The HTML list underneath stays the source of
// every film, the keyboard route through the page, and what shows when WebGL or motion is unavailable.
const $ = s => document.querySelector(s);
const canvas = $('#wall'), list = $('.list'), panel = $('#film'), tip = $('#tip');
const gl = matchMedia('(prefers-reduced-motion:reduce)').matches ? null : canvas?.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
if (gl) start();

function start() {
  const HUES = { S: [1, .2, .16], A: [1, .5, .13], B: [1, .8, .2], C: [.45, .9, .3], D: [.2, .62, 1], F: [.55, .4, 1] };
  const LW = 384, LH = 576, CASE = [1, 1.5, .17], PITCH = 1.17, LINE = 1.9, FOV = Math.tan(15 * Math.PI / 180);
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
  const ease = t => 1 - (1 - t) ** 4, smooth = t => t * t * (3 - 2 * t);

  // Quaternions: [x, y, z, w]
  const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const turn = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
  const rot = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
  const blend = (a, b, t) => { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], q = a.map((x, i) => mix(x, d < 0 ? -b[i] : b[i], t)), l = Math.hypot(...q); return q.map(x => x / l); };

  const tiers = [...list.querySelectorAll('.row')].map(row => ({ key: row.id, name: row.dataset.name, row }));
  const cases = [...list.querySelectorAll('.row a')].map((a, i) => ({
    a, i, tier: tiers.findIndex(t => t.key === a.closest('.row').id), color: [.12, .12, .13], ready: 0,
    lift: 0, pick: 0, ax: 0, ay: 0, vy: 0, seed: Math.sin(i * 91.7) * .5,
  }));

  /* ---- drawing ---- */
  const build = (v, f) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(type); gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp sampler2DArray;\n' + src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || gl.getShaderInfoLog(gl.getAttachedShaders(p)[1]));
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS), u = {};
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  const LIGHTS = `uniform vec3 lp[6];uniform vec3 lc[6];uniform vec2 ls[6];
// each shelf carries a strip of light that washes up the wall behind it
vec3 strip(vec3 p){vec3 s=vec3(0);for(int i=0;i<6;i++){float n=clamp(round((ls[i].x-p.y)/1.9),0.,ls[i].y-1.),d=p.y-(ls[i].x-n*1.9);d=d>0.?d*1.9:-d*4.;s+=lc[i]*exp(-d*1.15);}return s;}
vec3 glow(vec3 p,vec3 n){vec3 s=vec3(0);for(int i=0;i<6;i++){vec3 d=lp[i]-p;float r=dot(d*vec3(.34,1.15,1.),d*vec3(.34,1.15,1.));s+=lc[i]*(.35+.65*max(dot(n,normalize(d)),0.))/(1.+r*1.1);}return s;}
float grain(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}`;
  const QUAT = 'vec3 rot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}';
  const box = build(`layout(location=0) in vec3 a;layout(location=1) in vec3 an;layout(location=2) in vec2 at;
layout(location=3) in vec3 ip;layout(location=4) in vec4 iq;layout(location=5) in vec3 is;layout(location=6) in vec4 ic;layout(location=7) in vec4 im;
uniform mat4 vp;out vec3 w;out vec3 n;out vec2 t;out vec3 l;flat out vec4 c;flat out vec4 m;flat out vec3 f;flat out vec3 z;${QUAT}
void main(){l=a*is;z=is;w=ip+rot(iq,l);n=rot(iq,an);f=an;t=at;c=ic;m=im;gl_Position=vp*vec4(w,1);}`,
  // m: texture layer, kind (0 case, 1 tier block, 2 shelf), brightness, picked
  `in vec3 w;in vec3 n;in vec2 t;in vec3 l;flat in vec4 c;flat in vec4 m;flat in vec3 f;flat in vec3 z;out vec4 o;
uniform vec3 eye;uniform sampler2DArray art;uniform sampler2D hiA;uniform sampler2D hiB;uniform vec2 hi;${LIGHTS}
void main(){vec3 N=normalize(n),V=normalize(eye-w);vec3 b=c.rgb;float gloss=.5;
if(m.y<.5){gloss=1.;
 if(f.z>.5){b=mix(b,texture(art,vec3(t,m.x)).rgb,c.a);if(m.w>.5)b=mix(b,texture(hiA,t).rgb,hi.x);}
 else if(f.z<-.5){b*=.5;if(m.w>.5)b=mix(b,texture(hiB,t).rgb,hi.y);}
 else{b=b*.55+.015;}
}else if(m.y<1.5){
 if(f.z>.5){float k=texture(art,vec3(t.x,(t.y-.5)*z.y/(z.x*1.5)+.5,m.x)).r;o=vec4(mix(c.rgb*1.12+.06,vec3(.03),k)*m.z,1);return;}
 o=vec4(c.rgb*.5*m.z,1);return;}
else{b=vec3(.05);gloss=.6;if(f.z>.5&&t.y>.55){o=vec4(c.rgb*m.z,1);return;}}
vec3 key=normalize(vec3(-.35,.55,.9));float d=max(dot(N,key),0.);
vec3 s=b*(.3+.78*d)*vec3(1.,.97,.93)*m.z+b*glow(w,N)*(f.z>.5&&m.y<.5?.22:1.15)+glow(w,N)*.012+strip(w)*b*(f.z>.5?.2:.55);
// soft boxes mirrored in the plastic: they slide as a case turns
vec3 R=reflect(-V,N);float fr=.05+.95*pow(1.-max(dot(N,V),0.),4.);
float soft=smoothstep(.1,.24,R.x+R.y*.35)*smoothstep(.5,.36,R.x+R.y*.35)*smoothstep(-.1,.5,R.z)+.5*smoothstep(.72,.8,R.y)*smoothstep(.98,.9,R.y);
s+=soft*gloss*(.055+fr*.5)*m.z*mix(.55,1.,m.w);
// the moulded edge of the case catches light
vec3 e=z*.5-abs(l);float q=f.z!=0.?min(e.x,e.y):f.x!=0.?min(e.y,e.z):min(e.x,e.z);
s+=(1.-smoothstep(.0,.016,q))*.16*m.z;
s=mix(s,1.-exp(-(s-.8)*4.)*.2,step(.8,s));o=vec4(s,1);}`);
  const flat = build(`layout(location=0) in vec2 a;layout(location=1) in vec4 r;layout(location=2) in vec4 c;layout(location=3) in vec2 k;uniform mat4 vp;
out vec2 p;flat out vec2 h;flat out vec4 col;flat out float b;void main(){h=r.zw;b=k.x;col=c;p=a*2.*(h+b*2.);gl_Position=vp*vec4(r.xy+p,k.y,1);}`,
  `in vec2 p;flat in vec2 h;flat in vec4 col;flat in float b;out vec4 o;
void main(){vec2 q=abs(p)-h;float d=length(max(q,0.))+min(max(q.x,q.y),0.);float a=1.-smoothstep(-b,b*1.8,d);a*=a;o=vec4(col.rgb*a,col.a*a);}`);
  const back = build(`const vec2 P[4]=vec2[4](vec2(-1),vec2(1,-1),vec2(-1,1),vec2(1));uniform mat4 vp;out vec3 w;void main(){w=vec3(P[gl_VertexID]*90.,0);gl_Position=vp*vec4(w,1);}`,
  `in vec3 w;out vec4 o;uniform vec3 eye;uniform float dim;${LIGHTS}
void main(){vec3 s=vec3(.018,.018,.021)+glow(w,vec3(0,0,1))*.13+strip(w)*.2*smoothstep(-2.5,1.2,w.x)*(.45+.55*exp(-max(w.x-3.,0.)*.09));s*=dim;o=vec4(s+(grain(gl_FragCoord.xy)-.5)/190.,1);}`);

  const V = [], F = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
  for (const n of F) {
    const u = n[2] ? [n[2], 0, 0] : n[0] ? [0, 0, -n[0]] : [1, 0, 0], v = n[1] ? [0, 0, -n[1]] : [0, 1, 0];
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) V.push(...n.map((x, i) => (x + u[i] * s + v[i] * t) / 2), ...n, (s + 1) / 2, (1 - t) / 2);
  }
  const buffer = data => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (data) gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); return b; };
  const layout = (sizes, stride, from, per) => { let off = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(from + i); gl.vertexAttribPointer(from + i, n, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(from + i, per); off += n; }); };
  const boxes = gl.createVertexArray(); gl.bindVertexArray(boxes); buffer(V); layout([3, 3, 2], 8, 0, 0); const boxData = buffer(); layout([3, 4, 3, 4, 4], 18, 3, 1);
  const flats = gl.createVertexArray(); gl.bindVertexArray(flats); buffer([-.5, -.5, .5, -.5, -.5, .5, .5, .5]); layout([2], 2, 0, 0); const flatData = buffer(); layout([4, 4, 2], 10, 1, 1);
  const none = gl.createVertexArray();

  /* ---- covers ---- */
  const art = gl.createTexture(), layers = cases.length + tiers.length, levels = Math.floor(Math.log2(LH)) + 1;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, art); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, LW, LH, layers);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  const filter = type => { gl.texParameteri(type, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(type, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(type, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (sharp) gl.texParameterf(type, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8); };
  filter(gl.TEXTURE_2D_ARRAY);
  const pad = Object.assign(document.createElement('canvas'), { width: LW, height: LH }), ink = pad.getContext('2d', { willReadFrequently: true });
  const dot = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  let stale = true, wake = true;
  const put = layer => { gl.activeTexture(gl.TEXTURE0); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, LW, LH, 1, gl.RGBA, gl.UNSIGNED_BYTE, pad); stale = wake = true; };
  const load = src => new Promise((ok, no) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = no; im.src = src; });
  const cover = (c, im, w, h) => { const s = Math.max(w / im.width, h / im.height); c.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s); };
  const IMG = 'https://image.tmdb.org/t/p/';
  const plain = (c, i) => { // no cover: the title on a plain case
    ink.fillStyle = '#26262a'; ink.fillRect(0, 0, LW, LH); ink.fillStyle = '#fff'; ink.font = '700 50px "Host Grotesk",Arial'; ink.textAlign = 'left';
    let line = '', y = 80; for (const w of c.a.dataset.title.split(' ')) { if (line && ink.measureText(line + w).width > LW - 60) { ink.fillText(line, 30, y); y += 54; line = ''; } line += w + ' '; } ink.fillText(line, 30, y);
    put(i); c.loaded = true;
  };
  for (const c of cases) c.a.dataset.poster ? load(IMG + 'w500' + c.a.dataset.poster).then(im => {
    cover(ink, im, LW, LH); put(c.i); dot.drawImage(im, 0, 0, 1, 1);
    c.color = [...dot.getImageData(0, 0, 1, 1).data].slice(0, 3).map(x => (x / 255) ** 1.15); c.loaded = true;
  }).catch(() => plain(c, c.i)) : plain(c, c.i);
  const letters = () => tiers.forEach((t, i) => { ink.fillStyle = '#000'; ink.fillRect(0, 0, LW, LH); ink.fillStyle = '#fff'; ink.textAlign = 'center'; ink.font = '800 400px "Host Grotesk",Arial'; ink.fillText(t.key, LW / 2, LH / 2 + 142); put(cases.length + i); });
  letters(); document.fonts.load('800 400px "Host Grotesk"').then(letters, () => {});

  const hi = [1, 2].map(unit => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); return t; }), hiOn = [0, 0];
  const detail = c => {
    hiOn[0] = hiOn[1] = 0;
    [c.a.dataset.poster && 'w780' + c.a.dataset.poster, c.a.dataset.back && 'w780' + c.a.dataset.back].forEach((src, k) => src && load(IMG + src).then(im => {
      if (held !== c) return;
      const big = Object.assign(document.createElement('canvas'), { width: 780, height: 1170 }); cover(big.getContext('2d'), im, 780, 1170);
      gl.activeTexture(gl.TEXTURE1 + k); gl.bindTexture(gl.TEXTURE_2D, hi[k]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, big); gl.generateMipmap(gl.TEXTURE_2D); filter(gl.TEXTURE_2D); hiOn[k] = 1; wake = true;
    }, () => {}));
  };

  /* ---- where everything stands ---- */
  let W, H, aspect, keys, stops, width, height, tall;
  function arrange() {
    W = innerWidth; H = innerHeight; aspect = W / H; tall = aspect < .8;
    const dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = W * dpr; canvas.height = H * dpr; gl.viewport(0, 0, canvas.width, canvas.height);
    const most = Math.max(1, ...tiers.map((_, t) => cases.filter(c => c.tier === t).length)), cols = tall ? 4 : Math.min(most, 10);
    let line = 0;
    tiers.forEach((t, i) => {
      const mine = cases.filter(c => c.tier === i); t.top = line; t.count = mine.length; t.lines = Math.max(1, Math.ceil(mine.length / cols)); t.wide = Math.min(mine.length, cols);
      mine.forEach((c, n) => { c.x = 1.32 + (n % cols) * PITCH; c.y = -(line + Math.floor(n / cols)) * LINE; });
      line += t.lines; t.y = -(t.top + (t.lines - 1) / 2) * LINE; t.h = t.lines * LINE - .4;
    });
    width = 1.32 + (cols - 1) * PITCH + 1; height = line * LINE;
    const cx = width / 2 - .5, cy = -(height - LINE) / 2, fit = Math.max(height / 2 + .35, (width / 2 + .3) / aspect) / FOV;
    // The camera's stops, in scroll order: the whole wall, along each tier, and the whole wall again
    keys = [{ x: cx + (tall ? 0 : .5), y: cy + (tall ? .55 : .5), d: fit * (tall ? 1.08 : 1.04), yaw: tall ? .16 : .36, pitch: tall ? .05 : .1, len: 1 }]; stops = {};
    tiers.forEach((t, i) => {
      const d = tall ? (width / 2 + .1) / aspect / FOV : (t.lines > 1 ? 7.6 : 5.9) + i * .25, view = d * FOV * aspect, end = 1.32 + (t.wide - 1) * PITCH + .5, side = i % 2 ? 1 : -1;
      stops[t.key] = keys.length;
      if (tall) { for (let l = 0; l < t.lines; l += 2) keys.push({ x: cx, y: -(t.top + l + Math.min(t.lines - l - 1, 1) / 2) * LINE, d, yaw: .2 * side, pitch: .1, len: .8 }); return; }
      const from = Math.min(view - .75, (end - .5) / 2 + .2), to = Math.max(from, end - view * .72);
      keys.push({ x: from, y: t.y, d, yaw: .5 * side, pitch: .07, len: 1 });
      if (to - from > .8) keys.push({ x: to, y: t.y, d, yaw: -.42 * side, pitch: .03, len: .55 + (to - from) * .2 });
    });
    keys.push({ x: cx, y: cy - .35, d: fit * 1.16, yaw: 0, pitch: 0, len: 1 });
    let at = 0; for (const k of keys) { k.at = at; at += k.len * H * .85; }
    $('#run').style.height = keys.at(-1).at + H + 'px'; wake = true;
  }
  const along = y => { let i = 0; while (i < keys.length - 2 && y > keys[i + 1].at) i++; const a = keys[i], b = keys[i + 1], t = smooth(clamp((y - a.at) / (b.at - a.at))); return Object.fromEntries(['x', 'y', 'd', 'yaw', 'pitch'].map(k => [k, mix(a[k], b[k], t)])); };

  /* ---- pointing, picking, holding ---- */
  let over = null, held = null, last = null, grab = null, mx = 0, my = 0, px = -1, py = -1, cam = null, born = 0, focusAt = null;
  const ray = (x, y) => { const d = rot(cam.q, [(x / W * 2 - 1) * FOV * aspect, (1 - y / H * 2) * FOV, -1]); return d; };
  const under = (x, y) => {
    const d = ray(x, y); let best = null;
    for (const c of cases) { const k = (.34 + c.lift * .42 - cam.p[2]) / d[2], hx = cam.p[0] + d[0] * k, hy = cam.p[1] + d[1] * k; if (k > 0 && Math.abs(hx - c.x) < .53 && Math.abs(hy - c.y) < .78 && (!best || c.lift > best.lift)) best = c; }
    return best;
  };
  const holdPoint = () => tall ? [0, .16, .5] : [-.2, 0, .62]; // across, up, share of the screen's height
  function hover(c) {
    if (c === over) return; over = c; canvas.style.cursor = c ? 'pointer' : ''; wake = true;
    tip.textContent = c ? c.a.dataset.title : ''; tip.hidden = !c;
  }
  function show(c, push = true) {
    if (held === c) return;
    if (held) { last = held; }
    held = c; hover(null); wake = true;
    document.body.classList.toggle('holding', !!c);
    if (c) {
      const d = c.a.dataset, t = tiers[c.tier]; c.ax = 0; c.ay = 0; c.vy = 0; detail(c);
      panel.style.setProperty('--hue', `rgb(${HUES[t.key].map(x => Math.round(x * 255))})`);
      panel.querySelector('.in').textContent = t.key; panel.querySelector('.as').textContent = t.name;
      panel.querySelector('h2').textContent = d.title; panel.querySelector('.by').textContent = [d.by, d.year].filter(Boolean).join(', ');
      panel.querySelector('.say').textContent = d.note ?? ''; panel.querySelector('.open').href = c.a.href;
      panel.hidden = false; panel.classList.remove('in-view'); void panel.offsetWidth; panel.classList.add('in-view');
      if (push) { history.pushState({ held: c.i }, '', c.a.pathname); panel.focus({ preventScroll: true }); }
    } else { panel.hidden = true; if (push) history.back(); last?.a.focus({ preventScroll: true }); focusAt = null; }
  }
  const step = by => { if (!held) return; const c = cases[(held.i + by + cases.length) % cases.length]; show(c, false); history.replaceState({ held: c.i }, '', c.a.pathname); };
  addEventListener('popstate', e => show(cases[e.state?.held] ?? null, false));
  panel.querySelector('.shut').onclick = () => show(null);
  panel.querySelector('.prev').onclick = () => step(-1); panel.querySelector('.next-film').onclick = () => step(1);
  addEventListener('keydown', e => { if (!held || $('#index').open) return; if (e.key === 'Escape') show(null); if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
  canvas.addEventListener('pointerdown', e => { grab = { x: e.clientX, y: e.clientY, moved: 0 }; if (held) canvas.setPointerCapture(e.pointerId); });
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'touch') { px = e.clientX; py = e.clientY; mx = px / W * 2 - 1; my = py / H * 2 - 1; if (e.target !== canvas) px = -1; }
    if (grab && held) { const dx = e.clientX - grab.x, dy = e.clientY - grab.y; grab.moved += Math.abs(dx) + Math.abs(dy); grab.x = e.clientX; grab.y = e.clientY; held.ay += dx * .011; held.vy = dx * .011; held.ax = clamp(held.ax + dy * .007, -.9, .9); }
    focusAt = null; wake = true;
  });
  addEventListener('pointerup', () => { if (grab && grab.moved > 6) grab.was = true; setTimeout(() => { grab = null; }); });
  addEventListener('pointercancel', () => { grab = null; });
  document.documentElement.addEventListener('pointerleave', () => { px = -1; mx = my = 0; hover(null); });
  canvas.addEventListener('click', e => {
    if (grab?.was || !cam) return;
    if (held) { const [ax, up, share] = holdPoint(), cx = W * (.5 + ax / 1), cy = H * (.5 - up); if (Math.abs(e.clientY - cy) < H * share * .56 && Math.abs(e.clientX - cx) < H * share * .4) { held.flip = (held.flip ?? 0) + Math.PI; wake = true; } else show(null); return; }
    const c = under(e.clientX, e.clientY); if (c) { last = c; show(c); }
  });
  for (const c of cases) {
    c.a.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); last = c; show(c); });
    c.a.addEventListener('focus', () => { if (!c.a.matches(':focus-visible')) return; focusAt = c; hover(c); });
    c.a.addEventListener('blur', () => { if (focusAt === c) { focusAt = null; hover(null); } });
  }
  const jump = key => { if (stops[key]) scrollTo({ top: keys[stops[key]].at }); };
  document.querySelectorAll('.bar nav a').forEach(a => a.addEventListener('click', e => { e.preventDefault(); if (held) show(null); jump(a.hash.slice(1)); }));
  addEventListener('resize', arrange); addEventListener('scroll', () => { wake = true; }, { passive: true }); document.addEventListener('visibilitychange', () => { wake = true; });

  /* ---- a frame ---- */
  const nav = [...document.querySelectorAll('.bar nav a')];
  let before = 0, sx = 0, sy = 0, dim = 1, still = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (wake) { still = 0; wake = false; }
    if (!born && cases.slice(0, 8).every(c => c.loaded || now > 2500)) born = now;
    const age = born ? (now - born) / 1000 : 0;
    if (age > 4 && still++ > 90) { before = now; return; } // nothing has moved for a while: rest
    const dt = Math.min((now - before) / 1000, .05), near = k => 1 - Math.exp(-k * dt); before = now;

    const want = along(scrollY); sx = mix(sx, mx, near(4)); sy = mix(sy, my, near(4));
    if (focusAt && !held) { want.x = focusAt.x; want.y = focusAt.y; want.d = 6.5; want.yaw = .3; want.pitch = .05; }
    if (!cam) cam = { ...want, d: want.d * 1.5, yaw: want.yaw + .7, pitch: .35 };
    const old = { ...cam }, k = near(age < 2.6 ? 1.7 : 5); for (const a of ['x', 'y', 'd', 'yaw', 'pitch']) cam[a] = mix(cam[a], want[a], k);
    const yaw = cam.yaw + sx * .1, pitch = cam.pitch - sy * .06;
    cam.q = mul(turn(0, 1, 0, yaw), turn(1, 0, 0, -pitch));
    const b = rot(cam.q, [0, 0, 1]); cam.p = [cam.x + b[0] * cam.d, cam.y + b[1] * cam.d, b[2] * cam.d];
    if (Math.abs(old.x - cam.x) + Math.abs(old.y - cam.y) + Math.abs(old.d - cam.d) + Math.abs(old.yaw - cam.yaw) > 1e-4) still = 0;
    if (!held && !focusAt && !grab && px >= 0) hover(under(px, py));
    if (over) { const v = rot([-cam.q[0], -cam.q[1], -cam.q[2], cam.q[3]], [over.x - cam.p[0], over.y - .82 - cam.p[1], .7 - cam.p[2]]); tip.style.transform = `translate(${(v[0] / -v[2] / FOV / aspect + 1) * W / 2}px,${(1 - v[1] / -v[2] / FOV) * H / 2}px) translate(-50%,0)`; }
    const mid = scrollY; nav.forEach(a => { const key = a.hash.slice(1), i = stops[key], next = keys[Object.values(stops).find(s => s > i) ?? keys.length - 1]; a.toggleAttribute('aria-current', mid > keys[i].at - H * .4 && mid < next.at - H * .4); });
    dim = mix(dim, held ? .1 : 1, near(6));

    /* view and projection */
    const q = [-cam.q[0], -cam.q[1], -cam.q[2], cam.q[3]], X = rot(q, [1, 0, 0]), Y = rot(q, [0, 1, 0]), Z = rot(q, [0, 0, 1]), T = rot(q, cam.p.map(x => -x));
    const n = .5, far = 160, sxp = 1 / (FOV * aspect), syp = 1 / FOV, A = (far + n) / (n - far), B = 2 * far * n / (n - far), col = (v, w) => [v[0] * sxp, v[1] * syp, v[2] * A + w * B, -v[2]];
    const vp = new Float32Array([...col(X, 0), ...col(Y, 0), ...col(Z, 0), ...col(T, 1)]);

    const solid = [], soft = [], lights = [], hues = [];
    const add = (p, quat, s, c, m) => solid.push(...p, ...quat, ...s, ...c, ...m), flatQuad = (x, y, w, h, c, a, blur, z) => soft.push(x, y, w, h, ...c, a, blur, z), still0 = [0, 0, 0, 1];
    const shelves = [];
    tiers.forEach((t, i) => {
      shelves.push(-t.top * LINE - .78, t.lines);
      // each block flickers on like a sign, S first
      const s = age - .15 - i * .13, on = s < 0 ? 0 : s < .07 ? .8 : s < .14 ? .15 : s < .2 ? 1 : s < .25 ? .4 : 1, hue = HUES[t.key], lit = on * dim;
      add([0, t.y, .2], still0, [1, t.h, .3], [...hue, 1], [cases.length + i, 1, .05 + lit * .95, 0]);
      lights.push(.5, t.y, 1.05); hues.push(...hue.map(x => x * lit * 1.5 * (1 - i * .05)));
      flatQuad(0, t.y, .5, t.h / 2, hue.map(x => x * .5 * lit), 0, .5, .03);
      for (let l = 0; l < t.lines; l++) { const y = -(t.top + l) * LINE - .8; add([25.6, y, .24], still0, [50, .06, .46], [...hue.map(x => x * lit * .95), 1], [0, 2, dim, 0]); }
    });
    for (const c of cases) {
      c.lift = mix(c.lift, c === over ? 1 : 0, near(11)); c.pick = mix(c.pick, c === held ? 1 : 0, near(c === held ? 5 : 6.5)); c.ready = mix(c.ready, c.loaded ? 1 : 0, near(5));
      if (c === held) { if (!grab) { c.ay += c.vy; c.vy *= Math.exp(-4 * dt); c.ax = mix(c.ax, 0, near(2)); if (!c.flip) c.ay = mix(c.ay, Math.round((c.ay + c.vy * 12) / Math.PI) * Math.PI, near(3)); } } else { c.vy = 0; }
      if (c.flip) { const d = c.flip * near(8); c.ay += d; c.flip -= d; if (Math.abs(c.flip) < .001) c.flip = 0; }
      if (c !== held && c.pick < .002) { c.pick = 0; c.ay = c.ax = 0; }
      if (c.lift > .001 && c.lift < .999 || c.pick > 0 && c.pick < .999 || Math.abs(c.vy) > 1e-4 || c.flip || c.ready < .99) still = 0;
      // arriving: every film flies in over your shoulder and lands in its place
      const e = ease(clamp((age - .35 - c.i * .05) / 1.25)), g = 1 - e;
      let p = [c.x + g * c.seed * 7, c.y + g * (3 + c.seed * 5), .27 + c.lift * .42 + g * 17], r = mul(turn(0, 1, 0, g * (5 + c.seed * 3)), turn(1, 0, 0, g * 2.2 * c.seed));
      if (c.lift > .001) { const tx = clamp(px >= 0 && c === over ? (mx - sx) * .9 : 0, -.3, .3); r = mul(turn(0, 1, 0, c.lift * (cam.yaw * .55 + tx)), turn(1, 0, 0, -c.lift * .07)); }
      let size = CASE, bright = (1.14 - c.tier * .04) * mix(1, dim, 1);
      if (c.pick > 0) {
        const s = c.pick, [hx, hy, share] = holdPoint(), d = 4.2, vh = 2 * d * FOV, f = rot(cam.q, [hx * vh * aspect, hy * vh, -d]), to = cam.p.map((x, i) => x + f[i]), up = Math.sin(s * Math.PI) * .5;
        p = p.map((x, i) => mix(x, to[i], s) + (i === 2 ? up : 0));
        r = blend(r, mul(mul(cam.q, turn(1, 0, 0, c.ax + Math.sin(now / 1900) * .03)), turn(0, 1, 0, c.ay + (c === held ? sx * .25 - .32 + Math.sin(now / 2300) * .05 : 0))), s);
        r = mul(r, turn(0, 1, 0, -(1 - s) * Math.PI * 2 * (c === held ? 1 : 0)));
        size = CASE.map(x => x * mix(1, share * vh / 1.5, s)); bright = mix(bright, 1.06, s); if (c === held) still = 0;
      }
      if (born) add(p, r, size, [...c.color, c.ready], [c.i, 0, bright, c === held && c.pick > .02 ? 1 : 0]);
      if (e > .5 && c.pick < .6) flatQuad(c.x + .1 + c.lift * .14, c.y - .06 - c.lift * .12, .49, .72, [0, 0, 0], (e - .5) * 1.7 * (1 - c.pick) * (1 - c.lift * .3), .14 + c.lift * .16, .014);
    }
    if (stale) { gl.activeTexture(gl.TEXTURE0); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); stale = false; }

    gl.disable(gl.BLEND); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const use = g => { gl.useProgram(g.p); gl.uniformMatrix4fv(g.u.vp, false, vp); if (g.u.eye) gl.uniform3fv(g.u.eye, cam.p); if (g.u.lp) { gl.uniform3fv(g.u.lp, lights); gl.uniform3fv(g.u.lc, hues); gl.uniform2fv(g.u.ls, shelves); } };
    gl.disable(gl.DEPTH_TEST); use(back); gl.uniform1f(back.u.dim, mix(.4, 1, dim)); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); use(flat); gl.bindVertexArray(flats); gl.bindBuffer(gl.ARRAY_BUFFER, flatData); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(soft), gl.STREAM_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, soft.length / 10);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); use(box); gl.uniform1i(box.u.art, 0); gl.uniform1i(box.u.hiA, 1); gl.uniform1i(box.u.hiB, 2); gl.uniform2f(box.u.hi, ...hiOn);
    gl.bindVertexArray(boxes); gl.bindBuffer(gl.ARRAY_BUFFER, boxData); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(solid), gl.STREAM_DRAW); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, solid.length / 18);
  }

  document.body.classList.add('three'); arrange();
  if (location.hash) requestAnimationFrame(() => jump(location.hash.slice(1)));
  canvas.addEventListener('webglcontextlost', () => document.body.classList.remove('three'));
  requestAnimationFrame(frame);
}
