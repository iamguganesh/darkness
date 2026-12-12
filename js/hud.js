// ============================================================================
//  hud.js : turns the game's plain text overlays into a horror-game HUD
//
//  It does NOT replace main.js code. main.js keeps writing text into its own
//  elements; this file restyles those elements (blood-red, angular panels),
//  and rebuilds their content into icons:
//     "Press E to pick up the key"   -> [E] key cap + text   (PC)
//     "Tap to pick up the key"       -> pulsing tap ring     (phone)
//     "Battery 87% (charging)"       -> battery icon
//     "Compartment 5 / 8"            -> 8 pips + a crosshair dot
//
//  usage (once, at the end of main.js, before animate()):
//     skinHud({ isMobile, hud, toast: toastEl, battery: batteryEl, hands: invEl, joy: joyEl,
//               itemPrompt, holdPrompt, callEl, annEl, warnEl, holdHint, candleBtn, nextBtn, jumpBtn });
// ============================================================================

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cinzel+Decorative:wght@900&family=Cinzel:wght@500;600;700&display=swap');

@keyframes hudIn{from{opacity:0;margin-top:-8px}to{opacity:1;margin-top:0}}
@keyframes hudKey{0%,100%{box-shadow:0 0 6px rgba(220,20,30,.25)}50%{box-shadow:0 0 16px rgba(255,40,50,.75)}}
@keyframes hudPing{0%{box-shadow:0 0 0 0 rgba(255,50,60,.7),inset 0 0 0 3px rgba(0,0,0,.4)}100%{box-shadow:0 0 0 11px rgba(255,50,60,0),inset 0 0 0 3px rgba(0,0,0,.4)}}
@keyframes hudWarn{0%{opacity:1}50%{opacity:.72}}
@keyframes hudLow{0%,100%{opacity:1}50%{opacity:.35}}

/* ---------- panels: toast, prompts, hint ---------- */
.hud-toast,.hud-prompt,.hud-hint{
  left:50%!important;right:auto!important;transform:translateX(-50%)!important;
  width:max-content!important;max-width:min(88vw,700px)!important;box-sizing:border-box!important;
  padding:9px 22px!important;color:#eadbd3!important;text-align:center!important;
  font:600 clamp(12px,2.5vh,17px)/1.35 'Cinzel',Georgia,serif!important;letter-spacing:.05em!important;
  text-shadow:0 1px 6px #000!important;
  background:linear-gradient(180deg,rgba(26,3,6,.82),rgba(6,1,2,.86))!important;
  border:1px solid rgba(160,18,26,.55)!important;border-radius:2px!important;
  box-shadow:0 4px 22px rgba(0,0,0,.65),0 0 18px rgba(150,8,16,.25),inset 0 0 14px rgba(0,0,0,.6)!important;
  animation:hudIn .22s ease-out}
