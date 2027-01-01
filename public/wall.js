// The whole list as one moving scene. Films circle the opening words, line up as the tier list,
// then gather around each letter in a way that says how the owner feels about them.
const $ = s => document.querySelector(s), body = document.body;
const canvas = $('#wall'), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const gl = still ? null : canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
// Safari can run this before the stylesheet is in, and the scene takes its colors and sizes from there
const styled = () => getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
if (!gl) document.documentElement.classList.remove('boot');
if (gl) { let begun = false; const begin = () => { if (!begun && styled()) { begun = true; start(); } }; begin(); if (!begun) { $('link[href="/site.css"]').addEventListener('load', begin); addEventListener('load', begin); const wait = setInterval(() => { begin(); if (begun) clearInterval(wait); }, 50); } }

function start() {
  const IMG = 'https://image.tmdb.org/t/p/', EYE = 15.9, DISPLAY = '"Gasoek One","Host Grotesk",sans-serif';
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
  const css = getComputedStyle(document.documentElement), color = n => rgb(css.getPropertyValue(n).trim());
  const PAPER = color('--paper'), INK = color('--black'), NIGHT = color('--F');

  const tiers = [...document.querySelectorAll('.row')].map(row => ({ key: row.id, name: row.dataset.name, cut: +row.dataset.cut, hue: color('--' + row.id), dark: row.id === 'F' }));
  const films = [...document.querySelectorAll('.row a')].map((a, i) => ({
    a, i, d: a.dataset, home: tiers.findIndex(t => t.key === a.closest('.row').id), scores: JSON.parse(a.dataset.scores ?? '{}'), score: +a.dataset.score || null,
    rnd: Math.abs(Math.sin(i * 78.233 + 1) * 43758.5453) % 1, now: null, hover: 0, wait: 0 }));
  for (const row of document.querySelectorAll('.row')) row.removeAttribute('id'); // or the browser scrolls to #B by itself as well
  let by = '';
  const SAT = [1, 1, .85, .62, .34, 0];

  /* ---- small maths ---- */
  const quat = (x, y, z) => { // pitch, yaw, roll
    const [a, b, c, d, e, f] = [Math.sin(x / 2), Math.cos(x / 2), Math.sin(y / 2), Math.cos(y / 2), Math.sin(z / 2), Math.cos(z / 2)];
    return [a * d * f + b * c * e, b * c * f - a * d * e, b * d * e - a * c * f, b * d * f + a * c * e];
  };
  const turned = (q, v, s = 1) => { const [x, y, z, w] = [q[0] * s, q[1] * s, q[2] * s, q[3]], t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])]; return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]]; };
  // A pose: where, which way round, how tall, how curved, how colorful, how visible
  const pose = (x, y, z, rx, ry, rz, h, bend = 0, sat = 1, show = 1) => ({ p: [x, y, z], q: quat(rx, ry, rz), h, bend, sat, show });
  const between = (a, b, t) => {
    const s = a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3] < 0 ? -1 : 1, q = a.q.map((v, i) => mix(v, b.q[i] * s, t)), l = Math.hypot(...q);
    return { p: a.p.map((v, i) => mix(v, b.p[i], t)), q: q.map(v => v / l), h: mix(a.h, b.h, t), bend: mix(a.bend, b.bend, t), sat: mix(a.sat, b.sat, t), show: mix(a.show, b.show, t) };
  };

  /* ---- shaders ---- */
  const compile = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, '#version 300 es\nprecision highp float;' + src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u };
  };
  const flat = compile('layout(location=0) in vec2 a;uniform vec2 y;void main(){gl_Position=vec4(a.x*2.,mix(y.x,y.y,a.y+.5),0,1);}', 'uniform vec3 c,iris;out vec4 o;void main(){o=vec4(c,iris.z>0.?clamp(iris.z-distance(gl_FragCoord.xy,iris.xy),0.,1.):1.);}');
  const sheet = compile(`layout(location=0) in vec2 a;uniform mat4 vp;uniform vec3 pos,size;uniform vec4 q;uniform vec2 bend;out vec2 t;out vec3 n,w;
vec3 r(vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){vec2 s=a*size.xy;float c=bend.x+.0001,k=s.x*c;vec3 v=vec3(sin(k)/c,s.y,(cos(k)-1.)/c-bend.y*s.y*s.y+size.z);
n=r(normalize(vec3(sin(k),2.*bend.y*s.y,cos(k))));w=r(v)+pos;t=vec2(a.x+.5,.5-a.y);gl_Position=vp*vec4(w,1);}`,
  `precision highp sampler2DArray;uniform sampler2DArray art;uniform sampler2D big,ink;uniform vec3 eye,tint,fog,iris;uniform sampler2D pic,was;uniform vec4 wash,crop;uniform vec4 look;uniform float kind,layer,blur;in vec2 t;in vec3 n,w;out vec4 o;
void main(){
if(kind<.5){ // a film
 vec3 N=normalize(n),V=normalize(eye-w);float back=step(dot(N,V),0.);vec2 u=back>.5?vec2(1.-t.x,t.y):t;N*=1.-2.*back;
 vec3 c=texture(art,vec3(u,layer),blur).rgb;if(look.w>.01)c=mix(c,texture(big,u).rgb,look.w);
 c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,look.x);c=mix(c,vec3(.93,.92,.9),back*.82);
 float l=.74+.3*max(dot(N,normalize(vec3(-.35,.5,1.))),0.);float s=pow(max(dot(N,normalize(V+normalize(vec3(-.5,.7,.9)))),0.),38.);
 o=vec4(mix(c*l+s*.13,fog,look.z),look.y);
}else if(kind<1.5){ // its shadow
 vec2 d=abs(t-.5)*2.;float e=smoothstep(1.,.45,d.x)*smoothstep(1.,.6,d.y);o=vec4(tint,e*look.y);
}else{ // lettering
 if(iris.z!=0.&&(distance(gl_FragCoord.xy,iris.xy)-abs(iris.z))*sign(iris.z)>0.)discard;
 float a=texture(ink,t).r,e=max(fwidth(a)*.75,.02);a=smoothstep(.5-e,.5+e,a);a*=step(t.y,look.x);if(a*look.y<.01)discard;
 vec3 c=tint;if(wash.x>.01){vec3 p=mix(texture(was,(t-.5)*crop.zw+.5).rgb,texture(pic,(t-.5)*crop.xy+.5).rgb,smoothstep(0.,.35,wash.y*1.35-t.x));p=mix(vec3(dot(p,vec3(.3,.59,.11))),p,wash.z);c=mix(tint,mix(tint,p,wash.w),wash.x);}
 o=vec4(c,a*look.y);
}}`);
  const full = compile('layout(location=0) in vec2 a;out vec2 t;void main(){t=a+.5;gl_Position=vec4(a*2.,0,1);}', `uniform sampler2D pic;uniform vec3 iris;uniform vec4 crop,tone;uniform float fade;in vec2 t;out vec4 o;
void main(){vec3 c=texture(pic,vec2(.5,.5)+(vec2(t.x,1.-t.y)-.5)*crop.xy+crop.zw).rgb;c=mix(c,tone.rgb*mix(.2,1.1,dot(c,vec3(.3,.59,.11))),tone.a);
o=vec4(c*mix(mix(.3,.5,tone.a),mix(.8,.96,tone.a),smoothstep(0.,.6,t.y)),fade*smoothstep(iris.z,iris.z*.72-1.,distance(gl_FragCoord.xy,iris.xy)));}`);
  const SEG = 14, grid = [], order = [];
  for (let y = 0; y <= SEG; y++) for (let x = 0; x <= SEG; x++) grid.push(x / SEG - .5, y / SEG - .5);
  for (let y = 0; y < SEG; y++) for (let x = 0; x < SEG; x++) { const i = y * (SEG + 1) + x; order.push(i, i + 1, i + SEG + 1, i + 1, i + SEG + 2, i + SEG + 1); }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(grid), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(order), gl.STATIC_DRAW);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const mesh = () => gl.drawElements(gl.TRIANGLES, order.length, gl.UNSIGNED_SHORT, 0);

  /* ---- covers ---- */
  const LW = innerWidth < 760 ? 342 : 500, LH = LW * 1.5, aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const soft = t => { gl.texParameteri(t, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(t, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(t, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (aniso) gl.texParameterf(t, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); };
  const art = gl.createTexture(), big = gl.createTexture(), paper = (w, h) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); return [c, c.getContext('2d')]; };
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, art); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 9, gl.RGBA8, LW, LH, Math.max(1, films.length)); soft(gl.TEXTURE_2D_ARRAY);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, big); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); soft(gl.TEXTURE_2D);
  const [leaf, pen] = paper(LW, LH), fill = (g, im, w, h) => { const s = Math.max(w / im.width, h / im.height); g.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s); };
  const load = src => new Promise((ok, no) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => im.decode().catch(() => {}).then(() => ok(im)); im.onerror = no; im.src = src; });
  const blank = f => { // no cover: the title, set like a poster
    pen.fillStyle = '#0d0c0c'; pen.fillRect(0, 0, LW, LH); pen.fillStyle = '#fff';
    let size = LW * .2, lines; do { size *= .94; pen.font = `${size}px ${DISPLAY}`; lines = ['']; for (const w of f.d.title.split(' ')) { const t = (lines.at(-1) + ' ' + w).trim(); if (pen.measureText(t).width < LW * .84) lines[lines.length - 1] = t; else lines.push(w); } } while ((lines.length * size > LH * .8 || lines.some(l => pen.measureText(l).width > LW * .88)) && size > 14);
    lines.forEach((l, i) => pen.fillText(l, LW * .08, LW * .08 + size * (i + .9)));
  };
  let fresh = false;
  const put = f => { gl.activeTexture(gl.TEXTURE0); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, f.i, LW, LH, 1, gl.RGBA, gl.UNSIGNED_BYTE, leaf); fresh = true; };
  // the letters come first: covers wait for their font, and nobody waits on a font for more than three seconds
  const face = $('link[href*="fonts.googleapis"]'), linked = !face || face.sheet ? Promise.resolve() : new Promise(ok => { face.addEventListener('load', ok); face.addEventListener('error', ok); });
  const fonts = linked.then(() => Promise.allSettled([document.fonts.load(`100px "Gasoek One"`, 'SABCDF'), document.fonts.load('600 20px "Host Grotesk"')]));
  const ready = Promise.race([fonts, new Promise(ok => setTimeout(ok, 3000))]);
  const jobs = [], arrived = [], N = films.length; // one cover is painted each frame, so none of them holds up the motion
  const paint = (f, draw) => { draw(); put(f); if (!f.in) { f.in = true; arrived.push(f); } };
  for (const f of films) (f.d.poster ? ready.then(() => load(`${IMG}w${LW}${f.d.poster}`)) : ready.then(() => Promise.reject())).then(im => () => fill(pen, im, LW, LH), () => () => blank(f)).then(draw => jobs.push(() => paint(f, draw)));

  /* ---- letters, cut from the display face ---- */
  const stamp = (lines, w, h, size, gap) => {
    const [c, g] = paper(w, h); g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `${size}px ${DISPLAY}`; g.textAlign = 'center';
    const m = g.measureText(lines[0]), up = m.actualBoundingBoxAscent, down = g.measureText(lines.at(-1)).actualBoundingBoxDescent, tall = up + down + gap * (lines.length - 1);
    lines.forEach((l, i) => g.fillText(l, w / 2, (h - tall) / 2 + up + gap * i));
    const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); soft(gl.TEXTURE_2D); return tex;
  };
  let words, headline, digits = [];
  const cut = () => {
    for (const t of tiers) { const [, g] = paper(1, 1); g.font = `1000px ${DISPLAY}`; const m = g.measureText(t.key), h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, size = 960 / h * 1000; t.wide = m.width / h; if (t.tex) gl.deleteTexture(t.tex); t.tex = stamp([t.key], 1400, 1024, size, 0); }
    if (intro) { const [, g] = paper(1, 1); g.font = `1000px ${DISPLAY}`; const m = g.measureText('0'), size = 480 / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * 1000; for (const d of digits) gl.deleteTexture(d); digits = [...'0123456789'].map(d => stamp([d], 720, 512, size, 0)); }
    words = $('h1').textContent.trim().split(/\s+/); setHeadline();
  };
  function setHeadline() { // the line breaks that let the words be biggest
    if (!words) return; const boxW = W * (tall ? .93 : .9), boxH = tall ? 5.4 : 6.3, [, g] = paper(1, 1); g.font = `100px ${DISPLAY}`; let best;
    for (let cuts = 0; cuts < 1 << Math.min(words.length - 1, 9); cuts++) { const lines = [words[0]]; words.slice(1).forEach((w, i) => { if (cuts >> i & 1) lines.push(w); else lines[lines.length - 1] += ' ' + w; }); const wide = Math.max(...lines.map(l => g.measureText(l).width)) / 100, s = Math.min(boxW / wide, boxH / (.25 + lines.length * .86)); if (!best || s > best.s) best = { s, lines, wide }; }
    const w = best.wide * best.s * 1.04, h = (.35 + best.lines.length * .86) * best.s, res = Math.min(2048 / w, 2048 / h); if (headline) gl.deleteTexture(headline.tex);
    headline = { w, h, tex: stamp(best.lines, Math.round(w * res), Math.round(h * res), best.s * res, best.s * .86 * res) };
  }

  /* ---- where things go ---- */
  let W, H, tall, scale, rows, stops = [], end = 0, open = -1;
  const sceneOf = i => i + 2;
  function arrange() {
    rows = tiers.map(() => []); for (const f of films) { const n = f.scores[by]; f.tier = !by ? f.home : n ? tiers.findIndex(t => n >= t.cut) : -1; if (f.tier >= 0) rows[f.tier].push(f); }
    for (const r of rows) { if (by) r.sort((a, b) => b.scores[by] - a.scores[by] || a.i - b.i); r.forEach((f, i) => { f.at = i; f.of = r.length; }); }
  }
  /* The page itself is short: the opening, then the tier list. Opening a tier swaps in its own run of stops:
     its letter, its films one at a time, and a way out to the list at either end.
     Scrolling only picks the stop. How the scene gets there runs on its own clock. */
  const GAP = 1, ALONE = 10, pegs = Object.assign(document.createElement('div'), { className: 'pegs' }); $('#run').append(pegs);
  function timeline() {
    for (const f of films) f.stop = null; body.classList.toggle('inside', open >= 0);
    if (open < 0) stops = [{ cur: 0 }, { cur: 1 }]; else {
      const row = rows[open]; stops = [{ cur: 1, out: true }, { cur: open + 2, tier: open }];
      for (let j = 0; j < row.length;) { const group = row.slice(j, j + (j < ALONE ? 1 : 3)); j += group.length; group.forEach((f, n) => { f.stop = stops.length; f.slot = n - (group.length - 1) / 2; f.many = group.length; }); stops.push({ cur: open + 2, tier: open, group }); } // past the first ten, three share a stop
      stops.push({ cur: 1, out: true });
    }
    end = (stops.length - 1) * GAP; $('#run').style.height = (end + 1) * H + 'px';
    pegs.innerHTML = stops.map((_, i) => `<i style="top:${i * GAP * H}px"></i>`).join(''); // where a swipe comes to rest
  }
  function resize() {
    const w = innerWidth, dpr = Math.min(devicePixelRatio, 2); H = canvas.clientHeight || innerHeight; canvas.width = w * dpr; canvas.height = H * dpr; gl.viewport(0, 0, canvas.width, canvas.height);
    W = 10 * w / H; tall = W < 8; scale = clamp(W / 14, .46, 1.1); timeline(); setHeadline();
  }
  const TOP = .56, BOTTOM = .74, rowH = (10 - TOP - BOTTOM) / tiers.length;
  const listTop = i => i === 0 ? 5 : 5 - TOP - i * rowH, listMid = i => 5 - TOP - (i + .5) * rowH;
  const edge = (scene, i) => scene === 0 ? -5 - i * rowH : scene === 1 ? (i === tiers.length ? -5 : listTop(i)) : 5 + (scene - 2 - i) * 10;

  const fly = { // one arrangement for each feeling
    S(f, e, t) { const n = f.of, a = f.at / n * 6.283 + t * .22 + e * 2.2, R = Math.min(W * .37, 6), h = Math.min(4.1, R * 14 / n) * Math.max(scale, .58), s = Math.sin(a), c = Math.cos(a); return pose(s * R, -c * 1.15 * (tall ? 1.7 : 1), c * 4.1, 0, s * .75, -s * .1, h, .16); },
    A(f, e, t) { const n = f.of, u = n > 1 ? f.at / (n - 1) * 2 - 1 : 0, a = u * 4.4 + t * .32 + e * 3; return tall ? pose(Math.sin(a) * W * .3, -u * 2.7 + .2, Math.cos(a) * 3, u * .15, Math.sin(a) * .6, 0, clamp(20 / n, 1, 2.1), .25) : pose(u * W * .41, Math.sin(a) * 2.5, Math.cos(a) * 3.3, -Math.sin(a) * .4, -u * .35, u * -.08, clamp(26 / n, 1.5, 2.9), .14); },
    B(f, e, t) { const n = f.of, side = f.at % 2 ? 1 : -1, r = Math.floor(f.at / 2), k = Math.ceil(n / 2), v = k > 1 ? r / (k - 1) * 2 - 1 : 0, z = (f.rnd * 2 - 1) * 3.4, far = 1 + -z / EYE; return pose(side * W * (.2 + .2 * ((f.at * .618) % 1)) * far, (-v * 3.1 + side * .5) * far + e * z * .8 + Math.sin(t * .6 + f.i) * .1, z, 0, -side * .22, (f.rnd - .5) * .1, clamp(11 / k, 1.1, 2.9) * Math.max(scale, .62), .05); },
    C(f) { const n = f.of, u = n > 1 ? f.at / (n - 1) : .5; return pose(mix(W * .265, -W * .29, u), mix(-1.5, -1.1, u), mix(4.6, .7, u), 0, -.5, 0, 3.5 * Math.max(scale, .5), .02); },
    D(f, e, t) { const n = f.of, u = n > 1 ? f.at / (n - 1) * 2 - 1 : 0, lean = -.16 - f.at / n * .8, h = 4 * Math.max(scale, .55); return pose(u * W * .27, -4.6 + h * .5 * Math.cos(lean) + h * .33 * Math.sin(-lean), 2.4 - f.at * .4, 0, .12, lean, h, -.08); },
    F(f, e) { const d = clamp((1 + e) * 1.9 - f.at / f.of * .5), b = d < .6 ? 1 - (d / .6) ** 2 : .1 * Math.sin((d - .6) / .4 * 3.1416), u = f.of > 1 ? f.at / (f.of - 1) * 2 - 1 : 0, r = f.rnd - .5; return pose(u * W * .24 + r * 1.2, -2.75 + b * 27, 2.2 + (f.at % 2) * 1.5, -.95 + b * 1.5, r * .6 + b, u * -.5 + r * .8 + b * 2, 4.2 * Math.max(scale, .58), .1); },
  };
  const TILT = { D: -.1, F: .1 }, TALL = { S: 6.5, A: 6.3, B: 6, C: 5.7, D: 5.4, F: 5.2 };
  const spotlit = (f, t) => {
    const k = tiers[f.tier].key, z = 4.4, near = (EYE - z) / EYE, size = TALL[k] / 6.5, trio = f.many > 1; let h = tall ? Math.min(W * .93, 5.1) * size : TALL[k] * Math.min(1, W / 11); if (trio) h = Math.min(h * .8, W * .45);
    return pose((trio ? f.slot * h * .72 : 0) * near, (tall ? 1.35 : trio ? .5 : -.1) * near, z + (trio ? .2 - Math.abs(f.slot) * .2 : 0), -mouse.y * .12, mouse.x * .25 + Math.sin(t * .5) * .06, (TILT[k] ?? 0) + (k === 'F' ? Math.sin(t * 1.7 + f.i) * .05 : 0), h * near, .03, SAT[f.tier]);
  };
  const away = pose(0, -3, -30, 0, 0, 0, 1, 0, 0, 0);
  function place(f, scene, t) {
    if (scene === 0) { const n = films.length, a = f.i / n * 6.283 + t * .11 + cur * 1.4, R = W * (tall ? .62 : .47), c = Math.cos(a), s = Math.sin(a), y = tall ? -c * (c > 0 ? 1.05 : 2.6) : -c * (c > 0 ? 1.5 : 2.9); const g = intro ? smooth(age / 1.7 - .1 - (1 - f.n / n) * .3) : smooth(age / 2.1 - f.i / n * .35), P = pose(s * R, y + s * (tall ? .5 : .9) + (tall ? .1 : .12), c * 5.2, 0, s * .85, s * .07, clamp(50 / n, 1, 1.75) * (tall ? .9 : 1), .3); if (intro && g < 1) { const B = between(pile(f), P, g); B.p[2] += Math.sin(g * 3.1416) * 3.5; return B; } return g < 1 ? between(pose(0, -9 + g * 6, -2, 0, f.i * .05, (f.rnd - .5) * .4, 2.2, .1), P, g) : P; }
    if (f.tier < 0) return away;
    if (scene === 1) { const h = rowH * .86, w = h / 1.5, x0 = -W / 2 + (tall ? 1.15 : 2.5), room = W / 2 - x0 - (tall ? .5 : 4), gap = Math.min(w * 1.1, f.of > 1 ? (room - w) / (f.of - 1) : 0); return pose(x0 + w / 2 + f.at * gap, listMid(f.tier), .25 + f.at * .012, 0, tall ? 0 : -.2, 0, h, .12, SAT[f.tier]); }
    const k = scene - 2; if (k !== f.tier) { const P = place(f, 1, t); P.p[1] += (k - f.tier) * 12; return P; } // the other rows make way
    const P = fly[tiers[k].key](f, phase(k), t); P.sat = SAT[k]; return P;
  }
  const letterAt = (i, scene) => {
    const t = tiers[i]; if (scene === 0) return { x: -W / 2 + (tall ? .6 : 1.25), y: -5 - (i + .5) * rowH, h: rowH * .7, r: 0 };
    if (scene === 1) return { x: -W / 2 + (tall ? .6 : 1.25), y: listMid(i), h: rowH * .74, r: 0 };
    if (scene - 2 !== i) return { x: -W / 2 + (tall ? .6 : 1.25), y: listMid(i) + (scene - 2 - i) * 12, h: rowH * .74, r: 0 };
    return { x: 0, y: (t.key === 'F' ? -.35 : t.key === 'D' ? -.3 : 0), h: Math.min(8.3, W * .84 / t.wide), r: t.key === 'F' ? -.3 : t.key === 'D' ? -.1 : 0 };
  };

  /* ---- what the visitor is doing ---- */
  let cur = 0, goal = 0, speed = 0, age = 0, held = null, last = null, flood = 0, hiOn = 0, over = null, spin = 0, spinTo = 0, shown = -1;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, cx: -1, cy: -1 }, view = { eye: [0, 0, EYE], vp: null };
  const topOf = i => Math.round(i * GAP * H), bottom = () => document.documentElement.scrollHeight - innerHeight;
  let touch = null, finger = false; // the stop a swipe began on: it can move one from there, however hard it is thrown
  const jump = (i, soft) => { touch = null; scrollTo({ top: i >= stops.length ? bottom() : topOf(i), behavior: soft ? 'smooth' : 'instant' }); };
  let stop = 0, way = 1, was = 0, idle = 0, spot = null, spotShown = null, trip = { a: 0, b: 0, t: 1 }, p = 1; const glow = tiers.map(() => 0);
  const phase = i => trip.b === i + 2 ? p - 1 : trip.a === i + 2 ? p : 0; // -1 arriving, 0 there, 1 gone
  const settled = scene => { trip = { a: scene, b: scene, t: 1 }; p = 1; cur = Math.min(2, scene); };
  const stand = i => { stop = was = i; idle = 0; way = 1; jump(i); };
  function enter(i, f, how = 'push') { // open a tier, at its letter or at one of its films
    if (i < 0) return; const from = open; open = i; timeline(); stand(f?.stop ?? 1); root.classList.add('knows'); if (how === 'none') return;
    if (from < 0 && how === 'push') history.pushState({ tier: i, pushed: true }, '', '/#' + tiers[i].key); else history.replaceState({ ...history.state, tier: i, at: f?.i }, '', '/#' + tiers[i].key);
  }
  function leave(how = 'back', to = 1) { // back to the list
    if (open < 0) return; open = -1; timeline(); stand(to); if (how === 'none') return;
    if (how === 'back' && history.state?.pushed) history.back(); else history.replaceState({ list: to === 1 }, '', '/');
  }
  const home = () => { if (open >= 0) leave('replace', 0); else jump(0, scrollY > topOf(1) + 2); };
  function follow(dt) {
    if (stops[stop].out && idle > .12 && !finger) leave();
    const last = stops.length - 1, u = clamp(scrollY / (GAP * H), 0, last); if (Math.abs(u - was) > .001) { way = Math.sign(u - was); was = u; idle = 0; } else idle += dt;
    let next = idle > .12 ? Math.round(u) : way > 0 ? Math.floor(u + .7) : Math.ceil(u - .7); if (touch !== null) next = clamp(next, touch - 1, touch + 1); if (next !== stop) { way = Math.sign(next - stop); stop = clamp(next, 0, last); }
    if (touch !== null && !finger && idle > .12 && Math.round(u) !== stop) jump(stop);
    const s = stops[stop]; if (goal !== s.cur || trip.b !== s.cur) {
      goal = s.cur; trip = trip.a === goal && trip.t < 1 ? { a: trip.b, b: goal, t: 1 - p ** (1 / 1.7) } : { a: p > .5 ? trip.b : trip.a, b: goal, t: 0 }; if (open < 0) history.replaceState({ ...history.state, list: goal === 1 }, '');
    }
    trip.t = Math.min(1, trip.t + dt / 1.15); p = 1 - (1 - trip.t) ** 1.7; cur = mix(Math.min(2, trip.a), Math.min(2, trip.b), p); spot = s.group && p > .55 ? s.group[0] : null;
  }
  /* One gesture, one stop. A trackpad keeps sending movement long after the fingers have left it, always fading:
     so after a step, only movement that grows again, or that never faded, counts as asking for more. */
  const push = { sum: 0, at: 0, last: 0, peak: 0, low: 1e9, size: 0, raw: 0, way: 0 };
  function advance(d) {
    const past = scrollY > topOf(stops.length - 1) + H * .2; if (d < 0 && past) return jump(stops.length - 1, true);
    const to = stop + d; if (to < 0 || past || open >= 0 && to >= stops.length) return; jump(to, to >= stops.length);
  }
  const busy = () => opening || held || $('#index').open;
  addEventListener('wheel', e => {
    if (e.ctrlKey || $('#index').open || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); if (busy()) return;
    const now = e.timeStamp, d = e.deltaY * [1, 32, H][e.deltaMode], size = Math.abs(d), turn = Math.sign(d); if (!d) return;
    const since = now - push.at, gap = now - push.last, fresh = turn !== push.way || gap > 400 || gap > 150 && size >= push.raw * .95; /* a stutter in the glide is not a new gesture */ if (turn !== push.way || now - push.last > 400) push.sum = 0;
    push.last = now; push.way = turn; push.raw = size; push.size = fresh ? size : push.size * .6 + size * .4; push.peak = Math.max(push.peak, push.size); push.sum += size; if (since > 300) push.low = Math.min(push.low, push.size);
    if (push.at && since < 620 || !(push.free ||= fresh || push.size > push.low * 1.8 + 6 || since > 950 && push.size > push.peak * .7) || push.sum < 10) { if (push.at && since < 620) { push.sum = 0; push.free = false; } return; }
    Object.assign(push, { at: now, sum: 0, peak: push.size, low: 1e9, free: false }); advance(turn);
  }, { passive: false });
  addEventListener('touchstart', () => { finger = true; if (busy()) return; if (touch !== null && Math.round(was) !== stop) jump(stop); touch = stop; }, { passive: true });
  for (const on of ['touchend', 'touchcancel']) addEventListener(on, e => { finger = e.touches.length > 0; idle = 0; }, { passive: true });
  addEventListener('keydown', e => {
    if (busy() || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input,textarea,select')) return; const d = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key] ?? (e.key === ' ' && !e.target.closest?.('button,a') ? (e.shiftKey ? -1 : 1) : 0);
    if (d) { e.preventDefault(); if (!e.repeat || performance.now() - push.at > 620) { push.at = performance.now(); advance(d); } } else if (e.key === 'Home') { e.preventDefault(); jump(open < 0 ? 0 : 1); } else if (e.key === 'End') { e.preventDefault(); jump(open < 0 ? stops.length : stops.length - 2); } else if (e.key === 'Escape') leave();
  });
  const caption = $('.cap'), capL = caption.querySelector('p'), capR = caption.querySelector('a'), ink = dark => document.documentElement.style.setProperty('--ink', dark ? '#fff' : '#0d0c0c');
  const say = (el, html) => { if (el.dataset.now === html) return; el.dataset.now = html; el.innerHTML = html; el.classList.remove('new'); void el.offsetWidth; el.classList.add('new'); };
  const text = s => { const e = document.createElement('i'); e.textContent = s; return e.innerHTML; };
  /* ---- the loader: each cover is thrown on the pile as it arrives, then the light comes up and the pile bursts into the opening ring ---- */
  const root = document.documentElement, intro = root.classList.contains('boot') ? { time: 0, n: 0, wait: .25, pct: 0, iris: 0, pace: 1, kick: 0, top: null } : null; let opening = intro;
  const hurry = () => { if (opening) opening.pace = 2.6; };
  for (const on of ['pointerdown', 'wheel', 'keydown']) addEventListener(on, hurry, { passive: true });
  function loading(dt) {
    const o = opening; o.time += dt; o.wait -= dt * o.pace; o.kick *= Math.exp(-9 * dt);
    if (o.time > 6 && !arrived.length) { const f = films.find(f => !f.in); if (f) paint(f, () => blank(f)); } // long enough: its title stands in until the cover comes
    if (arrived.length && o.wait <= 0) { // slow at first, then a riffle
      const f = o.top = arrived.shift(); f.n = o.n++; f.thrown = o.time; o.kick = 1; o.wait = clamp(2.7 / N, .035, .32) * (1.75 - 1.5 * f.n / N);
      capL.innerHTML = `<b>${text(f.d.title)}</b>`; capR.textContent = `${o.n} of ${N} films`;
    }
    o.pct = mix(o.pct, N ? o.n / N * 100 : 100, 1 - Math.exp(-9 * dt));
    if (!o.iris && o.n === N && o.pct > 96 && (!o.top || o.time - o.top.thrown > .42)) { age = 0; root.classList.add('fall'); }
    if (root.classList.contains('fall')) o.iris = Math.min(1, o.iris + dt / 1.25);
    if (o.iris === 1) { opening = null; shown = -1; root.classList.remove('boot', 'fall'); }
  }
  const PILE = () => tall ? -1.25 : 0;
  function pile(f) {
    const k = f.rnd - .5, j = (f.i * .382 + .2) % 1 - .5, h = tall ? Math.min(4.4, W * .92) : Math.min(5.3, W * .42), u = clamp((intro.time - f.thrown) / .55), a = f.n * 2.4 + .6;
    const to = pose(k * .8, j * .5 + PILE(), f.n / N * .5, 0, 0, k * .5, h, .02); return u === 1 ? to : between(pose(Math.cos(a) * W * .62, Math.sin(a) * 6, 7.5, -.5, Math.cos(a) * 1.3, k * 4, h, .5), to, 1 - (1 - u) ** 3);
  }

  function label(scene) {
    const t = tiers[scene - 2]; body.dataset.scene = scene === 0 ? 'open' : scene === 1 ? 'list' : 'tier'; ink(held ? tiers[held.home].dark : t?.dark); caption.classList.toggle('pale', !!t?.dark);
    say(capL, t ? `<b>${text(t.name)}</b> ${rows[scene - 2].length} ${rows[scene - 2].length === 1 ? 'film' : 'films'}` : scene === 0 ? $('.intro').innerHTML : '');
    const f = over ?? null; say(capR, f ? `<b>${text(f.d.title)}</b> ${by ? f.scores[by] ?? '' : f.score ?? ''}` : scene === 0 ? 'Scroll to see the list' : t && rows[scene - 2].length ? 'Scroll to go through them' : '');
    document.querySelectorAll('.bar nav a').forEach((a, i) => i === scene - 2 ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  }

  const card = $('.spot'), at = q => card.querySelector(q); let words2 = 0;
  function introduce(f) { // the old words leave before the new ones come
    spotShown = f; clearTimeout(words2); card.classList.remove('new'); body.classList.toggle('lit', !!f); if (!f) return; if (!held) history.replaceState({ ...history.state, at: f.i }, '');
    const first = !card.dataset.tier || !card.classList.contains('on'); card.classList.remove('on'); words2 = setTimeout(() => {
      const t = tiers[f.tier], all = stops[f.stop]?.group ?? [f], many = all.length > 1, h = at('h3'); card.dataset.tier = t.key; card.classList.toggle('many', many);
      h.textContent = all.map(f => f.d.title).join(', '); at('.by').textContent = many ? '' : [f.d.by, f.d.year].filter(Boolean).join(', '); at('b').textContent = many ? '' : (by ? f.scores[by] : f.score) ?? ''; at('.say').textContent = many ? '' : f.d.note ?? ''; at('.nth').textContent = `${f.at + 1}${many ? ` to ${f.at + all.length}` : ''} of ${f.of}`;
      h.style.fontSize = ''; for (let n = 0, px = parseFloat(getComputedStyle(h).fontSize); n < 24 && (h.scrollWidth > h.clientWidth + 1 || h.offsetHeight > H * (tall ? .13 : .34)); n++) h.style.fontSize = (px *= .94) + 'px';
      card.classList.add('on', 'new');
    }, first ? 200 : 340);
  }
  const wide = f => 'SA'.includes(tiers[f.tier].key), stillOf = f => wide(f) && tall && f.d.tall ? `w780${f.d.tall}` : f.d.still ? `${wide(f) ? 'w1280' : 'w780'}${f.d.still}` : null;
  let shots = [], veil = 0; const inside = tiers.map(() => ({ now: null, old: null, t: 1 }));
  function stills(dt) { // S and A get the whole screen, B and C get the inside of their letter
    for (const f of films) { const first = f.stop && stops[f.stop].group[0] === f, far = first ? Math.abs(f.stop - stop) : 99, from = first && f.tier < 4 && stillOf(f);
      if (far <= 2 && !f.pic && from) { const pic = f.pic = { tex: null, from }; load(`${IMG}${from}?scene`).then(im => jobs.push(() => { if (f.pic !== pic) return; pic.ratio = im.width / im.height; pic.tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, pic.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); soft(gl.TEXTURE_2D); }), () => {}); }
      else if (far > 4 && f.pic && !shots.some(s => s.pic === f.pic) && !inside.some(s => s.now === f.pic || s.old === f.pic)) { if (f.pic.tex) gl.deleteTexture(f.pic.tex); f.pic = null; }
    }
    const pic = spot?.pic?.tex ? spot.pic : null, whole = spot && wide(spot) && stillOf(spot);
    if (whole && pic && shots.at(-1)?.pic !== pic) { shots = shots.filter(s => s.pic !== pic); shots.push({ pic, tier: spot.tier, t: 0, fade: 1 }); }
    for (const s of shots) { s.t = Math.min(1, s.t + dt / 1.25); if (!whole || shots.at(-1).tier !== s.tier && shots.at(-1).t === 1) s.fade = Math.max(0, s.fade - dt / .5); }
    const top = shots.findLastIndex(s => s.t === 1); shots = shots.filter((s, i) => s.fade > 0 && i >= top); veil = mix(veil, whole && shots.length ? 1 : 0, 1 - Math.exp(-6 * dt));
    tiers.forEach((t, i) => { const s = inside[i]; if (spot?.tier === i && !whole && pic && s.now !== pic) { s.old = s.now; s.now = pic; s.t = 0; } s.t = Math.min(1, s.t + dt / 1.1); if (glow[i] < .01 && !spot) s.now = s.old = null; });
  }

  const panel = $('#film');
  let landing = null, after = null; // which film to stand at once one is put back, or where to go instead
  function show(f, push = true) {
    if (held === f || opening) return; const before = held; held = f; spin = spinTo = 0; over = null; canvas.style.cursor = '';
    body.classList.toggle('holding', !!f); panel.hidden = !f;
    if (push) { if (!f) { if (history.state?.film != null) history.back(); else history.replaceState(null, '', '/'); } else history[before ? 'replaceState' : 'pushState']({ film: f.i }, '', f.a.getAttribute('href')); }
    document.title = f ? `${f.d.title}, ${$('.bar .name').textContent}` : $('.bar .name').textContent;
    if (!f) { shown = -1; landing = open >= 0 && before.tier >= 0 ? before : null; return; }
    last = f; hiOn = 0; ink(tiers[f.home].dark); const t = tiers[f.home];
    panel.querySelector('.as').innerHTML = `<b>${t.key}</b> ${text(t.name)}`; const h = panel.querySelector('h2'); h.textContent = f.d.title; fit(h);
    panel.querySelector('.by').textContent = [f.d.by, f.d.year].filter(Boolean).join(', '); panel.querySelector('.say').textContent = f.d.note ?? '';
    panel.querySelector('.sum').innerHTML = f.score ? `<b>${f.score}</b> <span>${text(f.d.verdict ?? '')}</span>` : '<span>Not rated yet.</span>';
    for (const li of panel.querySelectorAll('.bars li')) { const n = f.scores[li.dataset.k]; li.hidden = !n; li.style.setProperty('--v', n ?? 0); li.querySelector('b').textContent = n ?? ''; }
    panel.querySelector('.open').href = f.a.getAttribute('href'); panel.classList.remove('new'); void panel.offsetWidth; panel.classList.add('new'); panel.focus({ preventScroll: true });
    if (f.d.poster) load(`${IMG}w780${f.d.poster}`).then(im => { if (held !== f) return; const [c, g] = paper(780, 1170); fill(g, im, 780, 1170); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, big); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); soft(gl.TEXTURE_2D); hiOn = 1; }, () => {});
  }
  function fit(h) { let size = tall ? innerWidth * .15 : Math.min(innerWidth * .15, innerHeight * .3); const most = tall ? innerHeight * .15 : innerHeight * .3; do { size *= .95; h.style.fontSize = size + 'px'; } while ((h.scrollWidth > h.clientWidth + 1 || h.offsetHeight > most) && size > 22); }
  const move = by => { const all = films.filter(f => f.tier >= 0), i = all.indexOf(held); show(all[(i + by + all.length) % all.length]); };
  panel.querySelector('.prev').onclick = () => move(-1); panel.querySelector('.on').onclick = () => move(1); panel.querySelector('.shut').onclick = () => show(null);
  addEventListener('popstate', () => {
    show(films[history.state?.film] ?? null, false); if (held) return; const i = tiers.findIndex(t => '#' + t.key === location.hash), f = landing, go = after; landing = after = null;
    if (go) go(); else if (f) enter(f.tier, f, 'replace'); else if (i >= 0 && i !== open) enter(i, null, 'none'); else if (i < 0) leave('none');
  });
  const instead = go => { if (held) { show(null); landing = null; after = go; } else go(); };
  addEventListener('keydown', e => { if (!held || $('#index').open) return; if (e.key === 'Escape') show(null); if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1); });
  const sorts = [...document.querySelectorAll('.sort button')];
  for (const b of sorts) b.onclick = () => { by = b.dataset.by; for (const o of sorts) o.setAttribute('aria-pressed', o === b); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); arrange(); timeline(); count(); for (const f of films) f.wait = .9 + f.rnd * .5; };
  for (const a of document.querySelectorAll('.bar nav a')) a.addEventListener('click', e => { e.preventDefault(); instead(() => enter(tiers.findIndex(t => '/#' + t.key === a.getAttribute('href')))); });
  $('.bar .name').addEventListener('click', e => { e.preventDefault(); instead(home); });
  const names = [...document.querySelectorAll('.names button')]; names.forEach((b, i) => { b.onclick = () => enter(i); }); $('.back').onclick = () => leave();
  const count = () => names.forEach((b, i) => { b.hidden = !rows[i].length; b.querySelector('span').textContent = `${rows[i].length} ${rows[i].length === 1 ? 'film' : 'films'}`; });
  const rowAt = y => { const at = 5 - y / H * 10, i = tiers.findLastIndex((t, i) => listTop(i) >= at); return rows[i]?.length ? i : -1; }; let hot = -1;
  capR.onclick = e => { e.preventDefault(); if (Math.round(goal) === 0) jump(1); };
  for (const f of films) f.a.addEventListener('focus', () => { if (f.tier >= 0) enter(f.tier, f); });

  const under = (x, y) => { // the nearest film the pointer is on
    const nx = (x / innerWidth * 2 - 1) * W / 2, ny = (1 - y / H * 2) * 5, e = view.eye, dir = [nx - e[0], ny - e[1], -e[2]]; let hit = null, near = 1e9;
    for (const f of films) { const P = f.now; if (!P || P.show < .5) continue; const o = turned(P.q, e.map((v, i) => v - P.p[i]), -1), d = turned(P.q, dir, -1), k = -o[2] / d[2]; if (k > 0 && k < near && Math.abs(o[0] + d[0] * k) < P.h / 3 && Math.abs(o[1] + d[1] * k) < P.h / 2) { near = k; hit = f; } }
    return hit;
  };
  let grab = null;
  canvas.addEventListener('pointerdown', e => { grab = { x: e.clientX, y: e.clientY, far: 0, from: spinTo }; if (held) canvas.setPointerCapture(e.pointerId); });
  addEventListener('pointermove', e => { mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = 1 - e.clientY / innerHeight * 2; if (e.pointerType === 'mouse') { mouse.cx = e.target === canvas ? e.clientX : -1; mouse.cy = e.clientY; } if (grab) { grab.far = Math.max(grab.far, Math.hypot(e.clientX - grab.x, e.clientY - grab.y)); if (held) spinTo = grab.from + (e.clientX - grab.x) * .011; } });
  addEventListener('pointerup', e => { if (!grab) return; const tap = grab.far < 7; grab = null; if (!tap) { spinTo = Math.round(spinTo / Math.PI) * Math.PI; if (Math.abs(spinTo) % 6.283 > 3) setTimeout(() => { if (!grab) spinTo = Math.round(spinTo / 6.283) * 6.283; }, 900); return; } const f = under(e.clientX, e.clientY); if (held) { if (f !== held) show(null); } else if (goal === 1) { const one = tall ? null : f; enter(one?.tier ?? rowAt(e.clientY), one); /* on a phone the covers are too packed to aim at, so a tap means the tier */ } else if (f) { if (f.stop && f !== spot) jump(f.stop); else show(f); } });
  addEventListener('pointercancel', () => { grab = null; });

  /* ---- drawing ---- */
  function camera() {
    const e = view.eye = [mouse.x * .9, mouse.y * .6, EYE], f = 5 / EYE, l = Math.hypot(...e), z = e.map(v => v / l), xl = Math.hypot(z[2], z[0]), x = [z[2] / xl, 0, -z[0] / xl], y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sx = 1 / (f * W / 10), sy = 1 / f, n = 1, r = 80, a = (r + n) / (n - r), b = 2 * r * n / (n - r), t = [-dot(x, e), -dot(y, e), -dot(z, e)];
    view.vp = new Float32Array([x[0] * sx, y[0] * sy, z[0] * a, -z[0], x[1] * sx, y[1] * sy, z[1] * a, -z[1], x[2] * sx, y[2] * sy, z[2] * a, -z[2], t[0] * sx, t[1] * sy, t[2] * a + b, -t[2]]);
  }
  const band = (top, low, c) => { if (top <= -5 || low >= 5) return; gl.uniform2f(flat.u.y, low / 5, top / 5); gl.uniform3fv(flat.u.c, c); mesh(); };
  const U = sheet.u;
  function film(f, top) {
    const P = f.now; if (P.show < .01) return; const hue = tiers[Math.max(f.tier, 0)].hue;
    gl.uniform4fv(U.q, P.q); gl.uniform2f(U.bend, P.bend * 1.0, clamp(speed * .012, -.03, .03));
    gl.uniform1f(U.kind, 1); gl.uniform3f(U.pos, P.p[0] + .12 * P.h * .5, P.p[1] - .13 * P.h * .5, P.p[2] - .3); gl.uniform3f(U.size, P.h / 1.5 * 1.35, P.h * 1.25, 0); gl.uniform3f(U.tint, .06, .02, .02); gl.uniform4f(U.look, 0, .42 * P.show, 0, 0); mesh();
    const deep = top ? 0 : clamp(-P.p[2] * .05, 0, .42); gl.uniform1f(U.kind, 0); gl.uniform1f(U.layer, f.i); gl.uniform1f(U.blur, top ? 0 : clamp(-P.p[2] * .2 - .4, 0, 1.6)); gl.uniform3fv(U.pos, P.p); gl.uniform3f(U.size, P.h / 1.5, P.h, 0); gl.uniform3fv(U.fog, cur < .5 ? PAPER : hue); gl.uniform4f(U.look, P.sat, P.show, deep, top ? hiMix : 0); mesh();
  }
  let hiMix = 0;
  function solid(tex, x, y, w, h, q, depth, face, side, layers, wipe = 1, art = null) { // lettering with real thickness
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1f(U.kind, 2); gl.uniform4fv(U.q, q); gl.uniform2f(U.bend, 0, 0); gl.uniform3f(U.pos, x, y, 0); gl.uniform4f(U.look, wipe, 1, 0, 0);
    if (art) { const fit = p => { const k = 1400 / 1024 / p.ratio; return [Math.min(1, k), Math.min(1, 1 / k)]; }, old = art.old ?? art.now; gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, art.now.tex); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, old.tex); gl.uniform4f(U.crop, ...fit(art.now), ...fit(old)); }
    for (let i = 0; i <= layers; i++) { const front = i === layers; if (front && art) gl.uniform4f(U.wash, art.amount * (art.old ? 1 : smooth(art.t)), art.old ? smooth(art.t) : 1, art.tier === 2 ? .8 : .12, art.tier === 2 ? .92 : .5); gl.uniform3fv(U.tint, front ? face : side); gl.uniform3f(U.size, w, h, (i / layers - .5) * depth); mesh(); }
    if (art) gl.uniform4f(U.wash, 0, 0, 0, 0);
  }
  const settle = t => smooth((t - .2) / .6); // a scene holds, then moves

  let then = performance.now(), seen = true, lettered = false;
  fonts.then(() => { if (lettered) cut(); }); // it came after all: cut the letters again
  ready.then(() => { cut(); lettered = true; });
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(.05, (now - then) / 1000); then = now; if (!seen || !lettered) return; age += dt; jobs.shift()?.();
    const ease = k => 1 - Math.exp(-k * dt), t = age; if (fresh) { gl.activeTexture(gl.TEXTURE0); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); fresh = false; }
    const before = cur; if (opening) { loading(dt); cur = 0; } else follow(dt); speed = mix(speed, (cur - before) / Math.max(dt, .004) * 2, ease(8));
    mouse.x = mix(mouse.x, mouse.tx, ease(4)); mouse.y = mix(mouse.y, mouse.ty, ease(4)); flood = mix(flood, held ? 1 : 0, ease(held ? 5.5 : 7)); hiMix = mix(hiMix, hiOn, ease(8)); spin = mix(spin, spinTo, ease(9));
    const a = trip.a, b = trip.b, q = p === 1 ? 1 : settle(p), scene = goal; camera();
    if (opening) speed = 0; else if (!held && !grab) { const f = mouse.cx >= 0 && Math.abs(speed) < 1.2 ? under(mouse.cx, mouse.cy) : mouse.cx >= 0 ? null : over; if (f !== over) { over = f; shown = -1; } const row = goal === 1 && mouse.cx >= 0 && scrollY < topOf(1) + H * .1 ? rowAt(mouse.cy) : -1; if (row !== hot) { hot = row; names.forEach((b, i) => b.classList.toggle('hot', i === hot)); } canvas.style.cursor = f || hot >= 0 ? 'pointer' : ''; }
    if (!opening && !held) { if (scene !== shown) { shown = scene; label(scene); } if (spot !== spotShown) introduce(spot); const t = tiers[scene - 2]; if (t) ink(t.dark || shots.length > 1 || shots[0]?.t > .42 && shots[0].fade > .6); }
    stills(dt); tiers.forEach((x, i) => { glow[i] = mix(glow[i], spot?.tier === i ? 1 : 0, ease(5)); });
    body.classList.toggle('rest', p > .8); body.classList.toggle('end', scrollY > (end + .3) * H);

    const dark = opening && !root.classList.contains('fall'), t0 = opening ? opening.iris : 1, R = Math.hypot(canvas.width, canvas.height) * .62 * smooth(t0) ** 1.25, iris = [canvas.width / 2, canvas.height * (.5 + PILE() / 10), R];
    for (const f of films) {
      if (opening && f.n === undefined) continue; if (dark) { f.now = pile(f); continue; }
      let P = between(place(f, a, t), place(f, b, t), a && b ? q : smooth(q * 1.35 - f.i / films.length * .35)), rate = 11;
      f.hover = mix(f.hover, over === f && !held && !spot ? 1 : 0, ease(9));
      const on = !!spot && stops[stop].group.includes(f), had = f.lit ?? 0; if (on !== !!f.on) { f.on = on; f.side = on ? way : -way; if (on && veil > .5) f.lit = Math.max(had, .32); } f.lit = clamp((f.lit ?? 0) + (on ? dt / 1.05 : -dt / 1.1)); const lit = f.lit ** 2 * f.lit * (f.lit * (f.lit * 6 - 15) + 10);
      if (f.tier >= 0 && cur > 1.2) { // the rest step back for whoever has the light
        const back = glow[f.tier] * (1 - lit); if (back > .01) P = between(P, { ...P, p: [P.p[0] * 1.3, Math.max(P.p[1] * 1.1, tiers[f.tier].key === 'F' ? (tall ? -1.1 : -2) : tall ? -.5 : -.9), P.p[2] * .3 - 4] }, back); // and clear of the words
        if (lit > .001) { P = between(P, spotlit(f, t), lit); P.p[0] += Math.sin(lit * 3.1416) * f.side * Math.min(3.4, W * .22); if (veil > .01) P.show *= mix(1, smooth((P.p[2] - .9) / 1.9), veil); } // one leaves to a side as the other comes in from across
      }
      if (held === f) { const z = 4, k = (EYE - z) / EYE; P = tall ? pose(0, 2.25 * k, z, -mouse.y * .1, spin + mouse.x * .2 - .16, 0, 4.1 * k, .03) : pose(W * .255 * k, -.1, z, -mouse.y * .14, spin + mouse.x * .28 - .2, .02, 7.7 * k, .03); rate = 6.5; }
      else if (f === last && flood > .02) rate = 6.5;
      if (f.wait > 0) { f.wait -= dt; rate = 3.2 + (1.4 - f.wait) * 3; }
      f.now = f.now ? between(f.now, P, ease(rate)) : P;
    }

    gl.clearColor(...(opening ? NIGHT : PAPER), 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(flat.p);
    if (opening && R > 0) { gl.uniform3fv(flat.u.iris, iris); band(5, -5, PAPER); } gl.uniform3f(flat.u.iris, 0, 0, 0);
    const line = i => mix(edge(a, i), edge(b, i), q); tiers.forEach((x, i) => band(line(i), i === tiers.length - 1 ? -5 : line(i + 1), x.hue));
    gl.useProgram(sheet.p); gl.uniform1i(U.art, 0); gl.uniform1i(U.big, 1); gl.uniform1i(U.ink, 2); gl.uniform1i(U.pic, 3); gl.uniform1i(U.was, 4); gl.uniformMatrix4fv(U.vp, false, view.vp); gl.uniform3fv(U.eye, view.eye); gl.uniform3f(U.iris, 0, 0, 0);
    const things = films.filter(f => f.now && (f !== last || flood < .02)).map(f => ({ z: f.now.p[2], go: () => film(f) }));
    const within = (sign, draw) => () => { if (opening) gl.uniform3f(U.iris, iris[0], iris[1], sign * Math.max(sign < 0 ? R - 2 : R, .01)); draw(); gl.uniform3f(U.iris, 0, 0, 0); };
    const gone = b === 0 ? a === 0 ? 0 : 1 - q : a === 0 ? q : 1; if (gone < 1 && !dark) { const y = gone * 11, turn = quat(-mouse.y * .1, mouse.x * .2 + Math.sin(t * .35) * .05, 0), w = intro ? 2 : smooth((age - .15) / 1.1); things.push({ z: 0, go: within(1, () => solid(headline.tex, 0, y + (tall ? 1.15 : .6) - (1 - Math.min(w, 1)) * 2.5, headline.w, headline.h, turn, .55, INK, tiers[0].hue, tall ? 9 : 16, w * 1.02)) }); }
    if (opening) { // how far along, one digit each side of the pile
      const n = Math.min(99, Math.floor(opening.pct)), h = Math.min(7.6, W * (tall ? .58 : .36)) * (1 + opening.kick * .025), x = W * (tall ? .22 : .32), y = tall ? 2.95 : 0;
      [Math.floor(n / 10), n % 10].forEach((d, i) => things.push({ z: -.1, go: within(-1, () => solid(digits[d], (i * 2 - 1) * x, y, h * 720 / 512, h, quat(-mouse.y * .12, mouse.x * .2 + (i ? -.3 : .3), 0), h * .13, PAPER, tiers[0].hue, tall ? 12 : 22)) }));
    }
    tiers.forEach((x, i) => {
      const A = letterAt(i, a), B = letterAt(i, b), y = mix(A.y, B.y, q) + (tall ? glow[i] * .75 : 0), h = mix(A.h, B.h, q), e = phase(i); if (Math.abs(y) > 5 + h * .62) return;
      const large = clamp((h - 1.2) / 4), r = quat(-mouse.y * .16 * large, (mouse.x * .3 + Math.sin(t * .4 + i) * .1 - .2 + clamp(e, -1, 1) * .75 * clamp(cur - 1)) * large, mix(A.r, B.r, q));
      const dim = glow[i] * large, tone = (c, k) => c.map((v, n) => mix(v, x.hue[n] * k, dim)), face = tone(x.dark ? [.25, .24, .235] : INK, x.dark ? 1.5 : .86), side = tone(x.dark ? [.03, .03, .03] : x.hue.map(v => v * .5), x.dark ? .8 : .74); things.push({ z: large > .2 ? 0 : .1, go: () => solid(x.tex, mix(A.x, B.x, q), y, h * 1400 / 1024, h, r, h * .15, face, side, large > .2 ? tall ? 16 : 30 : 3, 1, inside[i].now && dim > .01 ? { ...inside[i], amount: dim, tier: i } : null) });
    });
    const size = Math.hypot(canvas.width, canvas.height); for (const s of shots) things.push({ z: 1, go: () => { // the next still opens over the one before
      const open = smooth(s.t), ratio = canvas.width / canvas.height / s.pic.ratio, zoom = .88 + .08 * open; gl.useProgram(full.p); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, s.pic.tex); gl.uniform1i(full.u.pic, 3);
      gl.uniform3f(full.u.iris, canvas.width / 2, canvas.height * (tall ? .635 : .49), size * .95 * open); gl.uniform1f(full.u.fade, s.fade); gl.uniform4f(full.u.tone, ...tiers[s.tier].hue, tiers[s.tier].key === 'S' ? 0 : 1); gl.uniform4f(full.u.crop, Math.min(1, ratio) * zoom, Math.min(1, 1 / ratio) * zoom, mouse.x * .012, -mouse.y * .012); mesh(); gl.useProgram(sheet.p);
    } });
    things.sort((m, n) => m.z - n.z); for (const x of things) x.go();
    if (flood > .02) { gl.useProgram(flat.p); band(-5 + 10 * (held ? smooth(flood * 1.12) : smooth(flood)), -5, tiers[last.home].hue); gl.useProgram(sheet.p); film(last, true); }
  }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe($('#run'));
  addEventListener('resize', () => { const i = stop; resize(); if (scrollY <= topOf(stops.length - 1) + 2) jump(i); if (held) fit(panel.querySelector('h2')); });
  body.classList.add('three'); arrange(); resize();
  history.scrollRestoration = 'manual'; count(); root.classList.add('pegged');
  const want = tiers.findIndex(t => '#' + t.key === location.hash), seenLast = films[history.state?.at];
  if (want >= 0) { enter(want, seenLast?.tier === want ? seenLast : null, 'none'); goal = sceneOf(want); settled(goal); age = 3; } else if (history.state?.list && !intro) { stand(1); goal = 1; settled(1); age = 3; } else stand(0);
  requestAnimationFrame(frame);
}
