import { cinematicSound, endingFrame } from './cinema.js';
// ============================================================================
//  ending2.js : ENDING 2 (the station platform)
//  The train has stopped at the station and the player walks out of an open door.
//  Cinematic, and the camera never looks back.
//
//  the door -> step out -> turn along the platform -> a slow walk (more shots come in the next steps)
// ============================================================================
import * as THREE from 'three';

// ---------- things you can change ----------
const FOG_FAR = 30;        // how far you can see on the platform
const EYE = 1.6;           // eye height
const WALK_SPEED = 2.2;    // metres per second along the platform (a calm walk)
const DOOR_Z = 1.5;        // the side door of every compartment
const DOOR_X = 1.9;        // standing in the doorway
const OUT_X = 3.6;         // just outside on the platform (its edge is at 2.3)
const WALK_X = 5.2;        // the line the camera walks along

// timeline (seconds)
const T_DOOR = 2.6;        // the camera reaches the doorway
const T_OUT = 5.4;         // the camera is out on the platform and faces along it
const T_WALK = 24;         // the walk ends (for now the picture fades to black here)
const T_END = 27;          // the end card

// the words (the second line is bigger and comes faster)
const TEXT = 'DON’T LOOK BACK!';
const T_TEXT1 = 10;        // the first line starts to appear
const T_TEXT2 = 14.5;      // the second line starts
const WORD_GAP1 = 0.5;     // seconds between two words, first line
const WORD_GAP2 = 0.22;    // the second line is faster

const STEP_W = 5.7;        // the walking rhythm (one step every 0.55 seconds). The camera and the footsteps both use it

// the exit light far ahead, and the darkness closing in
const EXIT_Z = -55;        // where the bright doorway stands (the platform goes on past it)
const FOG_END = 8;         // how close the darkness gets (the fog distance when the dimming is finished)
const T_DARK = 16;         // the dimming is finished by here

// the shadows on the floor
const T_SHADOW = 9;        // the second shadow starts to appear
const T_SHADOW_END = 23;   // by here it stands right behind you
const OWN_LEN = 7;         // length of your own shadow on the floor (metres)
const IT_LEN = 14;         // length of the other shadow
const GAP0 = 8;            // metres behind you where its feet start
const GAP1 = 0.6;          // and where they end up

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));   // any angle -> between -180 and 180 degrees
const div = (css) => { const d = document.createElement('div'); d.style.cssText = css; return d; };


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

