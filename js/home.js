// ============================================================================
//  home.js : the home screen (landscape)
//  Title with blood dripping from K, E, S, S, a sword flourish, embers,
//  a dead train in the fog, and game-style buttons.
//
//  usage:  const home = createHome({ onPlay: () => opening.start() });
// ============================================================================

// ---------- things you can change ----------
const TITLE_TOP = 'ESCAPE';
const TITLE_MID = 'from';
const TITLE_MAIN = 'DARKNESS';
const TAGLINE = 'THE DARKNESS ENVIRONMENT';
const DRIP_LETTERS = ['K', 'E', 'S'];   // every one of these letters in the main word bleeds
function getGfx() { try { return localStorage.getItem('gfx'); } catch (e) { return null; } }
const EMBER_COUNT = getGfx() === 'low' ? 25 : 70;

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cinzel+Decorative:wght@700;900&family=Cinzel:wght@500;700&display=swap');

.hm-root{position:fixed;inset:0;z-index:1100;overflow:hidden;background:#000;color:#d9cfc4;
  font-family:'Cinzel',Georgia,'Times New Roman',serif;user-select:none;-webkit-user-select:none;touch-action:manipulation;
  transition:opacity .9s ease}
.hm-root.hm-out{opacity:0;pointer-events:none}
.hm-canvas{position:absolute;inset:0;width:100%;height:100%}
.hm-vig{position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(ellipse at 50% 48%,rgba(70,0,6,.0) 18%,rgba(0,0,0,.94) 100%)}

.hm-stage{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:clamp(6px,2.2vh,22px);padding:0 4vw}

/* ---------- title ---------- */
.hm-title{display:flex;flex-direction:column;align-items:center;line-height:1;
  filter:drop-shadow(0 0 18px rgba(200,10,20,.55)) drop-shadow(0 3px 0 rgba(0,0,0,.9))}
.hm-top{font-family:'Cinzel Decorative','Cinzel',Georgia,serif;font-weight:700;font-size:clamp(20px,8.5vh,64px);
  letter-spacing:.42em;margin-right:-.42em}
