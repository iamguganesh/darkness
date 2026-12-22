import { cinematicSound, endingFrame } from './cinema.js';
// ============================================================================
//  ending.js : ENDING 1 (the rear windshield escape), version 3
//  It runs INSIDE the real game scene: the same outside world (outside.js), the same ghost
//  (darkness.js), the same rear cab and track. It only moves the camera, slows the train,
//  and adds the red sentence. Nothing is rebuilt, so nothing can change between shots.
//
//  climb out -> jump -> run -> look back -> the ghost stands in the broken windshield -> red text
//
//  v3 fixes: no pale "glass" panel behind the ghost, one half-turn instead of two full spins,
//  a closer zoom on the real ghost, no extra red lights, less fog change (the train stays dark).
// ============================================================================
import * as THREE from 'three';

// ---------- things you can change ----------
const ENDING_TEXT = 'I can still hear you breathing.';
const STOP_DIST = 13.5;     // metres the train rolls before it stops (this keeps the shots the same at any speed)
const TAIL_LIGHTS = true;  // small red lights on the back of the train (the game has none, so they are off)
const BACKLIGHT = 0.55;      // soft dark-blue glow behind the ghost so its shape shows (0 = none, 0.5 = strong)
const GHOST_X = -0.65;      // where the ghost stands in the rear cab (the windshield has a bar at x = 0)
const GHOST_Y = -0.08;        // how high it floats (do not go above 0.15, the cab ceiling is at 2.6)
const GHOST_BACK = 1.35;    // metres behind the windshield
const GHOST_AIM_Y = 1.8;    // the camera looks at this height on the ghost
const FOG_FAR = 30;         // how far you can see during the ending (the game uses 18)
const ZOOM_END_FOV = 7;     // the final zoom on the ghost (smaller = closer)

// timeline (seconds)
const T_AIR0 = 2.4;         // the climb ends, the jump starts
const T_LAND = 3.4;         // you hit the ground
const T_RUN0 = 3.7;         // you start to run
const T_RUN1 = 7.9;         // you stop and turn around
const T_TURN1 = 9.7;        // the turn ends, the zoom starts
const TEXT_AT = 11.0;       // the red sentence starts to appear
const WORD_GAP = 0.45;      // seconds between two words
const T_HOLD = 17.2;        // the picture starts to fade to black
const T_END = 18.6;         // the ending card appears

// where you stand once you are out (x is in the train's frame, the track is at x = 0, rails at +-0.7)
const RUN_X0 = 0.4;
const RUN_X1 = 0.45;
const GROUND_EYE = 0.5;     // outside.js has the ground at y = -1.1, so eyes at 0.5

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));   // any angle -> between -180 and 180 degrees
const div = (css) => { const d = document.createElement('div'); d.style.cssText = css; return d; };

// smooth steps between keyframes: key(t, [[time, value], [time, value], ...])
function key(t, pts) {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (t <= pts[i][0]) {
      const [t0, v0] = pts[i - 1];
      const [t1, v1] = pts[i];
      return lerp(v0, v1, smooth((t - t0) / (t1 - t0)));
    }
  }
  return pts[pts.length - 1][1];
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ============================================================================
//  Sound (made with code, like the rest of the game)
// ============================================================================
function makeAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    const nb = ctx.createBuffer(1, len, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;

    const burst = (dur, type, freq, vol, delay = 0) => {
      const t = ctx.currentTime + delay;
      const s = ctx.createBufferSource();
      s.buffer = nb;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t);
      s.stop(t + dur + 0.02);
    };
    const tone = (freq, dur, vol, type = 'sine', toFreq = null, delay = 0) => {
      const t = ctx.currentTime + delay;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (toFreq) o.frequency.exponentialRampToValueAtTime(toFreq, t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 0.02);
    };

    // night wind
    const ws = ctx.createBufferSource();
    ws.buffer = nb;
    ws.loop = true;
    const wf = ctx.createBiquadFilter();
    wf.type = 'lowpass';
    wf.frequency.value = 420;
    const wg = ctx.createGain();
    wg.gain.value = 0.04;
    ws.connect(wf).connect(wg).connect(master);
    ws.start();

    return {
      ctx,
      wind(v) { wg.gain.setTargetAtTime(v, ctx.currentTime, 0.3); },
      thud() { tone(90, 0.3, 0.35, 'sine', 40); burst(0.12, 'lowpass', 300, 0.25); },
      glass() { burst(0.5, 'highpass', 3500, 0.12); tone(2600, 0.25, 0.02, 'sine', 1800); },
      whoosh() { burst(0.9, 'bandpass', 700, 0.12); },
      step() { burst(0.06, 'lowpass', 260, 0.3); tone(90, 0.07, 0.14, 'sine', 55); },
      dread() { tone(40, 3.2, 0.32, 'sine', 30); burst(3, 'lowpass', 160, 0.1); },
      sting() { tone(55, 2.4, 0.3, 'sawtooth', 28); burst(1.6, 'bandpass', 3000, 0.04, 0.1); },
      end() {
        master.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
        setTimeout(() => { try { ctx.close(); } catch (e) { /* already closed */ } }, 2500);
      },
    };
  } catch (err) {
    return new Proxy({}, { get: () => () => {} });
  }
}

