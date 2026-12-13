// js/kills.js
// The Darkness kills the player. Five different deaths, all built only from what the model already has:
// it floats, it has no face, two swords, smoke. Nothing about its look changes, only how it moves.
//
// This file knows nothing about the train. main.js gives it a few helpers (hooks) and calls:
//   kills.start(['lunge', 'loom'], ux, uz, dist)   // ux,uz = direction from the player to the Darkness, dist = how far it is
//   kills.update(dt)                               // every frame
//   kills.active                                   // true while a kill is playing
//   kills.cam                                      // { dy, roll, pitch } extra camera movement: main.js adds it to the camera
//
// Kinds:
//   lunge      it rushes you from behind, rears up and cuts an X with both swords
//   loom       it glides in silent, bends down until its empty hood fills the screen, then both blades close in
//   guillotine it rises, trembles, then both swords crash down on either side of you
//   impale     it points both swords at you, glides close, stabs, and you are lifted off the floor
//   swallow    it opens its arms, grows into a cloud of smoke, and the dark closes over you in silence

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const clamp01 = (x) => clamp(x, 0, 1);
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => ease((t - a) / (b - a));                 // 0..1 smoothly between time a and time b
const kick = (t, t0, amp, rate) => (t < t0 ? 0 : amp * Math.exp(-(t - t0) * rate)); // a bump that fades out
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const KILL_KINDS = ['lunge', 'loom', 'guillotine', 'impale', 'swallow'];

const INFO = {
  lunge:      { dur: 2.2, text: 'It cut you down from behind.' },
  loom:       { dur: 3.6, text: 'You looked into the void.' },
  guillotine: { dur: 2.7, text: 'It raised its swords.' },
  impale:     { dur: 2.9, text: 'Both blades went through.' },
  swallow:    { dur: 3.3, text: 'The dark closed around you.' },
};