// a soft strip of light: bright at the top (the door end), fading toward you, and soft at the sides
function stripTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d');
  const v = g.createLinearGradient(0, 0, 0, 128);
  v.addColorStop(0, 'rgba(255,244,224,0.9)');
  v.addColorStop(1, 'rgba(255,244,224,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 64, 128);
  g.globalCompositeOperation = 'destination-in';
  const h = g.createLinearGradient(0, 0, 64, 0);
  h.addColorStop(0, 'rgba(0,0,0,0)');
  h.addColorStop(0.5, 'rgba(0,0,0,1)');
  h.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = h;
  g.fillRect(0, 0, 64, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a person's shadow: the head at the top of the picture (the far end), the feet at the bottom (near you)
function figureTexture(swing) {
  const W = 64;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.shadowColor = '#000';
  g.shadowBlur = 5;
  g.translate(32, 0);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  function limb(x, y, jointX, jointY, endX, endY, width) {
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x,y);
    g.lineTo(jointX,jointY);
    g.lineTo(endX,endY);
    g.stroke();
  }
  g.beginPath();
  g.ellipse(2*swing, 27, 11, 17, .08*swing, 0, 2*Math.PI);
  g.fill();
  limb(2*swing,35,0,49,0,60,12);
  for (const side of [-1,1]) {
    // Opposite arm and knee advance together under the platform lamps.
    const phase = swing * side;
    limb(15*side, 63, (22+phase)*side, 96+12*phase, 21*side, 139+29*phase, 9);
    limb(7*side, 141, 9*side, 190-18*phase, 10*side, 244-30*phase, 13);
    g.beginPath();
    g.moveTo(0,46);
    g.bezierCurveTo(29*side,51,17*side,75,14*side,109);
    g.lineTo(14*side,146);
    g.lineTo(0,146);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// the Darkness: a peaked hood, drooping shoulders, a smoky tail and two long pale swords (the top is the far end)
function ghostTexture() {
  const W = 64;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const cx = W / 2;
  g.fillStyle = '#000';
  g.strokeStyle = '#000';
  g.shadowColor = '#000';
  g.shadowBlur = 4;

  // the hood and the body: one flowing shape, with no neck and no legs
  g.beginPath();
  g.moveTo(cx, 4);                                          // the peak of the hood
  g.bezierCurveTo(cx + 8, 26, cx + 13, 44, cx + 12, 62);    // the right side of the hood
  g.bezierCurveTo(cx + 24, 70, cx + 27, 90, cx + 22, 120);  // the shoulder, drooping
  g.bezierCurveTo(cx + 18, 160, cx + 12, 200, cx + 4, 246); // down into a thin tail
  g.lineTo(cx, 236);
  g.lineTo(cx - 4, 250);                                    // a ragged tip
  g.bezierCurveTo(cx - 12, 200, cx - 18, 160, cx - 22, 120);
  g.bezierCurveTo(cx - 27, 90, cx - 24, 70, cx - 12, 62);
  g.bezierCurveTo(cx - 13, 44, cx - 8, 26, cx, 4);
  g.closePath();
  g.fill();

  // smoke hanging from the body
  g.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const x = cx + (i - 4) * 4;
    g.beginPath();
    g.moveTo(x, 150 + Math.abs(i - 4) * 6);
    g.lineTo(x + (Math.random() - 0.5) * 6, 205 + Math.random() * 45);
    g.stroke();
  }

  // two arms hanging down, each ending in a long thin sword
  [-1, 1].forEach((s) => {
    g.lineWidth = 7;                                        // the sleeve (dark)
    g.beginPath();
    g.moveTo(cx + s * 20, 84);
    g.lineTo(cx + s * 27, 140);
    g.stroke();
    g.shadowBlur = 0;                                       // the blade is sharp and pale, so it shows on the dark floor
    g.strokeStyle = '#aab7c4';
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(cx + s * 27, 140);
    g.lineTo(cx + s * 30, 252);
    g.stroke();
    g.lineWidth = 2;                                        // the crossguard
    g.beginPath();
    g.moveTo(cx + s * 22, 142);
    g.lineTo(cx + s * 33, 142);
    g.stroke();
    g.strokeStyle = '#000';
    g.shadowBlur = 4;
  });

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- Sound (made with code, like the rest of the game) ----------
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
      const t0 = ctx.currentTime + delay;
      const s = ctx.createBufferSource();
      s.buffer = nb;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t0);
      s.stop(t0 + dur + 0.02);
    };
    const tone = (freq, dur, vol, type = 'sine', toFreq = null, delay = 0) => {
      const t0 = ctx.currentTime + delay;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0);
      if (toFreq) o.frequency.exponentialRampToValueAtTime(toFreq, t0 + dur);
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    };

    // a quiet low room tone that never stops
    const ns = ctx.createBufferSource();
    ns.buffer = nb;
    ns.loop = true;
    const nf = ctx.createBiquadFilter();
    nf.type = 'lowpass';
    nf.frequency.value = 300;
    const ng = ctx.createGain();
    ng.gain.value = 0.035;
    ns.connect(nf).connect(ng).connect(master);
    ns.start();

    // the train's hum (it dies away)
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 50;
    const hf = ctx.createBiquadFilter();
    hf.type = 'lowpass';
    hf.frequency.value = 180;
    const hg = ctx.createGain();
    hg.gain.value = 0.09;
    hum.connect(hf).connect(hg).connect(master);
    hum.start();

    // the drone: two low notes, getting louder
    const dg = ctx.createGain();
    dg.gain.value = 0;
    const dlp = ctx.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 240;
    [41, 61.5].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i ? 'triangle' : 'sawtooth';
      o.frequency.value = f;
      o.connect(dlp);
      o.start();
    });
    dlp.connect(dg).connect(master);

    return {
      ctx,
      humFade() { hg.gain.setTargetAtTime(0, ctx.currentTime, 3); },
      droneLevel(v) { dg.gain.setTargetAtTime(v, ctx.currentTime, 0.8); },
      step(odd) { burst(0.07, 'lowpass', odd ? 240 : 300, 0.28); tone(odd ? 85 : 95, 0.08, 0.13, 'sine', 50); },
      chime() { tone(880, 0.5, 0.07); tone(660, 0.6, 0.07, 'sine', null, 0.28); },
      doorsClose() { burst(0.7, 'bandpass', 2600, 0.16); tone(110, 0.25, 0.3, 'sine', 50, 0.55); burst(0.1, 'lowpass', 260, 0.25, 0.55); },
      beat() { tone(58, 0.18, 0.42, 'sine', 38); tone(52, 0.2, 0.3, 'sine', 36, 0.17); },
      sting(big) {
        tone(70, big ? 2.4 : 1.6, big ? 0.38 : 0.26, 'sawtooth', 32);
        burst(big ? 1.8 : 1.2, 'bandpass', big ? 2200 : 1400, big ? 0.12 : 0.07, 0.05);
      },
      swell() {
        const t0 = ctx.currentTime;
        const s = ctx.createBufferSource();
        s.buffer = nb;
        s.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.Q.value = 0.8;
        f.frequency.setValueAtTime(300, t0);
        f.frequency.exponentialRampToValueAtTime(5000, t0 + 2.8);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.22, t0 + 2.6);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 3.4);
        s.connect(f).connect(g).connect(master);
        s.start(t0);
        s.stop(t0 + 3.5);
      },
      end() {
        master.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
        setTimeout(() => { try { ctx.close(); } catch (e) { /* already closed */ } }, 2500);
      },
    };
  } catch (err) {
    return new Proxy({}, { get: () => () => {} });
  }
}

