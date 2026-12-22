// ============================================================================
//  guide.js : beginner help that does not spoil the game
//
//   - tip cards: small, one at a time, shown ONCE per player (remembered in the
//     browser), each with a Skip button and a "Turn off tips" link
//   - a one-line objective with a direction arrow (only vague goals, no story)
//
//  main.js decides WHEN to call tip() and setObjective(); this file only draws.
//  Add ?resettips to the URL to see every tip again (for testing).
// ============================================================================

const STORE = 'efd.guide.v1';
const load = () => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } };
const save = (d) => { try { localStorage.setItem(STORE, JSON.stringify(d)); } catch (e) { /* private mode */ } };

const CSS = `
@keyframes gdIn{from{opacity:0;transform:translateX(14px)}to{opacity:1;transform:none}}
@keyframes gdObj{from{opacity:0;transform:translateX(-10px)}to{opacity:1;transform:none}}

.gd-root{position:fixed;inset:0;z-index:60;pointer-events:none;font-family:system-ui,'Segoe UI',sans-serif}

/* ----- tip card (right side, under the hands) ----- */
.gd-card{position:absolute;right:clamp(8px,2vw,16px);top:clamp(124px,36%,300px);width:min(300px,42vw);box-sizing:border-box;
  display:none;padding:12px 14px 10px;color:#eadbd3;
  background:linear-gradient(180deg,rgba(26,3,6,.9),rgba(6,1,2,.92));
  border:1px solid rgba(160,18,26,.6);border-left:3px solid #d0151f;
  box-shadow:0 6px 26px rgba(0,0,0,.7),0 0 20px rgba(150,8,16,.28);animation:gdIn .3s ease-out}
.gd-card.on{display:block}
.gd-title{font:700 clamp(12px,2.3vh,15px) 'Cinzel',Georgia,serif;letter-spacing:.1em;color:#ff6a70;margin:0 0 6px;text-transform:uppercase}
.gd-text{font-size:clamp(12px,2.3vh,14.5px);line-height:1.45;margin:0;color:#e9dcd5}
.gd-rows{margin:2px 0 0;display:grid;gap:7px}
.gd-row{display:flex;align-items:center;gap:10px;font-size:clamp(12px,2.3vh,14.5px)}
.gd-row kbd{flex:none;min-width:2em;padding:.12em .5em;text-align:center;border:1.5px solid #d0151f;border-bottom-width:3px;
  border-radius:5px;background:linear-gradient(#2e060b,#120204);color:#ff5a5f;font:700 .9em 'Cinzel',Georgia,serif;white-space:nowrap}
.gd-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px}
.gd-btn{pointer-events:auto;cursor:pointer;border:0;padding:0 16px;min-height:34px;color:#fff;
  font:700 12px 'Cinzel',Georgia,serif;letter-spacing:.18em;text-transform:uppercase;
  clip-path:polygon(9px 0,100% 0,calc(100% - 9px) 100%,0 100%);
  background:linear-gradient(180deg,#a3101a,#4e050a);box-shadow:inset 0 0 0 1px rgba(255,130,130,.5);
  -webkit-tap-highlight-color:transparent;touch-action:manipulation}
.gd-off{pointer-events:auto;cursor:pointer;background:none;border:0;color:rgba(230,195,185,.55);font:11px system-ui,sans-serif;
  text-decoration:underline;padding:8px 2px;-webkit-tap-highlight-color:transparent}
.gd-bar{height:2px;margin-top:8px;background:rgba(160,18,26,.25)}
.gd-bar i{display:block;height:100%;width:100%;background:#d0151f}

/* ----- objective (left side) ----- */
.gd-obj{position:absolute;left:clamp(10px,2vw,18px);top:clamp(70px,20%,150px);display:none;align-items:center;gap:10px;
  max-width:min(300px,40vw);padding:7px 14px 7px 10px;color:#eadbd3;
  background:rgba(6,1,2,.62);border:1px solid rgba(150,16,24,.5);box-shadow:0 0 14px rgba(110,6,12,.3);animation:gdObj .3s ease-out}
.gd-obj.on{display:flex}
.gd-obj svg{flex:none;width:22px;height:22px;filter:drop-shadow(0 0 5px rgba(255,30,40,.8));transition:transform .08s linear}
.gd-obj span{font:600 clamp(11px,2.2vh,14px)/1.3 'Cinzel',Georgia,serif;letter-spacing:.05em}

@media (max-height:430px){
  .gd-card{padding:9px 11px 7px;width:min(260px,40vw)}
  .gd-foot{margin-top:6px}
}
@media (prefers-reduced-motion:reduce){.gd-card,.gd-obj{animation:none}}
`;

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export function createGuide({ isMobile = false, mirror = null } = {}) {
  if (new URLSearchParams(location.search).has('resettips')) save({});
  const data = load();           // { seen: [...], off: true }
  const seen = new Set(data.seen || []);
  let off = !!data.off;

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  // ---------- DOM ----------
  const root = el('div', 'gd-root');

  const card = el('div', 'gd-card');
  const title = el('h3', 'gd-title');
  const text = el('p', 'gd-text');
  const rows = el('div', 'gd-rows');
  const skipBtn = el('button', 'gd-btn', 'Skip');
  const offBtn = el('button', 'gd-off', 'Turn off tips');
  const foot = el('div', 'gd-foot');
  foot.append(skipBtn, offBtn);
  const bar = el('div', 'gd-bar');
  const barFill = document.createElement('i');
  bar.append(barFill);
  card.append(title, text, rows, foot, bar);

  const obj = el('div', 'gd-obj');
  obj.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 L20 20 L12 15.5 L4 20 Z" fill="#e3202b" stroke="#ff8a90" stroke-width="1"/></svg>';
  const objText = el('span');
  obj.append(objText);

  root.append(obj, card);
  document.body.appendChild(root);

  // follows the HUD: hidden while the opening or an ending hides it
  if (mirror) {
    const sync = () => { root.style.visibility = mirror.style.display === 'none' ? 'hidden' : ''; };
    new MutationObserver(sync).observe(mirror, { attributes: true, attributeFilter: ['style'] });
    sync();
  }

  // ---------- tips ----------
  const queue = [];
  let cur = null;      // { left, total }
  let gap = 0;

  function persist() { save({ seen: [...seen], off }); }

  function show(t) {
    title.textContent = t.title || 'Tip';
    text.textContent = t.text || '';
    text.style.display = t.text ? '' : 'none';
    rows.textContent = '';
    (t.rows || []).forEach(([k, label]) => {
      const r = el('div', 'gd-row');
      r.append(el('kbd', '', k), el('span', '', label));
      rows.append(r);
    });
    const words = ((t.text || '') + ' ' + (t.rows || []).map((r) => r[1]).join(' ')).split(/\s+/).length;
    const total = t.seconds || Math.max(7, Math.min(16, 4 + words * 0.4));
    cur = { left: total, total };
    card.classList.remove('on');
    void card.offsetWidth;            // restart the entrance animation
    card.classList.add('on');
  }

  function hideCard() {
    card.classList.remove('on');
    cur = null;
    gap = 0.7;
  }

  function tip(id, t) {
    if (off || seen.has(id)) return false;
    seen.add(id);
    persist();
    queue.push(t);
    if (queue.length > 3) queue.shift();
    return true;
  }

  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  skipBtn.addEventListener('pointerdown', (e) => { stop(e); hideCard(); });
  offBtn.addEventListener('pointerdown', (e) => {
    stop(e);
    off = true;
    persist();
    queue.length = 0;
    hideCard();
    obj.classList.remove('on');
  });

  // ---------- objective ----------
  let target = null;   // { text, dir }  dir: -1 = toward the front of the train, 1 = toward the back, null = no arrow
  function setObjective(o) {
    target = o;
    if (!o || off) { obj.classList.remove('on'); return; }
    if (objText.textContent !== o.text) {
      objText.textContent = o.text;
      obj.classList.remove('on');
      void obj.offsetWidth;
    }
    obj.classList.add('on');
    obj.querySelector('svg').style.display = o.dir === null || o.dir === undefined ? 'none' : '';
  }

  // ---------- every frame ----------
  function update(dt, { yaw = 0 } = {}) {
    const hidden = root.style.visibility === 'hidden';

    if (cur) {
      if (!hidden) cur.left -= dt;
      barFill.style.width = Math.max(0, (cur.left / cur.total) * 100) + '%';
      if (cur.left <= 0) hideCard();
    } else if (!off) {
      gap -= dt;
      if (gap <= 0 && queue.length && !hidden) show(queue.shift());
    }

    // the arrow turns as you look around: up = straight ahead
    if (target && !off && target.dir !== null && target.dir !== undefined) {
      const a = (yaw + (target.bearing ?? (target.dir > 0 ? Math.PI : 0))) * 180 / Math.PI;
      obj.querySelector('svg').style.transform = `rotate(${a.toFixed(1)}deg)`;
    }
  }

  return { tip, setObjective, update, root, isOff: () => off };
}