export function createKills({ darkness, getPlayer, setView, hooks }) {
  const g = darkness.group;
  const cam = { dy: 0, roll: 0, pitch: 0 };
  const st = { on: false, kind: '', t: 0, ux: 0, uz: 1, d0: 3, last: '' };
  const done = new Set();

  // runs fn once, the first frame that time t has passed
  const at = (id, time, fn) => {
    if (st.t >= time && !done.has(id)) { done.add(id); fn(); }
  };

  // a sword hit: light, red flash, shake and a sound
  const hit = (power, sound = 'slash') => {
    hooks.light(g.position.x, g.position.z);
    hooks.flash(0.45 + 0.4 * power);
    hooks.shake(0.5 + power);
    if (sound === 'slash') hooks.slash(0.5 + 0.3 * power);
    else hooks.clang(0.5 + 0.3 * power);
  };

  // ---------- 1. LUNGE: from behind, an X of two cuts ----------
  function lunge(t, o) {
    const spread = seg(t, 0, 0.4);
    const upL = seg(t, 0.45, 0.8), upR = seg(t, 0.5, 0.85);
    const cutR = seg(t, 0.95, 1.08), cutL = seg(t, 1.2, 1.33);
    const baseX = lerp(-0.12, -0.7, spread);

    o.dist = lerp(st.d0, 1.3, seg(t, 0, 0.45));
    o.armX[0] = lerp(lerp(baseX, -2.3, upL), -0.25, cutL);
    o.armX[1] = lerp(lerp(baseX, -2.3, upR), -0.25, cutR);
    o.armZ[0] = lerp(0.9 * spread, -0.35, cutL); // the arms cross over each other: an X
    o.armZ[1] = lerp(0.9 * spread, -0.35, cutR);
    o.lean = 0.15 * spread + 0.35 * seg(t, 0.9, 1.1);
    o.flare = 1 + 1.5 * spread;
    o.shake = 0.02;

    at('scrape', 0.05, () => hooks.scrape(0.8, 0.15));
    at('cut1', 0.97, () => hit(0.8));
    at('cut2', 1.22, () => hit(1, 'clang'));

    o.roll = kick(t, 0.97, -0.18, 6) + kick(t, 1.22, 0.22, 6);
    o.dy = -0.5 * seg(t, 1.3, 1.9);            // your knees give way
    o.cp = 0.3 * seg(t, 1.3, 1.9);             // you fall backward, looking up
    o.black = seg(t, 1.55, 2.0);
  }

  // ---------- 2. LOOM: the empty hood fills the screen ----------
  function loom(t, o) {
    const come = seg(t, 0.8, 2.6);
    const low = seg(t, 1.2, 2.6);
    const stab = seg(t, 2.85, 2.97);

    o.dist = lerp(lerp(st.d0, 3.2, seg(t, 0, 0.3)), 1.75, come);
    o.scale = lerp(1, 1.25, come);
    o.lean = 0.55 * low;                        // it bends down to your eye level
    o.y = -0.55 * low;                          // and sinks a little, so the hood is in front of your face
    o.flare = 1 + come;
    o.shake = 0.01 + 0.02 * come;
    o.armZ[0] = o.armZ[1] = lerp(0.35 * come, -0.3, stab);
    o.armX[0] = o.armX[1] = lerp(-0.12, -1.5, stab); // both swords point at you and close in

    at('quiet', 0.2, () => hooks.silence(3.2));      // the train goes silent
    at('whisper', 0.5, () => hooks.whisper(0, 0.1));
    at('breath', 1.0, () => hooks.breath(0, 0.2));
    at('scrape', 1.1, () => hooks.scrape(1.2, 0.12));
    at('stab', 2.9, () => { hit(1); hooks.clang(0.8); });

    o.close = 0.9 * seg(t, 1.6, 2.9) + 0.1 * seg(t, 2.9, 3.0); // the edges of the screen go black first
    o.black = seg(t, 2.95, 3.3);
    o.cp = 0.12 * low;                          // you are forced to look up into it
    o.dy = 0.05 * come;
    o.roll = kick(t, 2.9, 0.15, 8);
  }

  // ---------- 3. GUILLOTINE: it rears up, trembles, then both swords crash down ----------
  function guillotine(t, o) {
    const rise = seg(t, 0.3, 1.2);
    const chop = seg(t, 1.75, 1.88);
    const after = seg(t, 1.85, 2.2);

    o.dist = lerp(lerp(st.d0, 2.2, seg(t, 0, 0.35)), 1.0, seg(t, 1.75, 1.9));
    o.scale = lerp(1, 1.15, rise);
    o.lean = lerp(-0.18 * rise, 0.5, chop);     // it rears back, then falls forward
    o.armX[0] = o.armX[1] = lerp(lerp(-0.12, -2.3, rise), -0.45, chop);
    o.armZ[0] = o.armZ[1] = 0.35 * rise;
    o.flare = 1 + 1.2 * rise;
    o.shake = 0.05 * seg(t, 1.2, 1.7);          // it trembles right before it strikes

    at('quiet', 0.3, () => hooks.silence(2.2));
    at('whisper', 0.4, () => hooks.whisper(-0.5, 0.12));
    at('chop', 1.8, () => { hit(1); hooks.shake(1.5); hooks.thud(0.9); });

    o.dy = -0.9 * after;                        // you drop to the floor
    o.roll = 0.5 * after;
    o.cp = 0.25 * after;
    o.black = seg(t, 1.9, 2.3);
  }

  // ---------- 4. IMPALE: both swords point at you, then you are lifted ----------
  function impale(t, o) {
    const aim = seg(t, 0.5, 1.0);
    const lift = seg(t, 1.6, 2.2);

    o.dist = lerp(lerp(lerp(st.d0, 3.2, seg(t, 0, 0.4)), 1.3, seg(t, 0.6, 1.5)), 0.7, seg(t, 1.55, 1.65));
    o.scale = 1.1;
    o.lean = lerp(0.2, 0.35, lift);
    o.armX[0] = o.armX[1] = lerp(-0.12, -1.5, aim);
    o.armZ[0] = o.armZ[1] = -0.5 * aim;         // the blades lean in toward each other, aimed at you
    o.flare = 1 + 0.8 * aim;
    o.shake = 0.015 + 0.03 * lift;

    at('quiet', 0.3, () => hooks.silence(2.6));
    at('scrape', 0.7, () => hooks.scrape(1.0, 0.14));
    at('stab', 1.6, () => { hit(1); hooks.clang(1); hooks.shake(1.4); });

    o.dy = 0.7 * lift;                          // you are lifted off the floor
    o.cp = -0.2 * lift;                         // your head hangs
    o.roll = 0.25 * lift + 0.03 * Math.sin(t * 30) * lift;
    o.close = seg(t, 1.75, 2.5);
    o.black = seg(t, 2.3, 2.7);
  }

  // ---------- 5. SWALLOW: no blades, the smoke itself closes over you ----------
  function swallow(t, o) {
    const open = seg(t, 0.4, 1.2);
    const grow = seg(t, 0.6, 2.2);

    o.dist = lerp(lerp(st.d0, 2.6, seg(t, 0, 0.3)), 0.6, seg(t, 0.6, 1.9));
    o.scale = lerp(1, 2.6, grow);               // it swells into a cloud
    o.armZ[0] = o.armZ[1] = 1.0 * open;         // arms spread wide like an opening cloak
    o.armX[0] = o.armX[1] = lerp(-0.12, -0.9, open);
    o.lean = 0.35 * seg(t, 0.8, 2.0);
    o.flare = 1 + 3 * seg(t, 0.4, 2.0);         // the smoke tendrils whip around
    o.shake = 0.06 * seg(t, 0.4, 2.0);

    at('quiet', 0.3, () => hooks.silence(3.5));
    at('whisper1', 0.2, () => hooks.whisper(-0.7, 0.14));
    at('whisper2', 0.9, () => hooks.whisper(0.7, 0.16));
    at('scrape', 1.3, () => hooks.scrape(1.2, 0.18));
    at('end', 2.75, () => { hooks.clang(0.25); hooks.silence(6); hooks.shake(0.4); });

    o.close = seg(t, 1.0, 2.3);
    o.black = seg(t, 2.2, 2.7);
    o.roll = 0.08 * Math.sin(t * 2) * seg(t, 1.2, 2.4);
    o.cp = 0.15 * seg(t, 1.5, 2.5);
  }

  const RUN = { lunge, loom, guillotine, impale, swallow };

  return {
    get active() { return st.on; },
    get kind() { return st.kind; },
    cam,

    // kinds: one name or a list to choose from (it avoids repeating the last one)
    start(kinds, ux, uz, d0) {
      if (st.on) return;
      const pool = [].concat(kinds);
      const fresh = pool.filter((k) => k !== st.last);
      const use = fresh.length ? fresh : pool;
      const kind = use[Math.floor(Math.random() * use.length)];

      st.on = true;
      st.kind = kind;
      st.last = kind;
      st.t = 0;
      st.ux = ux;
      st.uz = uz;
      st.d0 = d0;
      done.clear();

      darkness.setForced(true);
      hooks.deathText(INFO[kind].text);
      hooks.caught(Math.round((INFO[kind].dur - 0.15) * 1000)); // freezes you; the death screen comes when the dark closes
    },

    update(dt) {
      if (!st.on) return;
      st.t += dt;
      const t = st.t;
      const p = getPlayer();

      // your view is dragged round to face it (it stays facing it, a little level)
      const d = wrap(Math.atan2(-st.ux, -st.uz) - p.yaw);
      setView(p.yaw + d * Math.min(1, dt * 8), p.pitch + (0.05 - p.pitch) * Math.min(1, dt * 4));

      const o = {
        dist: st.d0, y: 0, lean: 0, scale: 1, flare: 1, shake: 0,
        armX: [-0.12, -0.12], armZ: [0, 0],
        close: 0, black: 0, dy: 0, roll: 0, cp: 0,
      };
      RUN[st.kind](t, o);

      // where it stands: on the line between you and where it started
      const x = clamp(p.x + st.ux * o.dist, -1.2, 1.2);
      const z = clamp(p.z + st.uz * o.dist, -11.6, 11.6);
      g.position.set(x, o.y, z);
      g.rotation.y = Math.atan2(p.x - x, p.z - z); // it faces you

      darkness.setPose({ lean: o.lean, scale: o.scale, flare: o.flare, shake: o.shake, armX: o.armX, armZ: o.armZ });

      cam.dy = o.dy;
      cam.roll = o.roll;
      cam.pitch = o.cp;
      hooks.screen(o.close, o.black);

      if (t >= INFO[st.kind].dur) st.on = false; // the pose and the black screen stay until the death screen
    },
  };
}