.hud-toast{top:clamp(46px,8.5vh,78px)!important;border-left:3px solid #d0151f!important}
.hud-hint{top:clamp(96px,17vh,150px)!important;color:#ff7a80!important;border-color:rgba(255,40,50,.7)!important}
.hud-prompt{background:linear-gradient(180deg,rgba(14,2,4,.78),rgba(4,1,2,.82))!important}
.hud-p-item,.hud-p-hold{bottom:clamp(76px,22vh,200px)!important}
.hud-p-call{bottom:clamp(130px,33vh,260px)!important}

.hud-prompt kbd{display:inline-block;min-width:1.7em;padding:.1em .45em;margin-right:.75em;
  border:1.5px solid #d0151f;border-bottom-width:3px;border-radius:5px;
  background:linear-gradient(#2e060b,#120204);color:#ff5a5f;font:700 .95em 'Cinzel',Georgia,serif;
  text-align:center;animation:hudKey 1.6s ease-in-out infinite}
.hud-tap{display:inline-block;width:.85em;height:.85em;margin-right:.75em;vertical-align:-.1em;border-radius:50%;
  border:2px solid #ff4a50;background:rgba(0,0,0,.4);animation:hudPing 1.4s ease-out infinite}

/* ---------- announcements (broken station speaker) ---------- */
.hud-ann{bottom:clamp(14px,5vh,40px)!important;color:rgba(235,205,200,.85)!important;
  font:italic 500 clamp(12px,2.4vh,16px) Georgia,serif!important;letter-spacing:.04em!important;
  text-shadow:0 0 8px #000,0 0 3px #000!important;padding:0 6vw!important}

/* ---------- big warning ---------- */
.hud-warn{top:clamp(70px,16vh,150px)!important;color:#ff1f2b!important;
  font:900 clamp(22px,6vh,44px)/1.1 'Cinzel Decorative','Cinzel',Georgia,serif!important;letter-spacing:.14em!important;
  text-shadow:0 0 18px rgba(255,0,0,.8),0 0 42px rgba(160,0,0,.7),0 3px 0 #000!important;
  animation:hudWarn .45s steps(2) infinite}

/* ---------- compartment label + crosshair ---------- */
.hud-top{top:clamp(6px,1.6vh,14px)!important;color:#d9c4bc!important;
  font:600 clamp(10px,2vh,13px) 'Cinzel',Georgia,serif!important;letter-spacing:.28em!important;text-transform:uppercase}
.hud-loc{display:inline-flex;align-items:center;gap:12px;padding:5px 16px;
  background:rgba(6,1,2,.6);border:1px solid rgba(150,16,24,.5);box-shadow:0 0 14px rgba(120,6,12,.3)}
.hud-pips{display:inline-flex;gap:4px}
.hud-pips i{display:block;width:14px;height:5px;background:#2a1215;border:1px solid rgba(120,20,26,.6)}
.hud-pips i.on{background:#e3202b;border-color:#ff6a70;box-shadow:0 0 8px rgba(255,30,40,.85)}
.hud-ret{position:fixed;left:50%;top:50%;width:5px;height:5px;margin:-2.5px 0 0 -2.5px;border-radius:50%;
  background:rgba(255,70,70,.7);box-shadow:0 0 7px rgba(255,0,0,.65)}

/* ---------- battery ---------- */
.hud-bat{top:clamp(8px,1.6vh,14px)!important;right:clamp(10px,2vw,18px)!important;
  display:flex;align-items:center;gap:9px;padding:5px 12px!important;color:#eadbd3!important;
  font:700 clamp(11px,2.2vh,14px) 'Cinzel',Georgia,serif!important;letter-spacing:.08em;
  background:rgba(6,1,2,.6);border:1px solid rgba(150,16,24,.5)}
.hud-bat .hb{position:relative;display:inline-block;width:30px;height:13px;border:1.5px solid #cdbfb8;border-radius:2px}
.hud-bat .hb::after{content:'';position:absolute;right:-5px;top:3px;width:3px;height:5px;background:#cdbfb8}
.hud-bat .hb i{display:block;height:100%;background:linear-gradient(#f3e6dd,#b9a89f)}
.hud-bat small{font-size:.78em;opacity:.7;letter-spacing:.12em;text-transform:uppercase}
.hud-bat kbd{padding:0 .4em;border:1.5px solid #d0151f;border-bottom-width:2.5px;border-radius:4px;color:#ff5a5f;font:700 .9em 'Cinzel',serif}
.hud-bat.hud-low .hb{border-color:#ff2a34}
.hud-bat.hud-low .hb i{background:#ff2a34}
.hud-bat.hud-low{animation:hudLow .8s ease-in-out infinite;color:#ff6a70!important}

/* ---------- hands (L / R slots) ---------- */
.hud-hands{top:clamp(40px,7vh,56px)!important;right:clamp(8px,2vw,16px)!important;gap:8px!important;
  padding:8px 10px!important;background:rgba(6,1,2,.55);border:1px solid rgba(150,16,24,.5);box-shadow:0 0 14px rgba(110,6,12,.3)}
.hud-hands > div:not(:nth-child(2)){width:clamp(40px,7.5vh,54px)!important;height:clamp(40px,7.5vh,54px)!important;
  border-radius:6px!important;border-width:1.5px!important;
  background:radial-gradient(circle at 50% 35%,rgba(70,6,10,.55),rgba(0,0,0,.7))!important;
  box-shadow:0 0 10px rgba(150,8,16,.35),inset 0 0 8px rgba(0,0,0,.8)!important;
  font-size:clamp(20px,3.8vh,28px)!important}
.hud-hands > div:nth-child(2){color:#d0151f!important}
.hud-keys.hud-hands::after{content:'Q swap   G drop';position:absolute;left:0;right:0;bottom:-17px;text-align:center;
  font:600 10px 'Cinzel',Georgia,serif;letter-spacing:.14em;color:rgba(230,195,185,.5);white-space:nowrap}

/* ---------- touch buttons (candle, next item, jump out) ---------- */
.hud-btn{border:0!important;border-radius:0!important;
  clip-path:polygon(12px 0,100% 0,calc(100% - 12px) 100%,0 100%);
  background:linear-gradient(180deg,#a3101a,#4e050a)!important;color:#fff!important;
  box-shadow:inset 0 0 0 1px rgba(255,130,130,.5)!important;
  font:700 clamp(12px,2.6vh,16px) 'Cinzel',Georgia,serif!important;letter-spacing:.2em!important;
  text-transform:uppercase;padding:12px 32px!important}
.hud-btn.hud-soft{background:linear-gradient(180deg,#2a0b0e,#0c0304)!important;color:#e3c9c2!important;
  box-shadow:inset 0 0 0 1px rgba(170,30,38,.7)!important;padding:9px 24px!important}

/* ---------- joystick (phones) ---------- */
.hud-joy{border:1.5px solid rgba(190,20,28,.55)!important;
  background:radial-gradient(circle,rgba(40,2,5,.5),rgba(0,0,0,.38) 70%)!important;
  box-shadow:0 0 18px rgba(150,0,10,.3),inset 0 0 22px rgba(0,0,0,.75)!important}
.hud-joy > div{background:radial-gradient(circle at 35% 30%,#e0303a,#7a0710)!important;
  border:1.5px solid rgba(255,120,120,.6)!important;box-shadow:0 0 12px rgba(255,20,30,.5)!important}

/* torch button from the page's own controls */
#controls [data-action="torch"]{border-color:rgba(190,24,32,.8)!important;background:rgba(10,2,3,.7)!important;color:#f0d8d0!important}
#controls [data-action="torch"].on{background:linear-gradient(#b3121b,#5a060b)!important;color:#fff!important;box-shadow:0 0 16px rgba(255,30,40,.6)!important}

@media (pointer:coarse){
  .hud-prompt{padding:11px 26px!important}
  .hud-btn{padding:14px 36px!important}
}
@media (prefers-reduced-motion:reduce){
  .hud-toast,.hud-prompt,.hud-hint,.hud-warn,.hud-bat.hud-low,.hud-prompt kbd,.hud-tap{animation:none!important}
}
`;

// ---------- helpers ----------

// runs render() every time game code sets el.textContent to a plain string
function watch(el, render) {
  if (!el) return;
  const plain = () => el.childNodes.length === 1 && el.firstChild.nodeType === 3;
  const mo = new MutationObserver(() => {
    if (!plain()) return;
    mo.disconnect();
    render(el, el.textContent);
    mo.observe(el, { childList: true });
  });
  if (plain()) render(el, el.textContent);
  mo.observe(el, { childList: true });
}

const span = (cls, text) => {
  const s = document.createElement('span');
  if (cls) s.className = cls;
  if (text !== undefined) s.textContent = text;
  return s;
};

// "Press E to do X" / "Tap to do X"  ->  key cap or tap ring + the rest
function renderPrompt(isMobile) {
  return (el, text) => {
    const m = text.match(/^(?:Press ([A-Za-z]+) to |Tap to )(.*)$/);
    el.textContent = '';
    if (!m) { el.append(text); return; }
    if (m[1] && !isMobile) {
      const k = document.createElement('kbd');
      k.textContent = m[1].toUpperCase();
      el.append(k);
    } else {
      el.append(span('hud-tap'));
    }
    el.append(m[2].charAt(0).toUpperCase() + m[2].slice(1));
  };
}

function renderBattery(isMobile) {
  return (el, text) => {
    const m = text.match(/^Battery (\d+)%(?: \((.*)\))?$/);
    el.textContent = '';
    if (!m) { el.append(text); return; }
    const pct = Math.max(0, Math.min(100, +m[1]));
    const bar = span('hb');
    const fill = document.createElement('i');
    fill.style.width = pct + '%';
    bar.append(fill);
    el.append(span('', '\uD83D\uDD26'), bar, span('', pct + '%'));
    if (m[2]) {
      const s = document.createElement('small');
      s.textContent = m[2].replace(/[()]/g, '');
      el.append(s);
    } else if (!isMobile) {
      const k = document.createElement('kbd');
      k.textContent = 'F';
      el.append(k);                       // F toggles the torch while you hold it
    }
    el.classList.toggle('hud-low', pct <= 10);
  };
}

function renderLocation(el, text) {
  const m = text.match(/(\d+)\s*\/\s*(\d+)/);
  el.textContent = '';
  if (!m) { el.append(text); return; }
  const cur = +m[1], total = +m[2];
  const loc = span('hud-loc');
  const pips = span('hud-pips');
  for (let i = 1; i <= total; i++) {
    const p = document.createElement('i');
    if (i === cur) p.className = 'on';
    pips.append(p);
  }
  loc.append(span('', 'Compartment ' + cur), pips);
  el.append(loc, span('hud-ret'));        // the crosshair lives here, so it hides with the HUD
}

// ============================================================================
export function skinHud({
  isMobile = false, hud, toast, battery, hands, joy,
  itemPrompt, holdPrompt, callEl, annEl, warnEl, holdHint, candleBtn, nextBtn, jumpBtn,
} = {}) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const add = (el, ...cls) => { if (el) el.classList.add(...cls); };

  add(hud, 'hud-top');
  add(toast, 'hud-toast');
  add(battery, 'hud-bat');
  add(hands, 'hud-hands');
  if (!isMobile) add(hands, 'hud-keys');
  add(joy, 'hud-joy');
  add(itemPrompt, 'hud-prompt', 'hud-p-item');
  add(holdPrompt, 'hud-prompt', 'hud-p-hold');
  add(callEl, 'hud-prompt', 'hud-p-call');
  add(annEl, 'hud-ann');
  add(warnEl, 'hud-warn');
  add(holdHint, 'hud-hint');
  add(candleBtn, 'hud-btn');
  add(jumpBtn, 'hud-btn');
  add(nextBtn, 'hud-btn', 'hud-soft');

  const prompt = renderPrompt(isMobile);
  watch(hud, renderLocation);
  watch(battery, renderBattery(isMobile));
  watch(itemPrompt, prompt);
  watch(holdPrompt, prompt);
  watch(callEl, prompt);
}