// ============================================================================
//  The ending itself
//  scene, camera : the game's own
//  host          : the group the ghost lives in (the player's compartment)
//  darkness      : the game's own ghost (js/darkness.js)
//  zRear         : where the rear windshield is, in the compartment's frame (CAB_JOINT + CAB_LEN)
// ============================================================================
export function createEnding({ scene, camera, host, darkness, zRear, hideEls = [], onDone = null }) {
  let active = false;
  let started = false;
  let finished = false;
  let pl = null;          // the plan, worked out when the ending starts
  let audio = null;
  const rim = new THREE.PointLight(0x9ccfff,0,4);
  let t = 0;
  let nextStep = 0;
  let wordsShown = 0;
  const ev = {};

  // ---------- the screen on top of the game: black bars, fade, red words, end card ----------
  const root = div('position:fixed;inset:0;z-index:1000;touch-action:none;user-select:none;-webkit-user-select:none;font-family:system-ui,sans-serif;display:none');
  const fadeEl = div('position:absolute;inset:0;background:#000;opacity:1');
  const barTop = div('position:absolute;left:0;right:0;top:0;height:10%;background:#000');
  const barBot = div('position:absolute;left:0;right:0;bottom:0;height:10%;background:#000');
  const textEl = div(
    'position:absolute;left:0;right:0;bottom:16%;text-align:center;padding:0 24px;color:#ff1a1a;font-weight:300;' +
    'font-size:clamp(16px,3.6vw,34px);letter-spacing:.18em;line-height:1.5;pointer-events:none;' +
    'text-shadow:0 0 12px rgba(255,0,0,.8),0 0 34px rgba(255,0,0,.45)'
  );
  const words = ENDING_TEXT.split(' ').map((word) => {
    const s = document.createElement('span');
    s.textContent = word + ' ';
    s.style.cssText = 'opacity:0;transition:opacity .5s ease';
    textEl.appendChild(s);
    return s;
  });
  const cardEl = div(
    'position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;' +
    'background:#000;color:#cfcfcf;letter-spacing:.35em;text-transform:uppercase'
  );
  cardEl.innerHTML =
    '<div style="font-size:clamp(16px,3vw,26px);font-weight:300">Ending 1</div>' +
    '<button style="margin-top:28px;padding:9px 22px;border-radius:18px;border:1px solid rgba(255,255,255,.4);' +
    'background:rgba(255,255,255,.06);color:#ddd;font-size:14px;letter-spacing:.2em;cursor:pointer">Play again</button>';
  let music;
  endingFrame(root,cardEl,'The Last Window');
  cardEl.querySelector('button').addEventListener('click', () => location.reload());
  root.append(fadeEl, barTop, barBot, textEl, cardEl);
  document.body.appendChild(root);

  // ---------- the plan: train speed, where you run, where the camera looks ----------
  function makePlan(o) {
    const v0 = clamp(o.v0 || 0, 3.5, 7);              // the train's speed when you climb out (m/s)
    const tStop = (2 * STOP_DIST) / v0;               // it brakes to a full stop in STOP_DIST metres
    const brake = v0 / tStop;
    const dist = (tt) => { const s = Math.min(tt, tStop); return v0 * s - 0.5 * brake * s * s; };
    const speed = (tt) => (tt < tStop ? v0 - brake * tt : 0);

    // in "ground" terms: the train's rear is at -dist(t); you jump out of it and stay on the ground
    const jumpW = -dist(T_AIR0) - 0.2;
    const landW = jumpW + 1.5;

    // the run, worked out once: it speeds up, then slows down so you can stop and turn
    const runSpeed = (tt) => 3.2 * smooth((tt - T_RUN0) / 0.6) * (1 - smooth((tt - 7.1) / 0.8));
    const tab = [];
    let z = landW;
    for (let tt = T_RUN0; tt <= T_RUN1 + 0.05; tt += 0.02) { tab.push(z); z += runSpeed(tt) * 0.02; }
    const runW = (tt) => {
      const f = (tt - T_RUN0) / 0.02;
      const i = Math.min(tab.length - 2, Math.max(0, Math.floor(f)));
      return lerp(tab[i], tab[i + 1], clamp(f - i));
    };
    const endW = runW(T_RUN1);

    // where the camera ends up (in the train's frame), and the direction to the ghost
    const camZ1 = zRear + endW + dist(T_RUN1);
    const ghostZ = zRear - GHOST_BACK;
    const dx = RUN_X1 - GHOST_X;
    const dz = camZ1 - ghostZ;
    const pitchG = Math.atan2(GHOST_AIM_Y - GROUND_EYE, Math.hypot(dx, dz));

    // the player's yaw in the game can be any number (many turns add up), so every angle is
    // lined up with the shortest way round. This is what stops the camera spinning twice.
    const yaw0 = o.yaw || 0;
    const yawOut = yaw0 + wrap(Math.PI - yaw0);                          // looking out of the back
    const yawG = yawOut + wrap(Math.atan2(dx, dz) - yawOut);             // looking at the ghost: a half turn away

    return {
      v0, tStop, dist, speed, landW, jumpW, runSpeed, runW, endW, camZ1, ghostZ, yawG, pitchG, yawOut,
      x0: o.playerX || 0,
      z0: clamp((o.playerZ || zRear - 1.8) - zRear, -2.8, -1.0),
      y0: 1.6,
      pitch0: o.pitch || 0,
      yaw0,
      fov0: camera.fov,
    };
  }

  // ---------- the camera, second by second (all in the train's frame) ----------
  function pose(tt) {
    const p = { x: 0, y: GROUND_EYE, z: 0, pitch: 0, yaw: pl.yawOut, roll: 0, fov: 60 };
    const tz = (zW) => zRear + zW + pl.dist(tt);       // from "ground" to the train's frame

    if (tt < T_AIR0) {
      // 1. CLIMB: close and slow. You pull yourself over the dashboard and the broken glass.
      const lz = key(tt, [
        [0, pl.z0], [0.7, lerp(pl.z0, -0.2, 0.25)], [1.2, lerp(pl.z0, -0.2, 0.55)],
        [1.9, lerp(pl.z0, -0.2, 0.85)], [T_AIR0, -0.2],
      ]);
      const pitchKey = key(tt, [[0, 0], [0.7, -0.25], [1.4, -0.5], [2.1, -0.35], [T_AIR0, -0.2]]);
      p.z = zRear + lz;
      p.y = key(tt, [[0, pl.y0], [0.6, pl.y0 - 0.15], [1.2, 1.7], [1.8, 2.05], [T_AIR0, 1.9]]);
      p.x = lerp(pl.x0, RUN_X0, smooth(tt / 1.6)) + Math.sin(tt * 2.2) * 0.04;   // slips past the middle bar
      p.pitch = pitchKey + pl.pitch0 * (1 - smooth(tt / 0.7));
      p.yaw = lerp(pl.yaw0, pl.yawOut, smooth(tt / 0.9)) + Math.sin(tt * 3.1) * 0.04;
      p.roll = Math.sin(tt * 4.3) * 0.03;
      p.fov = lerp(pl.fov0, 58, tt / T_AIR0);
    } else if (tt < T_LAND) {
      // 2. JUMP: the view opens wide, tilts, and falls
      const q = (tt - T_AIR0) / (T_LAND - T_AIR0);
      p.x = lerp(RUN_X0 + Math.sin(T_AIR0 * 2.2) * 0.04, RUN_X0, q);
      p.z = tz(lerp(pl.jumpW, pl.landW, q));
      p.y = lerp(1.9,GROUND_EYE,q) + 4.905*q*(1-q);
      p.pitch = -0.2 + 0.35 * Math.sin(Math.PI * q) - 0.35 * q * q * q;
      p.yaw = pl.yawOut + Math.sin(T_AIR0 * 3.1) * 0.04 * (1 - q) - Math.sin(Math.PI * q) * 0.1;
      p.roll = Math.sin(T_AIR0 * 4.3) * 0.03 * (1 - q) + Math.sin(Math.PI * q) * 0.12;
      p.fov = lerp(58, 80, smooth(q));
    } else if (tt < T_RUN0) {
      // 3. LANDING: a hard stumble
      const s = (tt - T_LAND) / (T_RUN0 - T_LAND);
      p.x = RUN_X0;
      p.z = tz(pl.landW);
      p.y = GROUND_EYE - 0.32 * Math.sin(Math.PI * Math.sqrt(s)) * (1-.36*s);
      p.pitch = lerp(-0.55, -0.05, smooth(s));
      p.roll = Math.sin(Math.PI * s) * 0.08;
      p.fov = lerp(80, 62, smooth(s));
    } else if (tt < T_RUN1) {
      // 4. RUN: along the track, the camera bobs with every step
      const amp = pl.runSpeed(tt) / 3.2;
      p.x = lerp(RUN_X0, RUN_X1, smooth((tt - T_RUN0) / (T_RUN1 - T_RUN0))) + Math.sin(tt * 5.05) * 0.03 * amp;
      p.z = tz(pl.runW(tt));
      p.y = GROUND_EYE + Math.sin((tt-T_RUN0)*Math.PI*2/.31 + Math.PI/2) * 0.045 * amp;
      p.pitch = -0.05 + Math.sin(tt * 10.1) * 0.015 * amp;
      p.yaw = pl.yawOut + Math.sin(tt * 2.6) * 0.03 * amp;
      p.roll = Math.sin(tt * 5.05) * 0.02 * amp;
      p.fov = 62;
    } else if (tt < T_TURN1) {
      // 5. LOOK BACK: you stop and turn around slowly (one half turn)
      const k = smooth((tt - T_RUN1) / (T_TURN1 - T_RUN1));
      p.x = RUN_X1;
      p.z = pl.camZ1;
      p.y = GROUND_EYE + Math.sin(tt * 1.4) * 0.01;
      p.yaw = lerp(pl.yawOut, pl.yawG, k);
      p.pitch = lerp(-0.05, pl.pitchG, k);
      p.fov = lerp(62, 48, k);
    } else {
      // 6. ZOOM on the ghost: fast first, then a slow creep
      const a = tt - T_TURN1;
      p.x = RUN_X1;
      p.z = pl.camZ1 - 0.12 * a;
      p.y = GROUND_EYE + Math.sin(tt * 1.4) * 0.006;
      p.yaw = pl.yawG + Math.sin(tt * 0.9) * 0.002;
      p.pitch = pl.pitchG + .008*smooth(a/4);
      p.fov = a < 2 ? lerp(48, 14, smooth(a / 2)) : lerp(14, ZOOM_END_FOV, clamp((a - 2) / 4));
    }
    return p;
  }

  // ---------- extras (kept as small as possible; nothing of the world is rebuilt) ----------
  function addProps() {
    const glowTex = glowTexture();
    const additive = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };

    // a very soft dark-blue glow far back in the rear cab, only so the ghost shows as a black shape.
    // (a soft round glow, no flat panel, so nothing in the windshield can look like glass)
    if (BACKLIGHT > 0) {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x5f7894, opacity: BACKLIGHT, fog: false, ...additive }));
      halo.position.set(0, 1.6, zRear - 4.2);
      halo.scale.set(3.0, 2.4, 1);
      scene.add(halo);
    }

    if (TAIL_LIGHTS) {
      [-1, 1].forEach((s) => {
        const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.1, 12), new THREE.MeshBasicMaterial({ color: 0xff3322, fog: false }));
        lamp.position.set(s * 1.0, 0.65, zRear + 0.07);
        scene.add(lamp);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff3a22, opacity: 0.7, fog: false, ...additive }));
        sp.position.set(s * 1.0, 0.65, zRear + 0.2);
        sp.scale.set(1.8, 1.8, 1);
        scene.add(sp);
      });
    }
  }

  // ---------- start / finish ----------
  // o = { v0: train speed (m/s), playerX, playerZ, yaw, pitch }  (the player's place in the game)
  function start(o = {}) {
    if (started) return;
    started = true;
    active = true;
    pl = makePlan(o);
    hideEls.forEach((el) => { if (el) el.style.visibility = 'hidden'; });
    scene.fog.far = FOG_FAR;

    // the real ghost, in the rear cab (hidden until you have jumped)
    host.add(darkness.group);
    darkness.group.position.set(GHOST_X, GHOST_Y, pl.ghostZ);
    darkness.group.rotation.set(0, 0, 0);
    darkness.group.visible = false;
    darkness.resetPose();
    rim.position.set(.25,2.35,zRear+.12);
    scene.add(rim);

    addProps();
    audio = makeAudio();
    music = cinematicSound('rear',audio.ctx,o.musicMuted);
    root.style.display = 'block';
    fadeEl.style.opacity = '1';
  }

  function finish() {
    finished = true;
    music.stop(); audio.end();
    cardEl.style.display = 'flex';
    if (onDone) onDone();
  }

  // the ghost moves exactly like it does in the game (darkness.js update)
  function animateGhost() {
    const reach = smooth((t-12.7)/2.35);
    darkness.setForced(t>T_LAND);
    darkness.group.position.z=pl.ghostZ + reach*.46;
    darkness.group.rotation.y=.35*(1-smooth((t-9.9)/1.4));
    darkness.setPose({lean:.07*reach,armX:[-.12-.59*reach,-.16],flare:1+reach});
    rim.intensity=(1.25+2.5*reach)*smooth((t-9.8)/1.5)*(1-smooth((t-16.4)/.24));
    darkness.update(t);
  }

  // call every frame (main.js renders the scene itself)
  function update(rawDt) {
    if (!active || finished) return;
    const dt = Math.min(rawDt, 0.05);
    t += dt;

    animateGhost();

    music.tick(t);
    const P = pose(t);
    const fov = Math.min(100, P.fov);
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.position.set(P.x, P.y, P.z);
    camera.rotation.set(P.pitch, P.yaw, P.roll);

    // sounds
    if (!ev.c1 && t > 0.9) { ev.c1 = true; audio.thud(); }
    if (!ev.c2 && t > 1.7) { ev.c2 = true; audio.glass(); }
    if (!ev.jump && t >= T_AIR0) { ev.jump = true; audio.whoosh(); audio.wind(0.1); }
    if (!ev.land && t >= T_LAND) { ev.land = true; audio.thud(); }
    if (t > T_RUN0 + 0.15 && t < T_RUN1 - 0.5 && t >= nextStep) { audio.step(); nextStep = t + 0.31; }
    if (!ev.dread && t >= T_RUN1) { ev.dread = true; audio.dread(); audio.wind(0.03); }
    if (!ev.sting && t >= TEXT_AT) { ev.sting = true; audio.sting(); }

    // the red sentence: one word at a time
    if (t >= TEXT_AT) {
      const n = Math.min(words.length, Math.floor((t - TEXT_AT) / WORD_GAP) + 1);
      while (wordsShown < n) words[wordsShown++].style.opacity = '1';
    }

    // fade in at the start, fade out at the end
    fadeEl.style.opacity = Math.max(1 - smooth(t / 0.9), smooth((t - T_HOLD) / (T_END - T_HOLD))).toFixed(3);

    if (t >= T_END) finish();
  }

  return {
    get active() { return active; },
    get trainSpeed() { return pl ? pl.speed(t) : 0; },   // m/s: main.js uses it to scroll the outside world
    start,
    update,
  };
}
