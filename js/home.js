// ============================================================================
//  home.js : the home screen (landscape)
//  Title soaked in blood: streaks running down the letters, spatter, and real
//  viscous drips (swell, run, stall, drop) drawn on a canvas, a sword flourish,
//  embers, a dead train in the fog, and game-style buttons.
//
//  usage:  const home = createHome({ onPlay: () => opening.start() });
// ============================================================================

// ---------- things you can change ----------
const TITLE_TOP = 'ESCAPE';
const TITLE_MID = 'from';
const TITLE_MAIN = 'DARKNESS';
const TAGLINE = 'THE DARKNESS ENVIRONMENT';
const DRIP_TOP = ['C', 'P'];          // letters of ESCAPE that bleed
const DRIP_MAIN = ['R', 'K', 'S'];    // letters of DARKNESS that bleed  ("from" never bleeds)
function getGfx() { try { return localStorage.getItem('gfx'); } catch (e) { return null; } }
// the endings the player has found (saved by main.js under the same key)
function getEndings() {
  try {
    const list = JSON.parse(localStorage.getItem('endingsFound') || '[]');
    return Array.isArray(list) ? list : [];
  } catch (e) { return []; }
}
const EMBER_COUNT = getGfx() === 'low' ? 25 : 70;

// fine grit used inside the letters so the red looks caked and uneven, not like a flat gradient
const GRIT_SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'>" +
  "<filter id='n' x='0' y='0' width='100%' height='100%'>" +
  "<feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/>" +
  "<feColorMatrix values='0 0 0 0 .08  0 0 0 0 0  0 0 0 0 0  0 0 0 1.7 -.66'/></filter>" +
  "<rect width='160' height='160' filter='url(#n)'/></svg>";
const GRIT = `url("data:image/svg+xml;utf8,${encodeURIComponent(GRIT_SVG)}")`;

// roughens the edges of the letters a little, like torn / eroded paint
const ROUGH_SVG =
  '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
  '<filter id="hmRough" x="-4%" y="-4%" width="108%" height="108%">' +
  '<feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="7" result="n"/>' +
  '<feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G"/>' +
  '</filter></defs></svg>';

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
.hm-titlewrap{position:relative;display:flex;flex-direction:column;align-items:center;
  gap:clamp(6px,2.2vh,22px)}
.hm-blood{position:absolute;left:0;top:0;pointer-events:none}
.hm-bl{display:inline-block;width:0;height:0;vertical-align:baseline}   /* measures the text baseline */

.hm-title{display:flex;flex-direction:column;align-items:center;line-height:1;
  filter:drop-shadow(0 0 16px rgba(120,0,8,.6)) drop-shadow(0 3px 1px rgba(0,0,0,.95))}
.hm-top{font-family:'Cinzel Decorative','Cinzel',Georgia,serif;font-weight:700;font-size:clamp(20px,8.5vh,64px);
  letter-spacing:.42em;margin-right:-.42em;white-space:nowrap}