// scene, camera, darkness, outside : the game's own
export function createEnding2({ scene, camera, darkness, outside, hideEls = [] }) {
  let active = false;
  let started = false;
  let t = 0;
  let info = null;
  let exit = null;
  let shadows = null;
  let audio = null;
  let lastStep = -1;
  let nextBeat = 0;
  const ev = {};

  // ---------- the screen on top of the game: black bars, fade, end card ----------
  const root = div('position:fixed;inset:0;z-index:1000;touch-action:none;user-select:none;-webkit-user-select:none;font-family:system-ui,sans-serif;display:none');
  const barTop = div('position:absolute;left:0;right:0;top:0;height:0;background:#000');
  const barBot = div('position:absolute;left:0;right:0;bottom:0;height:0;background:#000');
  const fadeEl = div('position:absolute;inset:0;background:#fff;opacity:0');

    const textEl = div(
    'position:absolute;left:0;right:0;bottom:15%;text-align:center;padding:0 24px;color:#fff;font-weight:300;' +
    'letter-spacing:.2em;line-height:1.4;pointer-events:none;' +
    'text-shadow:0 0 14px rgba(255,255,255,.55),0 0 36px rgba(255,255,255,.3)'
  );
  const makeLine = (size) => {
    const line = div(`font-size:${size}`);
    const words = TEXT.split(' ').map((w) => {
      const s = document.createElement('span');
      s.textContent = w + ' ';
      s.style.cssText = 'opacity:0;transition:opacity .4s ease';
      line.appendChild(s);
      return s;
    });
    textEl.appendChild(line);
    return words;
  };
  const words1 = makeLine('clamp(18px,4vw,38px)');
  const words2 = makeLine('clamp(24px,6vw,58px)');


    const cardEl = div(
    'position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;' +
    'background:#fff;color:#2a2a2a;letter-spacing:.35em;text-transform:uppercase'
  );
  cardEl.innerHTML =
    '<div style="font-size:clamp(16px,3vw,26px);font-weight:300">Ending 2</div>' +
    '<button style="margin-top:28px;padding:9px 22px;border-radius:18px;border:1px solid rgba(0,0,0,.4);' +
    'background:rgba(0,0,0,.05);color:#333;font-size:14px;letter-spacing:.2em;cursor:pointer">Play again</button>';
  let music;
  endingFrame(root,cardEl,'A Second Shadow');
  cardEl.querySelector('button').addEventListener('click', () => location.reload());
  root.append(textEl, barTop, barBot, fadeEl, cardEl);
  document.body.appendChild(root);

  // ---------- the camera, second by second (in the scene's frame: the player's compartment is at the centre) ----------
  function pose(tt) {
    const s = info.side;                    // -1 or 1: the platform you step out on
    const yawOut = -s * Math.PI / 2;        // looking straight out of the door
    const p = { x: 0, y: EYE, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 70 };

    if (tt < T_DOOR) {
      // 1. to the door: from where the player stood, turning to face outside
      const k = smooth(tt / T_DOOR);
      p.x = lerp(info.playerX, s * DOOR_X, k);
      p.z = lerp(info.playerZ, DOOR_Z, k);
      p.yaw = info.yaw + wrap(yawOut - info.yaw) * k;   // the shortest way round
      p.pitch = lerp(info.pitch, 0.04, k);
      p.fov = lerp(70, 64, k);
      p.y = EYE + Math.sin(tt * 4.9) * 0.012;
    } else if (tt < T_OUT) {
      // 2. step out, and turn along the platform (a quarter turn, no more)
      const k = smooth((tt - T_DOOR) / (T_OUT - T_DOOR));
      p.x = lerp(s * DOOR_X, s * OUT_X, k);
      p.z = DOOR_Z - 1.2 * k;
      p.yaw = yawOut + wrap(0 - yawOut) * k;            // ends facing the front of the train
      p.pitch = 0.04;
      p.fov = lerp(64, 60, k);
      p.y = EYE + Math.sin(tt * 4.9) * 0.012;
    } else {
      // 3. the walk: calm, steady, the camera swaying a little with every step
      const w = tt - T_OUT;
      const gait = smooth(w / 2);                       // the steps build up over 2 seconds
      p.x = lerp(s * OUT_X, s * WALK_X, smooth(w / 5));
      p.z = DOOR_Z - 1.2 - WALK_SPEED * w * smooth(w / 3);
      p.yaw = Math.sin(tt * 1.7) * 0.012;
      const glance = smooth((tt-8.3)/2.8)*(1-smooth((tt-12.8)/2.3));
      const second = smooth((tt-16)/2.5)*(1-smooth((tt-20.4)/1.5));
      p.pitch = .03-.46*glance-.55*second + Math.sin(tt*STEP_W)*.005*gait;
      p.yaw -= s*.09*(glance+second);
      p.x += Math.sin(tt*STEP_W)*.033*gait;
      p.y = EYE + Math.abs(Math.sin(tt * STEP_W)) * 0.03 * gait;
      p.roll = Math.sin(tt * STEP_W / 2) * 0.012 * gait;
      p.fov = lerp(60, 54, smooth(w / (T_WALK - T_OUT)));   // the lens slowly narrows
    }
    return p;
  }

    // the bright doorway at the end of the platform, a strip of light on the floor, and a haze around it
  function addExit() {
    const s = info.side;
    const glow = glowTexture();
    const g = new THREE.Group();
    g.position.set(s * WALK_X, 0, EXIT_Z);

    const door = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 3.4).translate(0, 1.7, 0),
      new THREE.MeshBasicMaterial({ color: 0xfff6e6, fog: false, transparent: true, opacity: 0 })
    );
    const additive = { map: glow, fog: false, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false };
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xfff0d0, ...additive }));
    halo.position.set(0, 1.7, 0.2);
    halo.scale.set(18, 18, 1);
    const haze = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffe2b0, ...additive }));
    haze.position.set(0, 1.9, 0.1);
    haze.scale.set(42, 26, 1);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 28).rotateX(-Math.PI / 2).translate(0, 0.03, 14),
      new THREE.MeshBasicMaterial({ map: stripTexture(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    g.add(floor, door, halo, haze);
    scene.add(g);
    exit = { door, halo, haze, floor };
  }

    // a pale pool of light that follows you, your own shadow, and the other one
  function addShadows() {
    const dark = (tex, w, len, order) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false })
      );
      m.renderOrder = order;
      scene.add(m);
      return m;
    };
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: glowTexture(), color: 0xcfd8e8, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    pool.renderOrder = 1;
    scene.add(pool);
    const gait = Array.from({length: 13}, (_, i) => figureTexture(i/6 - 1));
    shadows = { pool, gait, own: dark(gait[6], 0.9, OWN_LEN, 2), it: dark(ghostTexture(), 1.5, IT_LEN, 3) };
  }

  // o = { side: -1 or 1, playerX, playerZ, yaw, pitch }  (where the player stood in the game)
  function start(o = {}) {
    if (started) return;
    started = true;
    active = true;
    info = { side: o.side || 1, playerX: o.playerX || 0, playerZ: o.playerZ || 0, yaw: o.yaw || 0, pitch: o.pitch || 0 };
    t = 0;
    hideEls.forEach((el) => { if (el) el.style.visibility = 'hidden'; });
    outside.lock();                       // the platform stays all around, whatever the train passed before
    scene.fog.far = FOG_FAR;
    addExit();
    addShadows();
    audio = makeAudio();
    music = cinematicSound('platform',audio.ctx,o.musicMuted);
    if (darkness && darkness.group) darkness.group.visible = false;   // this ending never shows it
    root.style.display = 'block';
  }

  // call every frame (main.js renders the scene itself)
  function update(rawDt) {
    if (!active || ev.end) return;
    t += Math.min(rawDt, 0.05);

    music.tick(t);
    const P = pose(t);
    if (camera.fov !== P.fov) { camera.fov = P.fov; camera.updateProjectionMatrix(); }
    camera.position.set(P.x, P.y, P.z);
    camera.rotation.set(P.pitch, P.yaw, P.roll);

    // the darkness closes in while the exit stays bright (the exit ignores the fog)
    scene.fog.far = lerp(FOG_FAR, FOG_END, smooth((t - T_OUT) / (T_DARK - T_OUT)));
    if (exit) {
      const on = smooth((t - T_OUT) / 3);                    // the exit light comes on as the walk starts
      const near = smooth((t - T_OUT) / (T_WALK - T_OUT));   // and grows as you get closer
      const surge = smooth((t-21.5)/1.5);
      const flick = .94+.06*Math.sin(t*13)-.65*Math.exp(-(((t-14.52)/.16)**2));
      exit.halo.scale.setScalar(18+12*surge);
      exit.door.material.color.setRGB(1,.92-.64*surge,.8-.68*surge);
      exit.door.material.opacity = on*flick;
      exit.halo.material.opacity = (0.45 + 0.4 * near) * on * flick;
      exit.haze.material.opacity = (0.15 + 0.25 * near) * on;
      exit.floor.material.opacity = 0.7 * on;
    }

        // the shadows follow the camera. The feet of the tall one creep closer behind you, so its head reaches further ahead.
    if (shadows) {
      const own = smooth((t - (T_OUT + 1.5)) / 2);
      const it = smooth((t - T_SHADOW) / 3);
      const gap = lerp(GAP0, GAP1, smooth((t - T_SHADOW) / (T_SHADOW_END - T_SHADOW)));
      shadows.pool.position.set(P.x, 0.035, P.z - 1);
      shadows.pool.material.opacity = 0.3 * own;
      shadows.own.position.set(P.x, 0.045, P.z - OWN_LEN / 2);
      const swing = Math.sin(t * STEP_W);
      shadows.own.material.map = shadows.gait[Math.round(6 + 6*swing)];
      shadows.own.rotation.y = .018*swing;
      shadows.own.material.opacity = 0.55 * own;
      shadows.it.position.set(P.x - info.side * 0.5 + Math.sin(t * 1.1) * 0.06, 0.047, P.z + gap - IT_LEN / 2);
      shadows.it.rotation.y = .045*Math.sin(t*1.4)*it;
      shadows.it.scale.x = 1+.45*it+.12*Math.sin(t*1.9);
      shadows.it.material.opacity = .95*it;
    }

        // sound
    const stepIdx = Math.floor((t * STEP_W) / Math.PI);
    if (stepIdx !== lastStep) {
      lastStep = stepIdx;
      if (t > T_OUT + 0.8 && t < T_WALK) audio.step(stepIdx % 2);
    }
    if (!ev.hum && t >= T_OUT) { ev.hum = true; audio.humFade(); }
    if (!ev.chime && t >= 6.6) { ev.chime = true; audio.chime(); }
    if (!ev.doors && t >= 7.6) { ev.doors = true; audio.doorsClose(); }
    if (!ev.drone1 && t >= T_SHADOW) { ev.drone1 = true; audio.droneLevel(0.12); }
    if (t >= T_SHADOW && t < T_WALK && t >= nextBeat) {
      audio.beat();
      nextBeat = t + lerp(0.9, 0.45, smooth((t - T_SHADOW) / (T_WALK - T_SHADOW)));
    }
    if (!ev.s1 && t >= T_TEXT1) { ev.s1 = true; audio.sting(false); }
    if (!ev.s2 && t >= T_TEXT2) { ev.s2 = true; audio.sting(true); audio.droneLevel(0.26); }
    if (!ev.swell && t >= T_WALK - 1.2) { ev.swell = true; audio.swell(); }
    if (!ev.end && t >= T_END) { ev.end = true; music.stop(); audio.end(); }

    // the black bars slide in during the first two seconds
    const bar = (10 * smooth(t / 2)).toFixed(2) + '%';
    barTop.style.height = bar;
    barBot.style.height = bar;

        // the words: "DON’T LOOK BACK!" twice, the second time faster
    words1.forEach((s, i) => { s.style.opacity = t >= T_TEXT1 + i * WORD_GAP1 && t<13.4 ? '1' : '0'; });
    words2.forEach((s, i) => { s.style.opacity = t >= T_TEXT2 + i * WORD_GAP2 && t<17.3 ? '1' : '0'; });

    // for now: fade to black when the walk ends, then the end card
    fadeEl.style.opacity = smooth((t - (T_WALK - 1)) / 3).toFixed(3);   // a slow white-out, from 23 to 26 seconds
    if (t >= T_END) cardEl.style.display = 'flex';
  }

  return {
    get active() { return active; },
    start,
    update,
  };
}