.hm-mid{font-family:'Cinzel Decorative','Cinzel',Georgia,serif;font-style:italic;font-weight:700;
  font-size:clamp(11px,3.6vh,26px);letter-spacing:.3em;margin:.2em 0 .1em;color:#8f1017}
.hm-main{font-family:'Cinzel Decorative','Cinzel',Georgia,serif;font-weight:900;
  font-size:clamp(40px,19vh,150px);letter-spacing:.03em;white-space:nowrap}
.hm-red{display:inline-block;position:relative;
  background:linear-gradient(180deg,#ff3b40 0%,#d4141c 42%,#7a050b 78%,#3d0206 100%);
  -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent}

/* a thin bright edge that sweeps across the big word, like light running along a blade */
.hm-main{position:relative}
.hm-main::after{content:'';position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen;
  background:linear-gradient(105deg,transparent 40%,rgba(255,220,210,.5) 50%,transparent 60%);
  background-size:250% 100%;background-position:130% 0;
  -webkit-mask:linear-gradient(#000,#000);animation:hmShine 7s ease-in-out 2.5s infinite;opacity:.55}
@keyframes hmShine{0%{background-position:130% 0}35%,100%{background-position:-60% 0}}

/* blood */
.hm-drip{position:absolute;top:80%;width:var(--w);height:0;border-radius:0 0 var(--w) var(--w);
  background:linear-gradient(180deg,#b00d15,#6d040a);
  -webkit-text-fill-color:initial;opacity:0;pointer-events:none;
  animation:hmDrip var(--dur) cubic-bezier(.45,.05,.55,.95) var(--delay) infinite}
.hm-drip::after{content:'';position:absolute;left:50%;bottom:calc(var(--w) * -.9);width:calc(var(--w) * 1.9);
  height:calc(var(--w) * 2.3);transform:translateX(-50%);background:#6d040a;
  border-radius:50% 50% 50% 50% / 38% 38% 62% 62%}
@keyframes hmDrip{
  0%{height:0;opacity:0;transform:translateY(0)}
  6%{opacity:1}
  62%{height:var(--len);opacity:1;transform:translateY(0)}
  80%{height:var(--len);opacity:1;transform:translateY(0)}
  100%{height:var(--len);opacity:0;transform:translateY(calc(var(--len) * .9))}
}
.hm-pool{position:absolute;left:50%;top:84%;width:70%;height:5px;transform:translateX(-50%);
  background:radial-gradient(ellipse,rgba(120,4,10,.55),rgba(0,0,0,0) 70%);pointer-events:none}

/* ---------- sword flourish ---------- */
.hm-sword{width:min(66vw,560px);height:auto;overflow:visible;
  filter:drop-shadow(0 0 6px rgba(190,10,20,.5))}

.hm-tag{font-size:clamp(9px,2.3vh,15px);letter-spacing:.36em;text-transform:uppercase;color:#7a2a2e;
  text-shadow:0 0 8px #000;margin-right:-.36em}

/* ---------- menu ---------- */
.hm-menu{display:flex;gap:clamp(10px,2vw,22px);align-items:center;margin-top:clamp(2px,1.4vh,14px)}
.hm-btn{position:relative;cursor:pointer;border:0;background:none;color:inherit;font:inherit;
  padding:clamp(9px,2.1vh,16px) clamp(22px,4vw,44px);letter-spacing:.3em;font-weight:700;
  font-size:clamp(11px,2.6vh,17px);text-transform:uppercase;
  clip-path:polygon(14px 0,100% 0,calc(100% - 14px) 100%,0 100%);
  background:linear-gradient(180deg,rgba(40,18,20,.9),rgba(12,5,6,.95));
  transition:transform .15s ease,filter .2s ease,color .2s ease;
  -webkit-tap-highlight-color:transparent}
.hm-btn::before{content:'';position:absolute;inset:0;clip-path:inherit;pointer-events:none;
  box-shadow:inset 0 0 0 1px rgba(160,20,28,.8)}
.hm-btn:hover,.hm-btn:focus-visible{color:#fff;filter:drop-shadow(0 0 10px rgba(230,20,30,.75));outline:none}
.hm-btn:active{transform:scale(.96)}
.hm-play{padding:clamp(11px,2.8vh,20px) clamp(40px,8vw,90px);font-size:clamp(14px,3.4vh,22px);
  background:linear-gradient(180deg,#b0121a,#5e060b);color:#fff;
  animation:hmBeat 2.4s ease-in-out infinite}
.hm-play::before{box-shadow:inset 0 0 0 1px rgba(255,120,120,.55),inset 0 0 14px rgba(0,0,0,.5)}
@keyframes hmBeat{0%,100%{filter:drop-shadow(0 0 6px rgba(220,20,30,.4))}50%{filter:drop-shadow(0 0 16px rgba(255,30,40,.85))}}

.hm-foot{position:absolute;left:0;right:0;bottom:2.2vh;text-align:center;font-size:clamp(8px,1.8vh,12px);
  letter-spacing:.3em;color:#5b5049;text-transform:uppercase;pointer-events:none}

/* ---------- rotate notice (portrait) ---------- */
.hm-rot{position:absolute;inset:0;z-index:5;background:#030102;display:none;flex-direction:column;
  align-items:center;justify-content:center;gap:22px;text-align:center;letter-spacing:.25em;
  font-size:14px;text-transform:uppercase;color:#b9aea5}
.hm-rot i{display:block;width:46px;height:80px;border:3px solid #b3121b;border-radius:8px;
  animation:hmTurn 2.4s ease-in-out infinite}
@keyframes hmTurn{0%,25%{transform:rotate(0)}60%,100%{transform:rotate(-90deg)}}
@media (orientation:portrait){.hm-rot{display:flex}}

@media (prefers-reduced-motion:reduce){
  .hm-drip{animation:none;height:var(--len);opacity:1}
  .hm-main::after,.hm-play{animation:none}
}
`;

const rand = (a, b) => a + Math.random() * (b - a);

// a long blade going out to the left and right, curved guard and a red stone in the middle
function swordSVG() {
  return `
<svg class="hm-sword" viewBox="0 0 600 46" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="hmBladeL" x1="1" y1="0" x2="0" y2="0">
      <stop offset="0" stop-color="#f2f5f8"/><stop offset=".55" stop-color="#9aa4ad"/><stop offset="1" stop-color="#9aa4ad" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="hmBladeR" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#f2f5f8"/><stop offset=".55" stop-color="#9aa4ad"/><stop offset="1" stop-color="#9aa4ad" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="hmGuard" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#d0222b"/><stop offset="1" stop-color="#5a050a"/>
    </linearGradient>
    <linearGradient id="hmGlint" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <!-- blades -->
  <path d="M276 20 L10 23 L276 26 Z" fill="url(#hmBladeL)"/>
  <path d="M324 20 L590 23 L324 26 Z" fill="url(#hmBladeR)"/>
  <path d="M276 22.4 L40 23 L276 23.6 Z" fill="#fff" opacity=".55"/>
  <path d="M324 22.4 L560 23 L324 23.6 Z" fill="#fff" opacity=".55"/>
  <!-- curved flourishes under the blades -->
  <path d="M262 30 C226 40 190 42 150 36 C128 33 112 36 104 44" fill="none" stroke="#9c0f17" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M338 30 C374 40 410 42 450 36 C472 33 488 36 496 44" fill="none" stroke="#9c0f17" stroke-width="1.6" stroke-linecap="round"/>
  <circle cx="104" cy="44" r="2.2" fill="#c3161f"/><circle cx="496" cy="44" r="2.2" fill="#c3161f"/>
  <!-- curved crossguard -->
  <path d="M268 14 C282 20 290 14 300 4 C310 14 318 20 332 14 C322 30 312 28 300 42 C288 28 278 30 268 14 Z" fill="url(#hmGuard)" stroke="#e7a0a0" stroke-width=".8" stroke-opacity=".6"/>
  <path d="M252 23 C262 17 268 17 272 23 C268 29 262 29 252 23 Z" fill="#7d0910"/>
  <path d="M348 23 C338 17 332 17 328 23 C332 29 338 29 348 23 Z" fill="#7d0910"/>
  <!-- stone -->
  <path d="M300 15 L306 23 L300 31 L294 23 Z" fill="#ff4a50"/>
  <path d="M300 15 L306 23 L300 23 Z" fill="#fff" opacity=".35"/>
  <!-- light running along the blade -->
  <rect x="0" y="20" width="90" height="6" fill="url(#hmGlint)" opacity=".9">
    <animate attributeName="x" values="-90;600;600" keyTimes="0;.5;1" dur="6s" begin="1.5s" repeatCount="indefinite"/>
  </rect>
</svg>`;
}

// the main word: every letter is its own span, K / E / S get blood
function buildMainWord() {
  const wrap = document.createElement('div');
  wrap.className = 'hm-main';
  wrap.setAttribute('aria-label', TITLE_MAIN);
  [...TITLE_MAIN].forEach((ch) => {
    const s = document.createElement('span');
    s.className = 'hm-red';
    s.textContent = ch;
    if (DRIP_LETTERS.includes(ch)) {
      const n = Math.random() < 0.5 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const d = document.createElement('i');
        d.className = 'hm-drip';
        d.style.left = rand(22 + i * 26, 38 + i * 30).toFixed(0) + '%';
        d.style.setProperty('--w', rand(3, 5.5).toFixed(1) + 'px');
        d.style.setProperty('--len', rand(18, 46).toFixed(0) + 'px');
        d.style.setProperty('--dur', rand(5.5, 9).toFixed(1) + 's');
        d.style.setProperty('--delay', rand(0, 5).toFixed(1) + 's');
        s.appendChild(d);
      }
    }
    wrap.appendChild(s);
  });
  return wrap;
}

// ---------- animated background: fog, embers, a dead train ----------
function startBackground(canvas) {
  const g = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, raf = 0, last = performance.now(), t = 0;
  const embers = [];
  const mk = (init) => ({
    x: Math.random(), y: init ? Math.random() : 1.05, r: rand(0.6, 2.2), v: rand(0.02, 0.07),
    sw: rand(0.4, 1.4), ph: rand(0, 6.28), a: rand(0.25, 0.9),
  });
  for (let i = 0; i < EMBER_COUNT; i++) embers.push(mk(true));

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now; t += dt;
    g.clearRect(0, 0, W, H);

    // sky: black with a blood-red glow low in the middle
    // a slow heartbeat in the red light
    const pulse = 0.82 + 0.18 * Math.sin(t * 1.3) * Math.sin(t * 0.37 + 1);

    // a dim blood moon high behind the title
    const mx = W * 0.5, my = H * 0.3, mr = Math.min(W, H) * 0.42;
    const moon = g.createRadialGradient(mx, my, 0, mx, my, mr);
    moon.addColorStop(0, `rgba(190,6,14,${0.34 * pulse})`);
    moon.addColorStop(0.5, `rgba(100,2,8,${0.2 * pulse})`);
    moon.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = moon; g.fillRect(0, 0, W, H);

    // red glow low on the horizon
    const sky = g.createRadialGradient(W * 0.5, H * 0.86, 0, W * 0.5, H * 0.86, Math.max(W, H) * 0.65);
    sky.addColorStop(0, `rgba(210,8,16,${0.6 * pulse})`);
    sky.addColorStop(0.4, `rgba(100,2,8,${0.38 * pulse})`);
    sky.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);

    // the dead train: a low black strip with a few windows that are still lit
    const gy = H * 0.86;
    g.fillStyle = '#050304';
    g.fillRect(0, gy, W, H - gy);
    const th = H * 0.1, ty = gy - th;
    g.fillStyle = '#0a0607';
    g.fillRect(0, ty, W, th);
    const ww = Math.max(14, W * 0.03), gap = ww * 0.9;
    let i = 0;
    for (let x = -((t * 6) % (ww + gap)); x < W; x += ww + gap, i++) {
      const alive = (i * 7) % 11 < 2;
      const flick = alive ? (Math.sin(t * 9 + i) * Math.sin(t * 3.1 + i * 2) > -0.2 ? 1 : 0.1) : 0;
      if (flick > 0.05) {
        g.fillStyle = `rgba(255,30,24,${0.6 * flick})`;
        g.fillRect(x, ty + th * 0.25, ww, th * 0.38);
      } else {
        g.fillStyle = 'rgba(30,14,16,.9)';
        g.fillRect(x, ty + th * 0.25, ww, th * 0.38);
      }
    }
    g.fillStyle = '#18090b';                    // rails
    g.fillRect(0, gy, W, 2);

    // fog layers
    for (let k = 0; k < 3; k++) {
      const fx = ((t * (8 + k * 5) + k * 300) % (W * 1.6)) - W * 0.3;
      const fg = g.createRadialGradient(fx, H * (0.7 + k * 0.08), 0, fx, H * (0.7 + k * 0.08), W * 0.4);
      fg.addColorStop(0, `rgba(160,6,14,${0.2 - k * 0.04})`);
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = fg; g.fillRect(0, 0, W, H);
    }

    // embers drift upward
    for (const e of embers) {
      e.y -= e.v * dt;
      e.x += Math.sin(t * e.sw + e.ph) * 0.0004;
      if (e.y < -0.05) Object.assign(e, mk(false));
      const px = e.x * W, py = e.y * H;
      const tw = 0.6 + 0.4 * Math.sin(t * 3 + e.ph);
      g.fillStyle = `rgba(255,${Math.round(14 + 30 * tw)},22,${e.a * tw * 0.85})`;
      g.beginPath(); g.arc(px, py, e.r, 0, 6.283); g.fill();
      g.fillStyle = `rgba(255,10,14,${e.a * tw * 0.14})`;
      g.beginPath(); g.arc(px, py, e.r * 4, 0, 6.283); g.fill();
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
}


// ---------- fullscreen (works on Android Chrome and desktop; iPhone does not allow it) ----------
const fsEl = () => document.documentElement;
const canFullscreen = () => !!(fsEl().requestFullscreen || fsEl().webkitRequestFullscreen);
const inFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

// must be called from inside a tap / click. Lands in fullscreen first, THEN locks landscape
// (the lock is refused when the page is not fullscreen yet, which was the old bug)
function enterFullscreen() {
  const req = fsEl().requestFullscreen || fsEl().webkitRequestFullscreen;
  if (!req || inFullscreen()) return Promise.resolve(inFullscreen());
  let p;
  try { p = req.call(fsEl(), { navigationUI: 'hide' }); } catch (e) { return Promise.resolve(false); }
  return Promise.resolve(p)
    .then(() => {
      try {
        const o = screen.orientation;
        if (o && o.lock) return o.lock('landscape').catch(() => {});
      } catch (e) { /* not supported */ }
      return null;
    })
    .then(() => true, () => false);
}

// if fullscreen did not start (or the player swipes out of it), a small button brings it back
let pillMounted = false;
function mountFullscreenPill() {
  if (pillMounted || !canFullscreen() || !matchMedia('(pointer: coarse)').matches) return;
  pillMounted = true;
  const b = document.createElement('button');
  b.textContent = 'Tap for fullscreen';
  b.style.cssText =
    'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:3000;padding:8px 22px;border:0;' +
    "color:#fff;font:700 12px 'Cinzel',Georgia,serif;letter-spacing:.2em;text-transform:uppercase;" +
    'clip-path:polygon(9px 0,100% 0,calc(100% - 9px) 100%,0 100%);' +
    'background:linear-gradient(180deg,#a3101a,#4e050a);box-shadow:inset 0 0 0 1px rgba(255,130,130,.5);' +
    'touch-action:manipulation;-webkit-tap-highlight-color:transparent;display:none';
  const sync = () => { b.style.display = inFullscreen() ? 'none' : 'block'; };
  b.addEventListener('click', () => { enterFullscreen().then(sync); });
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  document.body.appendChild(b);
  setTimeout(sync, 600);   // give the fullscreen request a moment before judging it
}

// ============================================================================
export function createHome({ onPlay = null } = {}) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.className = 'hm-root';

  const canvas = document.createElement('canvas');
  canvas.className = 'hm-canvas';
  const vig = document.createElement('div');
  vig.className = 'hm-vig';

  const stage = document.createElement('div');
  stage.className = 'hm-stage';

  const title = document.createElement('div');
  title.className = 'hm-title';
  const top = document.createElement('div');
  top.className = 'hm-top hm-red';
  top.textContent = TITLE_TOP;
  const mid = document.createElement('div');
  mid.className = 'hm-mid';
  mid.textContent = TITLE_MID;
  const main = buildMainWord();
  const pool = document.createElement('div');
  pool.className = 'hm-pool';
  main.appendChild(pool);
  title.append(top, mid, main);

  const sword = document.createElement('div');
  sword.innerHTML = swordSVG();
  sword.style.display = 'flex';

  const tag = document.createElement('div');
  tag.className = 'hm-tag';
  tag.textContent = TAGLINE;

  const menu = document.createElement('div');
  menu.className = 'hm-menu';
  const playBtn = document.createElement('button');
  playBtn.className = 'hm-btn hm-play';
  playBtn.textContent = 'Play';
  const fsBtn = document.createElement('button');
  fsBtn.className = 'hm-btn';
  fsBtn.textContent = 'Fullscreen';
    const gfxBtn = document.createElement('button');
  gfxBtn.className = 'hm-btn';
  const GFX_ORDER = ['auto', 'low', 'medium', 'high'];
  const gfxLabel = () => `Graphics: ${getGfx() || 'auto'}`;
  gfxBtn.textContent = gfxLabel();
  gfxBtn.addEventListener('click', () => {
    const cur = getGfx() || 'auto';
    const next = GFX_ORDER[(GFX_ORDER.indexOf(cur) + 1) % GFX_ORDER.length];
    try {
      if (next === 'auto') localStorage.removeItem('gfx');
      else localStorage.setItem('gfx', next);
    } catch (e) { /* storage blocked */ }
    gfxBtn.textContent = gfxLabel();
    setTimeout(() => location.reload(), 250);   // the renderer is built once, so it restarts with the new level
  });
  menu.append(playBtn, gfxBtn, fsBtn);

  stage.append(title, sword, tag, menu);

  const foot = document.createElement('div');
  foot.className = 'hm-foot';
  foot.textContent = 'Headphones recommended';

  const rot = document.createElement('div');
  rot.className = 'hm-rot';
  rot.innerHTML = '<i></i><div>Rotate your phone<br>to play</div>';

  root.append(canvas, vig, stage, foot, rot);
  document.body.appendChild(root);

  const stopBg = startBackground(canvas);
  let gone = false;

  const goFullscreen = () => enterFullscreen();

  function remove() {
    if (gone) return;
    gone = true;
    root.classList.add('hm-out');
    setTimeout(() => { stopBg(); root.remove(); style.remove(); }, 1000);
  }

  playBtn.addEventListener('click', () => {
    if (gone) return;
    goFullscreen();            // runs inside the tap, so the browser allows it
    mountFullscreenPill();     // a backup button, in case fullscreen was refused
    if (onPlay) onPlay();      // starts the opening (also inside the tap, so audio can start)
    remove();
  });
  fsBtn.addEventListener('click', goFullscreen);

  return { remove, root };
}