.hm-mid{font-family:'Cinzel Decorative','Cinzel',Georgia,serif;font-style:italic;font-weight:700;
  font-size:clamp(11px,3.6vh,26px);letter-spacing:.3em;margin:.2em 0 .1em;color:#6e0c12}
.hm-main{font-family:'Cinzel Decorative','Cinzel',Georgia,serif;font-weight:900;position:relative;
  font-size:clamp(40px,19vh,150px);letter-spacing:.03em;white-space:nowrap}

/* the letters are forged steel: bright top edge, a dark "fuller" line through the middle,
   so the blood on top of them stands out */
.hm-red{display:inline-block;position:relative;filter:url(#hmRough);
  background:
    ${GRIT} 0 0/160px 160px,
    linear-gradient(180deg,rgba(255,255,255,.7) 0%,rgba(255,255,255,0) 9%),
    linear-gradient(180deg,#e2e8ee 0%,#a3aeb7 27%,#5d6872 48%,#1d2329 51%,#4f5a63 66%,#14181d 100%);
  -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;
  -webkit-text-stroke:.6px rgba(230,240,248,.3)}

/* light running along the steel */
.hm-main::after{content:'';position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen;
  background:linear-gradient(105deg,transparent 40%,rgba(255,255,255,.6) 50%,transparent 60%);
  background-size:250% 100%;background-position:130% 0;
  -webkit-mask:linear-gradient(#000,#000);animation:hmShine 6s ease-in-out 2s infinite;opacity:.6}
@keyframes hmShine{0%{background-position:130% 0}35%,100%{background-position:-60% 0}}

/* ---------- sword ---------- */
.hm-sword{width:min(72vw,640px);height:auto;overflow:visible;
  filter:drop-shadow(0 0 6px rgba(190,10,20,.5))}

.hm-tag{font-size:clamp(9px,2.3vh,15px);letter-spacing:.36em;text-transform:uppercase;color:#7a2a2e;
  text-shadow:0 0 8px #000;margin-right:-.36em}

  /* ---------- endings found ---------- */
.hm-ends{display:flex;align-items:center;gap:12px;font-size:clamp(9px,2.1vh,14px);letter-spacing:.3em;
  text-transform:uppercase;color:#7a2a2e;text-shadow:0 0 8px #000}
.hm-ends i{display:inline-block;width:clamp(8px,1.8vh,12px);height:clamp(8px,1.8vh,12px);
  transform:rotate(45deg);border:1px solid rgba(160,20,28,.8);background:transparent}
.hm-ends i.on{background:#c3161f;box-shadow:0 0 8px rgba(230,20,30,.8)}

/* ---------- menu ---------- */
.hm-menu{display:flex;flex-wrap:wrap;justify-content:center;gap:clamp(10px,2vw,22px);align-items:center;margin-top:clamp(2px,1.4vh,14px)}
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
  .hm-main::after,.hm-play{animation:none}
}

/* ---------- cinematic reveal ---------- */
.hm-canvas{animation:hmBgIn 2.4s ease both}
@keyframes hmBgIn{from{opacity:0}to{opacity:1}}

/* light rays passing across the screen, plus drifting smoke */
.hm-ray{position:absolute;top:-20%;left:0;height:140%;width:12vw;pointer-events:none;opacity:0;
  mix-blend-mode:screen;background:linear-gradient(90deg,transparent,rgba(255,60,50,.28),transparent);
  transform:translateX(-30vw) rotate(24deg);animation:hmRayPass 7s ease-in-out infinite}
@keyframes hmRayPass{
  0%{opacity:0;transform:translateX(-30vw) rotate(24deg)}15%{opacity:1}
  85%{opacity:1}100%{opacity:0;transform:translateX(130vw) rotate(24deg)}}

.hm-smoke{position:absolute;inset:-10%;pointer-events:none;opacity:0;
  background:radial-gradient(ellipse at 30% 60%,rgba(120,10,16,.25),transparent 55%),
  radial-gradient(ellipse at 70% 40%,rgba(90,6,12,.22),transparent 55%);
  animation:hmSmokeIn 2s ease 1s both,hmDrift 18s ease-in-out infinite alternate}
@keyframes hmSmokeIn{to{opacity:1}}
@keyframes hmDrift{from{transform:translateX(-3%) scale(1)}to{transform:translateX(3%) scale(1.08)}}

/* teaser line before the title */
.hm-teaser{position:absolute;left:0;right:0;top:44%;text-align:center;pointer-events:none;opacity:0;
  font-size:clamp(10px,2.6vh,18px);letter-spacing:.5em;text-transform:uppercase;color:#d9cfc4;
  text-shadow:0 0 12px rgba(200,10,20,.7);animation:hmTeaser 1.3s ease .1s both}
@keyframes hmTeaser{0%{opacity:0;letter-spacing:.8em}35%{opacity:1}75%{opacity:1}100%{opacity:0;letter-spacing:.5em}}

/* light streaks shooting out from the center */
.hm-streak{position:absolute;left:50%;top:44%;height:2px;width:0;transform:translate(-50%,-50%);
  pointer-events:none;opacity:0;
  background:linear-gradient(90deg,transparent,#ff5a52 30%,#fff 50%,#ff5a52 70%,transparent);
  box-shadow:0 0 18px 4px rgba(255,40,40,.7);animation:hmStreak 1.6s ease-out .3s both}
@keyframes hmStreak{0%{width:0;opacity:0}20%{opacity:1}60%{width:90vw;opacity:.9}100%{width:100vw;opacity:0}}

/* white-hot flash on impact */
.hm-flash{position:absolute;inset:0;pointer-events:none;opacity:0;
  background:radial-gradient(ellipse at 50% 45%,rgba(255,230,220,.9),rgba(255,40,40,.35) 40%,transparent 70%);
  animation:hmFlash .7s ease-out 1.7s both}
@keyframes hmFlash{0%{opacity:0}12%{opacity:.85}100%{opacity:0}}

/* the camera pushes in, then the screen shakes when DARKNESS lands */
.hm-titlewrap{animation:hmPush 3.3s cubic-bezier(.2,.7,.2,1) both}
@keyframes hmPush{from{transform:scale(1.15)}to{transform:scale(1)}}
.hm-stage{animation:hmShake .6s linear 1.72s}
@keyframes hmShake{
  0%{transform:translate(0,0)}10%{transform:translate(-7px,4px)}25%{transform:translate(6px,-5px)}
  40%{transform:translate(-5px,3px)}55%{transform:translate(4px,-3px)}70%{transform:translate(-2px,2px)}
  100%{transform:translate(0,0)}}

/* each letter slams in from the camera, out of focus, then snaps sharp */
.hm-lt{display:inline-block;opacity:0;transform-origin:50% 60%;
  animation:hmSlam .95s cubic-bezier(.15,.85,.25,1) var(--d,0s) both}
@keyframes hmSlam{
  0%{opacity:0;transform:scale(3.4) translateY(-.06em);filter:blur(18px) brightness(3)}
  50%{opacity:1;transform:scale(.96);filter:blur(0) brightness(2.4)}
  72%{transform:scale(1.03);filter:blur(0) brightness(1.4)}
  100%{opacity:1;transform:scale(1);filter:blur(0) brightness(1)}}

.hm-mid{animation:hmFromIn 1.1s ease 1.35s both}
@keyframes hmFromIn{from{opacity:0;filter:blur(8px)}to{opacity:1;filter:blur(0)}}

/* the sword draws out from the middle */
.hm-swordwrap{display:flex;transform-origin:50% 50%;animation:hmDraw 1s cubic-bezier(.2,.8,.2,1) 2.8s both}
@keyframes hmDraw{from{transform:scaleX(0);opacity:0;filter:brightness(4)}to{transform:scaleX(1);opacity:1;filter:brightness(1)}}

/* one big beam of light passing across the finished title */
.hm-beam{position:absolute;top:-12%;bottom:-12%;left:0;width:30%;pointer-events:none;opacity:0;
  mix-blend-mode:screen;transform:translateX(-120%) skewX(-18deg);
  background:linear-gradient(100deg,transparent 0%,rgba(255,200,190,.15) 30%,rgba(255,240,232,.85) 50%,rgba(255,200,190,.15) 70%,transparent 100%);
  animation:hmBeam 1.3s ease-in-out 2.9s forwards}
@keyframes hmBeam{0%{opacity:0;transform:translateX(-120%) skewX(-18deg)}15%{opacity:1}
  85%{opacity:1}100%{opacity:0;transform:translateX(420%) skewX(-18deg)}}

/* blood and menu wait for the reveal */
.hm-blood{opacity:0;transition:opacity 1.4s ease}
.hm-blood.hm-bloodin{opacity:1}
.hm-tag,.hm-ends,.hm-menu,.hm-foot{opacity:0;transition:opacity 1.2s ease}
.hm-menu{pointer-events:none}
.hm-ready .hm-tag,.hm-ready .hm-ends,.hm-ready .hm-menu,.hm-ready .hm-foot{opacity:1}
.hm-ready .hm-menu{pointer-events:auto}

@media (prefers-reduced-motion:reduce){
  .hm-main::after,.hm-play,.hm-lt,.hm-mid,.hm-beam,.hm-streak,.hm-flash,.hm-stage,
  .hm-titlewrap,.hm-swordwrap,.hm-canvas,.hm-ray,.hm-smoke,.hm-teaser{animation:none!important}
  .hm-lt{opacity:1}
  .hm-beam,.hm-streak,.hm-flash,.hm-ray,.hm-teaser{display:none}
}
`;

const rand = (a, b) => a + Math.random() * (b - a);
const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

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
    <linearGradient id="hmSmear" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#5a0508" stop-opacity=".95"/><stop offset="1" stop-color="#8a0c12" stop-opacity="0"/>
</linearGradient>
  </defs>
  <!-- blades -->
  <path d="M276 20 L10 23 L276 26 Z" fill="url(#hmBladeL)"/>
  <path d="M324 20 L590 23 L324 26 Z" fill="url(#hmBladeR)"/>
  <path d="M276 22.4 L40 23 L276 23.6 Z" fill="#fff" opacity=".55"/>
  <path d="M324 22.4 L560 23 L324 23.6 Z" fill="#fff" opacity=".55"/>
  <!-- blood smeared along the steel -->
<path d="M276 21.2 L176 22.4 L200 23.6 L276 25 Z" fill="url(#hmSmear)"/>
<path d="M324 21.2 L424 22.4 L400 23.6 L324 25 Z" fill="url(#hmSmear)" transform="translate(600 0) scale(-1 1) translate(-600 0)" opacity="0"/>
<path d="M324 21.2 L424 22.4 L400 23.6 L324 25 Z" fill="#6a0910" opacity=".7"/>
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

// a word where every letter is its own span (the blood canvas measures each letter)
function buildWord(text, cls, baseDelay = 0, step = 0.08) {
  const wrap = document.createElement('div');
  wrap.className = cls;
  wrap.setAttribute('aria-label', text);
  [...text].forEach((ch, i) => {
    const o = document.createElement('span');          // wrapper that does the slam
    o.className = 'hm-lt';
    o.style.setProperty('--d', (baseDelay + i * step).toFixed(2) + 's');
    const s = document.createElement('span');
    s.className = 'hm-red';
    s.textContent = ch;
    o.appendChild(s);
    wrap.appendChild(o);
  });
  const mark = document.createElement('span');
  mark.className = 'hm-bl';
  wrap.appendChild(mark);
  return wrap;
}

// ---------- blood ----------
//  static layer : dark clots and streaks on the steel letters (clipped to the glyphs) + spatter
//  live drips   : swell into a heavy bead, run down with a stop-start crawl, thin out, and
//                 often let a droplet fall off the end (it accelerates and stretches)
//  sources      : the bleeding letters of ESCAPE / DARKNESS and the two blades of the sword
function startBlood(wrap, canvas, wordEls, swordEl) {
  const g = canvas.getContext('2d');
  const low = getGfx() === 'low';
  const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  let W = 1, H = 1, S = 100, dpr = 1;
  let words = [], letters = [], sources = [], drips = [], drops = [], layer = null;
  let raf = 0, last = performance.now(), dead = false, resizeTimer = 0;

  const makeCtx = () => {
    const c = document.createElement('canvas');
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    return x;
  };

  // ----- static layer -----
  function streak(x, L, top) {
    const { fs, capH } = L.word;
    const bright = Math.random() < 0.45;
    const lw = fs * rand(0.008, 0.03);
    const px = L.x0 + L.w * rand(0.04, 0.96);
    const len = capH * (0.1 + 0.85 * Math.pow(Math.random(), 2.0));
    const y0 = top - 2;
    const gr = x.createLinearGradient(0, y0, 0, y0 + len);
    if (bright) { gr.addColorStop(0, 'rgba(110,6,12,.85)'); gr.addColorStop(1, 'rgba(150,12,20,0)'); }
    else { gr.addColorStop(0, 'rgba(26,0,3,.92)'); gr.addColorStop(0.55, 'rgba(60,2,6,.7)'); gr.addColorStop(1, 'rgba(80,4,8,0)'); }
    const lean = rand(-1, 1);
    x.lineCap = 'round'; x.strokeStyle = gr; x.lineWidth = lw;
    x.beginPath(); x.moveTo(px, y0); x.lineTo(px + lean, y0 + len); x.stroke();
    const hg = x.createLinearGradient(0, y0, 0, y0 + len);       // wet highlight on the streak
    hg.addColorStop(0, 'rgba(255,215,205,.4)'); hg.addColorStop(1, 'rgba(255,215,205,0)');
    x.strokeStyle = hg; x.lineWidth = Math.max(0.6, lw * 0.28);
    x.beginPath(); x.moveTo(px - lw * 0.22, y0 + len * 0.05); x.lineTo(px - lw * 0.22 + lean * 0.8, y0 + len * 0.8); x.stroke();
    if (len > capH * 0.25 && Math.random() < 0.55) {              // heavy bead where it stopped
      const by = y0 + len * 0.86;
      x.fillStyle = 'rgba(50,2,5,.8)';
      x.beginPath(); x.ellipse(px + lean * 0.85, by, lw * 0.8, lw * 1.05, 0, 0, 6.283); x.fill();
      x.fillStyle = 'rgba(255,215,205,.55)';
      x.beginPath(); x.arc(px + lean * 0.85 - lw * 0.22, by - lw * 0.3, Math.max(0.5, lw * 0.2), 0, 6.283); x.fill();
    }
  }

  function splatter(x, word) {
    const nC = low ? 2 : 3, n = low ? 10 : 30;
    const top = word.baseline - word.capH;
    const centers = [];
    for (let i = 0; i < nC; i++) centers.push({ x: rand(word.x0, word.x1), y: rand(top, word.baseline), a: rand(0, 6.283) });
    for (let i = 0; i < n; i++) {
      const c = centers[i % nC];
      const dist = word.fs * 0.9 * Math.pow(Math.random(), 1.6);
      const ang = c.a + rand(-1.2, 1.2);
      const px = c.x + Math.cos(ang) * dist, py = c.y + Math.sin(ang) * dist * 0.7;
      if (px < 2 || px > W - 2 || py < 1 || py > H - 2) continue;
      const r = Math.max(0.5, word.fs * 0.022 * (1 - dist / word.fs) * rand(0.5, 1.2));
      x.save(); x.translate(px, py); x.rotate(ang);
      x.fillStyle = 'rgba(80,3,8,.95)';
      x.beginPath(); x.ellipse(0, 0, r * rand(1.2, 2.2), r, 0, 0, 6.283); x.fill();
      x.fillStyle = 'rgba(255,215,205,.6)';
      x.beginPath(); x.arc(-r * 0.3, -r * 0.35, r * 0.28, 0, 6.283); x.fill();
      x.restore();
    }
  }

  function buildLayer() {
    const mx = makeCtx(), sx = makeCtx();
    mx.textBaseline = 'alphabetic'; mx.fillStyle = '#000';
    letters.forEach((L) => { mx.font = L.word.font; mx.fillText(L.ch, L.x0, L.word.baseline); });
    letters.forEach((L) => {
      const { baseline, capH, fs } = L.word, top = baseline - capH;
      const cg = sx.createLinearGradient(0, top - 2, 0, top + capH * 0.2);   // dark clot along the top edge
      cg.addColorStop(0, 'rgba(24,0,3,.75)'); cg.addColorStop(1, 'rgba(24,0,3,0)');
      sx.fillStyle = cg; sx.fillRect(L.x0 - 2, top - 3, L.w + 4, capH * 0.22);
      const n = Math.max(4, Math.round(L.w / (fs * (low ? 0.05 : 0.03))));
      for (let i = 0; i < n; i++) streak(sx, L, top);
    });
    sx.save();                                   // keep the streaks only where the letters are
    sx.setTransform(1, 0, 0, 1, 0, 0);
    sx.globalCompositeOperation = 'destination-in';
    sx.drawImage(mx.canvas, 0, 0);
    sx.restore();
    words.forEach((w) => splatter(sx, w));       // spatter may land outside the letters
    return sx.canvas;
  }

  // ----- drips -----
  const cxAt = (d, dd) => d.x + Math.sin(dd * 0.06 + d.ph) * d.tw * 0.22 * Math.min(1, dd / (d.f * 0.1));

  function reset(d, first) {
    const pool = d.src.cands;
    let c = pool[(Math.random() * pool.length) | 0];
    for (let k = 0; k < 8; k++) {
      const t = pool[(Math.random() * pool.length) | 0];
      if (!drips.some((o) => o !== d && o.src === d.src && Math.abs(o.x - t.x) < d.src.fs * 0.07)) { c = t; break; }
    }
    const f = d.src.fs;
    d.f = f; d.x = c.x; d.y0 = c.y;
    d.tw = f * rand(0.017, 0.03);          // trail width
    d.r = d.tw * rand(1.5, 2.1);           // bead radius
    d.maxLen = f * rand(0.25, 0.85);
    d.vmax = f * rand(0.3, 0.55);
    d.swell = rand(3, 7);
    d.ph = rand(0, 6.283);
    d.state = 'wait'; d.t = first ? rand(0, 5) : rand(0.5, 4);
    d.len = 0; d.rr = 0; d.alpha = 1; d.rest = rand(4, 9);
    if (reduce) { d.state = 'rest'; d.len = d.maxLen * rand(0.5, 1); d.rr = d.r * 0.8; d.rest = 1e9; }
  }

  function step(d, dt) {
    switch (d.state) {
      case 'wait': d.t -= dt; if (d.t <= 0) { d.state = 'swell'; d.t = 0; } break;
      case 'swell': {
        d.t += dt;
        const k = Math.min(1, d.t / d.swell), e = smooth(k);
        d.rr = d.r * (0.3 + 0.7 * e);
        d.len = d.rr * 1.25 * (1.2 + 0.5 * e);
        if (k >= 1) { d.state = 'run'; d.t = 0; }
        break;
      }
      case 'run': {
        d.t += dt;
        const rem = d.maxLen - d.len;
        if (rem <= 0.8) {
          d.state = 'rest';
          if (!reduce && Math.random() < 0.7) {          // a droplet breaks off the bead and falls
            const dd = d.len - d.rr * 1.25;
            drops.push({ x: cxAt(d, dd), y: d.y0 + dd, v: d.f * 0.4, r: d.rr * 0.85, f: d.f });
            d.rr = d.r * 0.45;
          }
          break;
        }
        const f = rem / d.maxLen;
        const stick = 0.5 + 0.5 * Math.pow(Math.sin(d.t * 2.3 + d.ph), 2);
        const ramp = Math.min(1, d.t / 0.9);
        d.len += (3 + (d.vmax - 3) * Math.pow(f, 0.6) * stick) * ramp * dt;
        d.rr = d.r * (0.62 + 0.38 * f);
        break;
      }
      case 'rest': d.rest -= dt; if (d.rest <= 0) d.state = 'fade'; break;
      case 'fade': d.alpha -= dt / 3.5; if (d.alpha <= 0) reset(d, false); break;
    }
  }

  function drawDrip(d) {
    if (d.state === 'wait') return;
    const f = d.f, y0 = d.y0 - 1.5;
    const len = d.len, rr = d.rr, ry = rr * 1.25, cyb = len - ry;
    const pts = [];
    for (let s = 0; ; s += 1.6) {
      const dd = Math.min(s, len);
      let trail = d.tw * 0.5 * (1 - 0.3 * Math.min(1, dd / d.maxLen)) * (1 + 1.1 * Math.exp(-dd / (f * 0.03)));
      trail *= 1 + 0.18 * Math.sin(dd * 0.09 + d.ph * 2);                    // clots in the trail
      trail *= smooth((len - dd) / (rr * 0.6));
      let b;
      if (dd >= cyb) { const q = (dd - cyb) / ry; b = rr * Math.sqrt(Math.max(0, 1 - q * q)); }
      else b = rr * smooth((dd - (cyb - 2.8 * ry)) / (2.8 * ry));
      pts.push(cxAt(d, dd), y0 + dd, Math.max(trail, b));
      if (dd >= len) break;
    }
    const n = pts.length / 3;
    const poly = (scale, shift) => {
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const h = pts[i * 3 + 2], x = pts[i * 3] + h * shift - h * scale, y = pts[i * 3 + 1];
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
      }
      for (let i = n - 1; i >= 0; i--) { const h = pts[i * 3 + 2]; g.lineTo(pts[i * 3] + h * shift + h * scale, pts[i * 3 + 1]); }
      g.closePath();
    };
    g.globalAlpha = d.alpha;
    if (!low) {
      g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = f * 0.035;
      g.shadowOffsetX = f * 0.008; g.shadowOffsetY = f * 0.012;
    }
    g.fillStyle = '#2b0306'; poly(1, 0); g.fill();                        // dark edge
    g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0;
    g.fillStyle = '#6a0910'; poly(0.82, -0.06); g.fill();                 // body
    g.fillStyle = 'rgba(150,16,24,.85)'; poly(0.5, -0.3); g.fill();       // lit side
    g.fillStyle = 'rgba(255,225,215,.6)'; poly(0.15, -0.52); g.fill();    // wet highlight
    g.fillStyle = 'rgba(170,24,30,.25)'; poly(0.12, 0.76); g.fill();      // reflected light
    if (len > ry * 1.4) {
      const hx = pts[(n - 1) * 3], hy = y0 + cyb;
      g.fillStyle = 'rgba(255,235,228,.9)';
      g.beginPath(); g.ellipse(hx - rr * 0.38, hy - ry * 0.18, Math.max(0.5, rr * 0.2), Math.max(0.7, ry * 0.3), 0, 0, 6.283); g.fill();
      g.fillStyle = 'rgba(255,210,200,.4)';
      g.beginPath(); g.arc(hx + rr * 0.34, hy + ry * 0.32, Math.max(0.4, rr * 0.1), 0, 6.283); g.fill();
    }
    g.globalAlpha = 1;
  }

  function drawDrop(o) {
    const fade = Math.max(0, Math.min(1, (H - o.y) / (o.f * 0.4)));
    const ry = o.r * (1.35 + Math.min(1.3, o.v / (o.f * 9)));       // stretches as it speeds up
    g.globalAlpha = fade;
    g.fillStyle = '#2b0306'; g.beginPath(); g.ellipse(o.x, o.y, o.r, ry, 0, 0, 6.283); g.fill();
    g.fillStyle = '#6a0910'; g.beginPath(); g.ellipse(o.x - o.r * 0.08, o.y - ry * 0.05, o.r * 0.8, ry * 0.85, 0, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(150,16,24,.85)'; g.beginPath(); g.ellipse(o.x - o.r * 0.3, o.y - ry * 0.12, o.r * 0.42, ry * 0.55, 0, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(255,232,224,.9)'; g.beginPath(); g.ellipse(o.x - o.r * 0.38, o.y - ry * 0.35, Math.max(0.4, o.r * 0.18), Math.max(0.6, ry * 0.2), 0, 0, 6.283); g.fill();
    g.globalAlpha = 1;
  }

  function draw(dt) {
    g.clearRect(0, 0, W, H);
    if (layer) g.drawImage(layer, 0, 0, W, H);
    for (const d of drips) { step(d, dt); drawDrip(d); }
    for (let i = drops.length - 1; i >= 0; i--) {
      const o = drops[i];
      o.v += o.f * 7 * dt; o.y += o.v * dt;
      if (o.y > H + 10) { drops.splice(i, 1); continue; }
      drawDrop(o);
    }
  }

  function frame(now) {
    if (dead) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    draw(dt);
    raf = requestAnimationFrame(frame);
  }

  // ----- measuring + building -----
  function scanInk(L, word) {      // where the letter really touches the baseline
    const pad = 4, cw = Math.ceil(L.w + pad * 2), ch = Math.ceil(word.fs * 1.4), by = Math.ceil(word.fs * 1.1);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const x = c.getContext('2d');
    x.font = word.font; x.textBaseline = 'alphabetic'; x.fillStyle = '#000';
    x.fillText(L.ch, pad, by);
    let data;
    try { data = x.getImageData(0, by - 3, cw, 3).data; } catch (e) { return []; }
    const out = [];
    for (let i = 2 + pad; i < cw - pad - 2; i++) {
      let hit = false;
      for (let row = 0; row < 3; row++) if (data[(row * cw + i) * 4 + 3] > 110) hit = true;
      if (hit) out.push(L.x0 + (i - pad));
    }
    return out;
  }

  function rebuild() {
    const wr = wrap.getBoundingClientRect();
    const last = wordEls[wordEls.length - 1];
    S = parseFloat(getComputedStyle(last.el).fontSize) || 100;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, Math.round(wrap.clientWidth));
    H = Math.max(1, Math.round(wrap.clientHeight + S * 1.05));   // room under everything for drips and falling drops
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    words = []; letters = []; sources = [];
    wordEls.forEach((w) => {
      const cs = getComputedStyle(w.el), fs = parseFloat(cs.fontSize) || 60;
      const mk = w.el.querySelector('.hm-bl'), r = w.el.getBoundingClientRect();
      const font = `${cs.fontWeight} ${fs}px ${cs.fontFamily}`;
      const m = document.createElement('canvas').getContext('2d'); m.font = font;
      const word = {
        fs, font, x0: 1e9, x1: 0,
        baseline: mk ? mk.getBoundingClientRect().bottom - wr.top : r.top - wr.top + r.height * 0.8,
        capH: m.measureText('H').actualBoundingBoxAscent || fs * 0.7,
      };
      words.push(word);
      w.el.querySelectorAll('.hm-red').forEach((el) => {
        const lr = el.getBoundingClientRect();
        const L = { ch: el.textContent, x0: lr.left - wr.left, w: lr.width, word };
        letters.push(L);
        word.x0 = Math.min(word.x0, L.x0); word.x1 = Math.max(word.x1, L.x0 + L.w);
        if (w.bleed.includes(L.ch)) {
          let xs = scanInk(L, word);
          if (!xs.length) xs = [L.x0 + L.w * 0.3, L.x0 + L.w * 0.5, L.x0 + L.w * 0.7];
          sources.push({
            cands: xs.map((x) => ({ x, y: word.baseline })), fs: fs * w.k,
            n: L.ch === 'C' ? 3 : (Math.random() < 0.5 ? 2 : 1),       // the C bleeds the most
          });
        }
      });
    });

    // blood running off the two blades of the sword
    const svg = swordEl && swordEl.querySelector('svg');
    if (svg) {
      const sr = svg.getBoundingClientRect(), sc = sr.width / 600;
      const ox = sr.left - wr.left, oy = sr.top - wr.top;
      const left = [], right = [];
      for (let x = 40; x <= 255; x += 4) left.push({ x: ox + x * sc, y: oy + (23 + 3 * (x - 10) / 266) * sc });
      for (let x = 345; x <= 560; x += 4) right.push({ x: ox + x * sc, y: oy + (23 + 3 * (590 - x) / 266) * sc });
      sources.push({ cands: left, fs: S * 0.75, n: 2 }, { cands: right, fs: S * 0.75, n: 2 });
    }

    layer = buildLayer();
    drips = []; drops = [];
    sources.forEach((src) => {
      for (let i = 0; i < src.n; i++) { const d = { src }; drips.push(d); reset(d, true); }
    });
    if (reduce) draw(0);
  }

  rebuild();
  if (document.fonts && document.fonts.load) {      // the title font arrives late: measure again once it is in
    Promise.all([document.fonts.load('900 100px "Cinzel Decorative"'), document.fonts.ready])
      .then(() => { if (!dead) rebuild(); }).catch(() => {});
  }
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (!dead) rebuild(); }, 150); };
  window.addEventListener('resize', onResize);
  if (!reduce) raf = requestAnimationFrame(frame);
  return () => { dead = true; cancelAnimationFrame(raf); clearTimeout(resizeTimer); window.removeEventListener('resize', onResize); };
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
export function createHome({ onPlay = null, onIntro = null } = {}) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.className = 'hm-root';
  root.insertAdjacentHTML('afterbegin', ROUGH_SVG);

  const canvas = document.createElement('canvas');
  canvas.className = 'hm-canvas';
  const vig = document.createElement('div');
  vig.className = 'hm-vig';

  const stage = document.createElement('div');
  stage.className = 'hm-stage';

  // ----- title + sword (the blood canvas sits over both) -----
  const titleWrap = document.createElement('div');
  titleWrap.className = 'hm-titlewrap';
  const title = document.createElement('div');
  title.className = 'hm-title';
  const top = buildWord(TITLE_TOP, 'hm-top', 0.9, 0.07);
  const mid = document.createElement('div');
  mid.className = 'hm-mid';
  mid.textContent = TITLE_MID;
  const main = buildWord(TITLE_MAIN, 'hm-main', 1.7, 0.08);
  title.append(top, mid, main);

  const sword = document.createElement('div');
  sword.className = 'hm-swordwrap';
  sword.innerHTML = swordSVG();

  const bloodCanvas = document.createElement('canvas');
  bloodCanvas.className = 'hm-blood';
  const beam = document.createElement('div');
  beam.className = 'hm-beam';
  titleWrap.append(title, sword, bloodCanvas, beam);

  // ----- tagline -----
  const tag = document.createElement('div');
  tag.className = 'hm-tag';
  tag.textContent = TAGLINE;

  // ----- endings found -----
  const ends = document.createElement('div');
  ends.className = 'hm-ends';
  const found = getEndings();
  const count = [1, 2, 3].filter((n) => found.includes(n)).length;
  const endsLabel = document.createElement('span');
  endsLabel.textContent = `Endings ${count} / 3`;
  ends.append(endsLabel);
  [1, 2, 3].forEach((n) => {
    const d = document.createElement('i');
    if (found.includes(n)) d.className = 'on';
    ends.append(d);
  });

  // ----- menu -----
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

  const introBtn = document.createElement('button');
  introBtn.className = 'hm-btn';
  introBtn.textContent = 'Watch intro';
  menu.append(playBtn);
  if (onIntro) menu.append(introBtn);
  menu.append(gfxBtn);


  stage.append(titleWrap, tag, ends, menu);

  const foot = document.createElement('div');
  foot.className = 'hm-foot';
  foot.textContent = 'Headphones recommended';

  const rot = document.createElement('div');
  rot.className = 'hm-rot';
  rot.innerHTML = '<i></i><div>Rotate your phone<br>to play</div>';

  const smoke = document.createElement('div'); smoke.className = 'hm-smoke';
const rayEls = [1.8, 3.6, 5.4].map((delay, i) => {
  const r = document.createElement('div');
  r.className = 'hm-ray';
  r.style.animationDelay = delay + 's';
  r.style.width = (9 + i * 3) + 'vw';
  if (getGfx() === 'low') r.style.display = 'none';
  return r;
});
const teaser = document.createElement('div');
teaser.className = 'hm-teaser';
teaser.textContent = 'The darkness is waiting';

const streak1 = document.createElement('div'); streak1.className = 'hm-streak';
const streak2 = document.createElement('div'); streak2.className = 'hm-streak';
streak2.style.animationDelay = '1.7s';
streak2.style.top = '58%';
const flash = document.createElement('div'); flash.className = 'hm-flash';

root.append(canvas, smoke, ...rayEls, vig, stage, teaser, streak1, streak2, flash, foot, rot);

  document.body.appendChild(root);

  const stopBg = startBackground(canvas);
  const reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const REVEAL_MS = reduceMotion ? 0 : 3400;
  let stopBlood = () => {};
  const revealTimer = setTimeout(() => {
  root.classList.add('hm-ready');
  bloodCanvas.classList.add('hm-bloodin');
  stopBlood = startBlood(
    titleWrap, bloodCanvas,
    [{ el: top, bleed: DRIP_TOP, k: 1.3 }, { el: main, bleed: DRIP_MAIN, k: 1 }],
    sword
  );
}, REVEAL_MS);
let gone = false;

const goFullscreen = () => enterFullscreen();

function remove() {
  if (gone) return;
  gone = true;
  clearTimeout(revealTimer);
  root.classList.add('hm-out');
  setTimeout(() => { stopBg(); stopBlood(); root.remove(); style.remove(); }, 1000);
}


  playBtn.addEventListener('click', () => {
    if (gone) return;
    goFullscreen();            // runs inside the tap, so the browser allows it
    mountFullscreenPill();     // a backup button, in case fullscreen was refused
    if (onPlay) onPlay();      // starts the opening (also inside the tap, so audio can start)
    remove();
  });

    introBtn.addEventListener('click', () => {
    if (gone) return;
    goFullscreen();
    mountFullscreenPill();
    if (onIntro) onIntro();
    remove();
  });

  fsBtn.addEventListener('click', goFullscreen);

  return { remove, root };
}