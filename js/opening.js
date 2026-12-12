// ============================================================================
//  opening.js : the opening cinematic (cinematic version)
//  station corner shot -> POV clock -> boarding -> OUTSIDE shot, lights die
//  car by car (engine,1,2,3,4,ours) -> text.
// ============================================================================
import * as THREE from 'three';

// ---------- things you can change ----------
const CLOCK_TIME = '12:19';
const CLOCK_AMPM = 'AM';
const CAPTION = 'You have entered the darkness environment';
const SUBTITLE = 'Last train to the next station';
const ANNOUNCE_TEXT = 'Last train. To the next station.'; // what the station voice says
const ANNOUNCE_RATE = 0.82;   // lower = slower and calmer
const ANNOUNCE_PITCH = 0.9;   // lower = deeper voice
const OUT_START = 1.2;
const OUT_STEP = 0.5;
        // seconds between one car going dark and the next (6 cars = ~3 s)
const RED_LOCK_LIGHT = true;
const SKIP_BUTTON = true;


const TRAIN_LIFT = 0.7;      // train floor lines up with the platform
const DRONE_TIME = 5.0;      // seconds the drone takes to fly engine -> our compartment (3.0 = fast, 7.0 = slow)
const DRONE_LEAD = 4;        // metres: a compartment goes dark when the drone is this far before its middle
const DRONE_Z0 = -16;        // drone start (just in front of the engine)
const DRONE_Z1 = 118;        // drone end (beside our compartment)

const POINTS_TIME = 7.0;      // seconds of the railway-points shot
const POINTS_MOVE_AT = 3.4;   // when the blades start to slide
const POINTS_MOVE_TIME = 1.7; // how long the slide takes
const DARK_TIME = 2.6;        // seconds of the Darkness close-up shot

// ---------- colour grade: a subway station at 12 AM ----------
// cold green-teal fluorescent light, tired colours, blue-black shadows (nothing is pure black)
const GRADE_MUL = new THREE.Color(0.80, 0.62, 0.46);     // warm sodium-lamp tint
const GRADE_DESAT = 0.5;
const GRADE_LIFT = new THREE.Color(0.003, 0.002, 0.002); // shadows stay almost black
const GRADE_CONTRAST = 1.3;
const GRADE_STRENGTH = 1;
let GRADE_ON = true;

// which ceiling lamps work, left to right: 'on', 'dim', 'off' (dead) or 'flick'
const LAMP_PATTERN = ['off','off','dim','off','on','dim','flick','on','off','dim','off','on','off'];
const LAMP_DIM = 0.3; // how bright a 'dim' lamp is

// ---------- sizes (same as the train file) ----------
const CAR_L = 25;
const CAR_W = 4;
const CAR_H = 2.6;
const TRAIN_SPEED = 15;
const WINDOW_Z = [-10, -8.5, -7, -5.5, -3.5, 3.5, 5.5, 7, 8.5, 10];
const POLES = [-10, -5, 0, 5, 10];
const SEAT_Z = [-10, -8.5, -7, -5.5, 5.5, 7, 8.5, 10];

const WIN_X = [2.5, 4, 5.5, 7, 9, 11, 16, 18, 19.5, 21, 22.5];
const WIN_HALF = 0.5, WIN_B = 1.5, WIN_T = 2.3;

// ---------- station layout ----------
const X0 = -110;                // the platform is now long enough for the whole train
const X1 = 160;
const PLAYER_X = 8;
const CLOCK_X = 0;

// the arriving train = the game's train: back engine + 8 compartments + front engine
const TRAIN_CARS = 8;
const ENGINE_LEN = 5;           // driver cab (the game: CAB_LEN = 5)
const CAR_BODY = 25;            // one compartment (the game: COMP_LENGTH = 25)
const CAR_PITCH = 25.4;         // compartment + a small gap
const DOOR_LOCAL = [14];        // ONE side door, like in the game
const CAR0 = ENGINE_LEN;        // where the last compartment starts (counted from the back engine)
const TRAIN_FRONT = ENGINE_LEN + (TRAIN_CARS - 1) * CAR_PITCH + CAR_BODY + 0.4 + ENGINE_LEN; // front end of the front engine
const YOUR_CAR = 4;             // you board compartment 5 (counted from the front engine)
const YOUR_START = CAR0 + (TRAIN_CARS - 1 - YOUR_CAR) * CAR_PITCH;
const OFF_STOP = PLAYER_X - (YOUR_START + DOOR_LOCAL[0]);   // a door of compartment 5 stops where you stand
const OFF_START = -75 - (TRAIN_FRONT + 1.5);                // the nose starts just behind the left camera
const T_MOVE = 11.5;            // the train brakes slowly
const ARRIVE_V = 3 * (OFF_STOP - OFF_START) / T_MOVE;       // speed when it rushes in (m/s)
const PLAT_Z0 = -6;

const TRACK_UP = 0.6;                 // raise the track by this much (0 = old look)
const WHEEL_Y = -1.09 + TRACK_UP;     // wheels follow the rails


const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const div = (css) => { const d = document.createElement('div'); d.style.cssText = css; return d; };

// station announcement: the browser's own voice, calm and slow
function announce(text) {
  try {
    const ss = window.speechSynthesis;
    if (!ss) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = ANNOUNCE_RATE;
    u.pitch = ANNOUNCE_PITCH;
    u.volume = 1;
    const voices = ss.getVoices();
    const v = voices.find((x) => /^en/i.test(x.lang) && /female|samantha|zira|aria|jenny|google uk english female/i.test(x.name))
      || voices.find((x) => /^en/i.test(x.lang));
    if (v) u.voice = v;
    ss.cancel();
    ss.speak(u);
  } catch (e) { /* no speech on this device: the chime still plays */ }
}

const LAMP_STATION = new THREE.Color(0xffa23c);
const LAMP_CAR = new THREE.Color(0xffe9c8);
const PANEL_BASE = new THREE.Color(0x3a4048);

// ---------- small building helpers ----------
function tint(geo, color) {
    if (!GRADE_ON) return tintRaw(geo, color);
  const c = new THREE.Color(color);
  const l = (c.r + c.g + c.b) / 3;
  c.r += (l - c.r) * GRADE_DESAT;
  c.g += (l - c.g) * GRADE_DESAT;
  c.b += (l - c.b) * GRADE_DESAT;
  c.multiply(GRADE_MUL);
  // contrast around a dark mid point, then lift the blacks toward blue
  const k = 0.06;
  c.r = Math.max(0, (c.r - k) * GRADE_CONTRAST + k) + GRADE_LIFT.r;
  c.g = Math.max(0, (c.g - k) * GRADE_CONTRAST + k) + GRADE_LIFT.g;
  c.b = Math.max(0, (c.b - k) * GRADE_CONTRAST + k) + GRADE_LIFT.b;
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// same as tint, but without the dark grade (for lit windows, signs, lights)
function tintRaw(geo, color) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function box(list, w, h, d, color, x, y, z) {
  list.push(tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color));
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

function beamTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  const h = g.createLinearGradient(0, 0, 256, 0);
  h.addColorStop(0, 'rgba(255,255,255,0.85)');
  h.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = h;
  g.fillRect(0, 0, 256, 64);
  g.globalCompositeOperation = 'destination-in';
  const v = g.createLinearGradient(0, 0, 0, 64);
  v.addColorStop(0, 'rgba(255,255,255,0)');
  v.addColorStop(0.5, 'rgba(255,255,255,1)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 256, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeClock() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  let last = null;
  const [hh, mm] = CLOCK_TIME.split(':');
    function draw(colon) {
    if (colon === last) return;
    last = colon;
    g.fillStyle = '#050505';
    g.fillRect(0, 0, 512, 192);
    g.shadowColor = '#ff2a10';
    g.shadowBlur = 18;
    g.fillStyle = '#ff4a2a';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = 'bold 120px "Courier New", monospace';
    const cw = g.measureText('0').width; // width of one character
    const x0 = 28;
    g.fillText(hh, x0, 96);
    if (colon) g.fillText(':', x0 + cw * 2, 92);
    g.fillText(mm, x0 + cw * 3, 96);
    g.font = 'bold 54px "Courier New", monospace';
    g.fillText(CLOCK_AMPM, x0 + cw * 5 + 14, 120);
    tex.needsUpdate = true;
  }
  draw(true);
  return { tex, draw };
}

function makeExitSign() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = '#06301a';
  g.fillRect(0, 0, 256, 80);
  g.strokeStyle = '#3dff7a';
  g.lineWidth = 4;
  g.strokeRect(4, 4, 248, 72);
  g.fillStyle = '#7dffa8';
  g.font = 'bold 44px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('EXIT', 128, 42);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// what you see through an open train door: a lit vestibule with seats, a pole and the saloon behind
function makeDoorTexture() {
  const W = 512, H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#fff6dc');
  bg.addColorStop(0.6, '#e8d6a8');
  bg.addColorStop(1, '#a8966c');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffffff';                 // ceiling light strip
  g.fillRect(70, 20, W - 140, 22);
  g.fillStyle = '#2a2e35';                 // doorway into the saloon behind
  g.fillRect(140, 140, 232, 650);
  g.fillStyle = '#ffeec2';
  g.fillRect(152, 152, 208, 626);
  g.fillStyle = '#3d5584';                 // seats left and right
  g.fillRect(0, 560, 125, 230);
  g.fillRect(W - 125, 560, 125, 230);
  g.fillStyle = '#2a3a5c';
  g.fillRect(0, 560, 125, 22);
  g.fillRect(W - 125, 560, 125, 22);
  g.fillStyle = '#4b4e53';                 // floor and yellow edge line
  g.fillRect(0, 880, W, 144);
  g.fillStyle = '#d9b52e';
  g.fillRect(0, 868, W, 12);
  g.fillStyle = '#d3dae0';                 // hand pole
  g.fillRect(W / 2 - 10, 0, 20, H);
  g.fillStyle = '#8b949c';
  g.fillRect(W / 2 + 4, 0, 6, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function makeTileTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const v = 190 + Math.random() * 30;
      g.fillStyle = `rgb(${v - 8},${v},${v - 4})`;
      g.fillRect(x * 32, y * 32, 32, 32);
    }
  }
  g.strokeStyle = '#59635f';
  g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, 128); g.stroke();
    g.beginPath(); g.moveTo(0, i * 32); g.lineTo(128, i * 32); g.stroke();
  }
  g.globalAlpha = 0.18;
  for (let i = 0; i < 160; i++) {
    g.fillStyle = Math.random() < 0.5 ? '#000' : '#fff';
    g.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  return t;
}

function makeConeTexture() {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 8, 128);
  return new THREE.CanvasTexture(c);
}

// colour grade layer: light teal tint + soft vignette (no grain, it made the image look soft)
// colour grade layers over the picture: blue-black shadows, cold teal light (warmer at the bottom), heavy vignette
function makeGrade() {
  const layer = (css) => {
    const d = div('position:fixed;inset:0;pointer-events:none;' + css);
    document.body.appendChild(d);
    return d;
  };
  const s = GRADE_STRENGTH;
  const els = [
    layer(`z-index:997;mix-blend-mode:multiply;background:linear-gradient(180deg,rgb(150,120,95) 0%,rgb(205,170,135) 55%,rgb(255,215,170) 100%);opacity:${0.85 * s}`),
    layer('z-index:999;background:radial-gradient(ellipse at 50% 55%,rgba(0,0,0,0) 30%,rgba(0,0,0,.82) 100%)'),
  ];
  return {
    tick() {},
    fadeOut() { els.forEach((e) => { e.style.transition = 'opacity 1.3s ease'; e.style.opacity = '0'; }); },
    remove() { els.forEach((e) => e.remove()); },
  };
}

// ============================================================================
//  The station (shots 1 and 2)
// ============================================================================
function buildStation(mergeGeometries) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020101);
  const cam = new THREE.PerspectiveCamera(55, 1, 0.2, 320);
  cam.rotation.order = 'YXZ';
  cam.userData.baseFov = 55;

  const LEN = X1 - X0;
  const XC = (X0 + X1) / 2;
  const solid = [];

  box(solid, LEN, 1, 7.6, 0x646a72, XC, 0.5, 5.5);
  box(solid, LEN, 0.02, 0.2, 0xd9b52e, XC, 1.01, 1.9);
  box(solid, LEN, 0.02, 0.6, 0x8a9096, XC, 1.01, 2.45);
  box(solid, LEN, 0.2, 5.1, 0x1c1f23, XC, -1.1 +TRACK_UP ,-0.85);
  box(solid, LEN, 2.2, 0.2, 0x1c2220, XC, 2.1, 9.5);      // wall behind the tiles
  box(solid, LEN, 2.3, 0.2, 0x55606a, XC, 4.35, 9.5);
  box(solid, LEN, 0.3, 13.1, 0x3a4047, XC, 5.65, 3.05);
  box(solid, 0.2, 6.6, 13.1, 0x44505a, X1 + 0.1, 2.3, 3.05);

  // real tiled wall
  const tileTex = makeTileTexture();
  tileTex.repeat.set(LEN / 1.2, 2.2 / 1.2);
  scene.add(new THREE.Mesh(
    new THREE.PlaneGeometry(LEN, 2.2).rotateY(Math.PI).translate(XC, 2.1, 9.395),
    new THREE.MeshBasicMaterial({ map: tileTex, color: 0x56402c })
  ));

  box(solid, LEN, 0.16, 0.1, 0x9aa0a6, XC, -0.92 +TRACK_UP ,-0.72);
  box(solid, LEN, 0.16, 0.1, 0x9aa0a6, XC, -0.92 +TRACK_UP ,0.72);
  for (let x = X0; x < X1; x += 0.9) box(solid, 0.25, 0.08, 2.2, 0x3b3a38, x, -0.96 + TRACK_UP, 0); // sleepers

    // ---- the FAR PLATFORM across the tracks (same height as ours) ----
  box(solid, LEN, 1, 7.6, 0x646a72, XC, 0.5, -7.2);          // platform (z -11 to -3.4)
  box(solid, LEN, 0.02, 0.2, 0xd9b52e, XC, 1.01, -3.6);      // yellow safety line
  box(solid, LEN, 0.02, 0.6, 0x8a9096, XC, 1.01, -4.15);     // tactile strip
  box(solid, LEN, 6.6, 0.2, 0x46505a, XC, 2.3, -11);         // back wall
  box(solid, LEN, 2.3, 0.1, 0x55606a, XC, 4.35, -10.85);     // lighter upper band
  box(solid, LEN, 0.3, 7.7, 0x3a4047, XC, 5.65, -7.25);      // ceiling over the far platform
  box(solid, 0.2, 6.6, 7.7, 0x44505a, X1 + 0.1, 2.3, -7.25); // end wall

  // the wall of the track pit, and the tiles on the back wall
  const pitTex = makeTileTexture();
  pitTex.repeat.set(LEN / 1.2, 2.0 / 1.2);
  scene.add(new THREE.Mesh(
    new THREE.PlaneGeometry(LEN, 2.0 - TRACK_UP).translate(XC, (-1 + TRACK_UP + 1) / 2, -3.39),
    new THREE.MeshBasicMaterial({ map: pitTex, color: 0x3a2c20 })
  ));
  const farTex = makeTileTexture();
  farTex.repeat.set(LEN / 1.2, 2.2 / 1.2);
  scene.add(new THREE.Mesh(
    new THREE.PlaneGeometry(LEN, 2.2).translate(XC, 2.1, -10.895),
    new THREE.MeshBasicMaterial({ map: farTex, color: 0x3a2c20 })
  ));

  // ribs, cable trays and posters on the back wall
  for (let x = X0 + 3; x <= X1; x += 7) box(solid, 0.6, 6.4, 0.5, 0x3d464e, x, 2.2, -10.65);
  box(solid, LEN, 0.14, 0.34, 0x343b41, XC, 4.5, -10.73);
  box(solid, LEN, 0.1, 0.22, 0x4a3a30, XC, 4.15, -10.78);
  box(solid, LEN, 0.12, 0.12, 0x34485a, XC, 3.85, -10.82);
  [[-32.5, 0x2e5f8a], [-18.5, 0x8a7a2e], [16.5, 0x3b6a3a], [30.5, 0x8a3b2e]].forEach(([x, col]) => {
    solid.push(tint(new THREE.PlaneGeometry(1.4, 2).translate(x, 3.0, -10.88), col));
  });

  // columns and a bench on the far platform
    for (let x = -96; x <= 144; x += 16) box(solid, 0.55, 4.5, 0.55, 0x7a838c, x, 3.25, -6.4);
  box(solid, 2.2, 0.08, 0.45, 0x5a4a38, -12, 1.5, -10.1);
  [-0.9, 0.9].forEach((o) => box(solid, 0.08, 0.5, 0.4, 0x2a2c30, -12 + o, 1.25, -10.1));

  // lamps on the back wall: cold, one warm amber, one dim, some dead
  const farFix = [];
  const farGlow = [];
    [[-93, 'cold'], [-79, 'off'], [-65, 'dim'], [-45, 'off'], [-31, 'cold'], [-17, 'off'], [-3, 'amber'], [11, 'cold'], [25, 'off'], [39, 'dim'],
   [53, 'cold'], [67, 'off'], [81, 'cold'], [95, 'amber'], [109, 'off'], [123, 'cold'], [137, 'dim'], [151, 'off']].forEach(([x, s]) => {
    const col = s === 'cold' ? 0xffd9a0 : s === 'amber' ? 0xffc27a : s === 'dim' ? 0x55736b : 0x0e1214;
    farFix.push(tintRaw(new THREE.BoxGeometry(0.7, 0.22, 0.2).translate(x, 3.6, -10.78), col));
    if (s !== 'off') {
      const gl = s === 'cold' ? 0x8a5220 : s === 'amber' ? 0x7a4a1c : 0x1a3a32;
      farGlow.push(tintRaw(new THREE.PlaneGeometry(6, 4.2).translate(x, 2.6, -10.86), gl));
    }
  });
  scene.add(new THREE.Mesh(mergeGeometries(farFix), new THREE.MeshBasicMaterial({ vertexColors: true })));
  scene.add(new THREE.Mesh(mergeGeometries(farGlow), new THREE.MeshBasicMaterial({
    map: glowTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  })));

  for (let x = X0; x < X1; x += 0.9) box(solid, 0.25, 0.08, 2.2, 0x3b3a38, x, -0.96, 0);

    for (let x = -104; x <= 152; x += 16) box(solid, 0.55, 4.5, 0.55, 0x7a838c, x, 3.25, 6.4);
  box(solid, 2.2, 0.08, 0.45, 0x5a4a38, 20, 1.5, 8.6);
  [-0.9, 0.9].forEach((o) => box(solid, 0.08, 0.5, 0.4, 0x2a2c30, 20 + o, 1.25, 8.6));
  [[14, 0x8a3b2e], [24, 0x2e5f8a], [33, 0x8a7a2e], [-20, 0x3b6a3a], [-30, 0x6a3b6a]].forEach(([x, col]) => {
    solid.push(tint(new THREE.PlaneGeometry(1.4, 2).rotateY(Math.PI).translate(x, 3.0, 9.36), col));
  });

      // ---- the train: back engine + 8 compartments + front engine (same as the game) ----
  const trainG = new THREE.Group();
  const body = [];
  const lit = [];
  const inter = [];
  const leaves = [];
  const glowTex = glowTexture();
  const leafMat = new THREE.MeshBasicMaterial({ color: 0x3f6f93 });
    const leafFrameGeo = mergeGeometries([
    new THREE.BoxGeometry(0.65, 0.12, 0.06).translate(0, 1.09, 0),
    new THREE.BoxGeometry(0.65, 0.12, 0.06).translate(0, -1.09, 0),
    new THREE.BoxGeometry(0.07, 2.3, 0.06).translate(-0.29, 0, 0),
    new THREE.BoxGeometry(0.07, 2.3, 0.06).translate(0.29, 0, 0),
  ]);
  const leafGlassGeo = new THREE.PlaneGeometry(0.51, 2.06).translate(0, 0, 0.005);
  const glassDoorMat = new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
  const noseMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const windMat = new THREE.MeshBasicMaterial({ color: 0x1a2a3a, side: THREE.DoubleSide });

  // side view of the sloped nose
  const prof = new THREE.Shape();
  prof.moveTo(0, -1.75);
  prof.lineTo(1.5, -1.75);
  prof.lineTo(1.5, 0.2);
  prof.lineTo(0.4, 1.75);
  prof.lineTo(0, 1.75);
  prof.closePath();

  const SEGS = [[0, 13.35], [14.65, CAR_BODY]];   // wall pieces around the ONE door hole
  const HOLES = [[13.35, 14.65]]; 
  const MID = CAR_BODY / 2;
  const WIN_X = [2.5, 4, 5.5, 7, 9, 11, 16, 18, 19.5, 21, 22.5];   // windows: the game's WINDOW_Z + 12.5

    const runs = [];
  let sx0 = 0.1;
  WIN_X.forEach((wx) => { if (wx - WIN_HALF > sx0) runs.push([sx0, wx - WIN_HALF]); sx0 = wx + WIN_HALF; });
  runs.push([sx0, CAR_BODY - 0.1]);

  const SEAT_X = [2.5, 4, 5.5, 7, 18, 19.5, 21, 22.5];          // seats: the game's seat rows
  const POLE_X = [2.5, 7.5, 12.5, 17.5, 22.5];                   // poles: the game's POLES + 12.5
  const CEIL_X = [5, 10, 15, 20];                                // ceiling lamps

  // the 8 compartments
  for (let i = 0; i < TRAIN_CARS; i++) {
    const x0 = CAR0 + i * CAR_PITCH;
    const ib = (w, h, d, col, x, y, z) => inter.push(tintRaw(new THREE.BoxGeometry(w, h, d).translate(x0 + x, y, z), col));

    // hollow car with a real interior
    runs.forEach(([a, b]) => box(body, b - a, 3.5, 0.1, 0xaab3bb, x0 + (a + b) / 2, 2.05, -1.45));
WIN_X.forEach((wx) => {
  box(body, 1.0, WIN_B - 0.3, 0.1, 0xaab3bb, x0 + wx, (0.3 + WIN_B) / 2, -1.45);
  box(body, 1.0, 3.8 - WIN_T, 0.1, 0xaab3bb, x0 + wx, (WIN_T + 3.8) / 2, -1.45);
});

    box(body, CAR_BODY, 1.15, 2.5, 0xaab3bb, x0 + MID, 3.225, -0.25); // roof block
    box(body, CAR_BODY, 0.1, 2.5, 0x15171a, x0 + MID, 0.25, -0.25);   // floor slab
    [0.05, CAR_BODY - 0.05].forEach((ex) => box(body, 0.1, 3.5, 2.5, 0xaab3bb, x0 + ex, 2.05, -0.25));

        // interior in the game's dark colours (a little lifted, because the lamps are on)
    const INT_WALL = 0x3a424a;
    ib(CAR_BODY - 0.2, 0.02, 2.4, 0x2a2d32, MID, 0.31, -0.25);        // floor
    ib(CAR_BODY - 0.2, 0.02, 2.4, 0x3a3f46, MID, 2.63, -0.25);        // ceiling
    runs.forEach(([a, b]) => ib(b - a, 2.3, 0.02, INT_WALL, (a + b) / 2, 1.46, -1.38));
WIN_X.forEach((wx) => {
  ib(1.0, WIN_B - 0.31, 0.02, INT_WALL, wx, (0.31 + WIN_B) / 2, -1.38);
  ib(1.0, 2.61 - WIN_T, 0.02, INT_WALL, wx, (WIN_T + 2.61) / 2, -1.38);
});
     // far wall
    SEGS.forEach(([a, b]) => ib(b - a, 2.3, 0.02, INT_WALL, (a + b) / 2, 1.46, 0.99)); // door-side wall

        // door on the far wall too (like the game: one door per side), pale frame + dark glass
    DOOR_LOCAL.forEach((dl) => {
      [-0.33, 0.33].forEach((o) => ib(0.6, 2.0, 0.03, 0x0a0e12, dl + o, 1.4, -1.355)); // dark glass
      [-0.69, 0, 0.69].forEach((o) => ib(0.07, 2.1, 0.05, 0xaab3bb, dl + o, 1.4, -1.35)); // vertical bars
      ib(1.45, 0.08, 0.05, 0xaab3bb, dl, 2.46, -1.35);                                    // top bar
      ib(1.45, 0.06, 0.05, 0xaab3bb, dl, 0.36, -1.35);                                    // bottom bar
    });

    // dark window panes on the far wall, like the game's windows

    // end walls with the same sliding glass doors as the game (doorway 1.4 m wide, 2.1 m high)
    [0.13, CAR_BODY - 0.13].forEach((ex) => {
      const inward = ex < MID ? 0.03 : -0.03;
      ib(0.02, 2.3, 0.43, INT_WALL, ex, 1.46, -1.165);               // wall left of the door
      ib(0.02, 2.3, 0.54, INT_WALL, ex, 1.46, 0.72);                 // wall right of the door
      ib(0.02, 0.22, 1.4, INT_WALL, ex, 2.52, -0.25);                // wall above the door
      [-0.6, 0.1].forEach((dz) => {
        ib(0.04, 2.1, 0.7, 0x3a4048, ex + inward, 1.36, dz);         // door panel
        ib(0.045, 1.7, 0.5, 0x0a0e12, ex + inward * 1.2, 1.46, dz);  // dark glass in the panel
      });
    });
    DOOR_LOCAL.forEach((dl) => ib(1.3, 0.02, 0.08, 0xd9b52e, dl, 0.325, 0.95)); // yellow edge strip

    const seat = (sx, zc, wallZ) => {
      ib(1.2, 0.1, 0.6, 0x3d5584, sx, 0.75, zc);
      ib(1.2, 0.55, 0.1, 0x3d5584, sx, 1.1, wallZ);
      ib(1.1, 0.45, 0.5, 0x23262b, sx, 0.52, zc);
    };
    SEAT_X.forEach((sx) => { seat(sx, -1.1, -1.33); seat(sx, 0.7, 0.93); });

    POLE_X.forEach((px) => inter.push(tintRaw(new THREE.CylinderGeometry(0.03, 0.03, 2.35, 8).translate(x0 + px, 1.47, -0.2), 0xdde3e8)));
    [-0.55, 0.15].forEach((hz) => ib(CAR_BODY - 1, 0.04, 0.04, 0xdde3e8, MID, 2.5, hz)); // handrails
    for (let hx = 1.5; hx <= 23.5; hx += 1.5) {
      [-0.55, 0.15].forEach((hz) => {
        ib(0.02, 0.3, 0.02, 0x1d1f22, hx, 2.35, hz);
        inter.push(tintRaw(new THREE.TorusGeometry(0.07, 0.012, 6, 12).translate(x0 + hx, 2.15, hz), 0xdde3e8));
      });
    }
    CEIL_X.forEach((lx) => ib(1.4, 0.03, 0.3, 0xffffff, lx, 2.6, -0.2)); // ceiling lamps

    // outside wall with real door holes
    SEGS.forEach(([a, b]) => {
      box(body, b - a, 3.5, 0.5, 0xaab3bb, x0 + (a + b) / 2, 2.05, 1.25);
      box(body, b - a, 0.32, 0.54, 0x2f6fa8, x0 + (a + b) / 2, 1.1, 1.25);   // blue stripe
    });
    HOLES.forEach(([a, b]) => {
      const xc = x0 + (a + b) / 2;
      box(body, b - a, 1.2, 0.5, 0xaab3bb, xc, 3.2, 1.25);                    // above the door
      box(body, 0.05, 2.3, 0.5, 0x23272c, x0 + a + 0.025, 1.45, 1.25);        // dark inner sides
      box(body, 0.05, 2.3, 0.5, 0x23272c, x0 + b - 0.025, 1.45, 1.25);
      box(body, b - a, 0.05, 0.5, 0x23272c, xc, 2.575, 1.25);                 // dark ceiling of the hole
      box(body, b - a, 0.04, 0.5, 0x6b7077, xc, 0.32, 1.25);                  // door sill
      box(body, b - a, 0.04, 0.3, 0x6b7077, xc, 0.32, 1.62);                  // little bridge to the platform
    });

    box(body, CAR_BODY - 0.6, 0.3, 2.2, 0x3a3f45, x0 + MID, 3.95, 0);         // roof
    [5, 12.5, 20].forEach((rx) => box(body, 2.6, 0.3, 1.5, 0x59616a, x0 + rx, 4.2, 0)); // roof units
    box(body, CAR_BODY - 2, 0.45, 2.4, 0x15171a, x0 + MID, 0.1, 0);           // underframe

    // bogies and wheels, down to the rails
    [4, 21].forEach((bx) => {
      box(body, 2.8, 0.3, 1.9, 0x1b1d20, x0 + bx, -0.15, 0);
      box(body, 1.9, 0.5, 1.5, 0x1b1d20, x0 + bx, -0.35, 0);
      [-0.9, 0.9].forEach((ax) => {
        [-0.72, 0.72].forEach((wz) => {
          body.push(tint(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 12).rotateX(Math.PI / 2).translate(x0 + bx + ax, WHEEL_Y, wz), 0x2a2d31));
        });
        box(body, 0.08, 0.08, 1.5, 0x2a2d31, x0 + bx + ax, WHEEL_Y, 0);
      });
    });

    // rubber gangway between compartments
    if (i < TRAIN_CARS - 1) box(body, 0.6, 3.0, 2.4, 0x101214, x0 + CAR_BODY + 0.2, 2.05, 0);

    // windows: dark frame + bright glass
    WIN_X.forEach((wx) => {
      box(body, 1.34, 1.24, 0.03, 0x15181b, x0 + wx, 2.5, 1.515);
      lit.push(tintRaw(new THREE.PlaneGeometry(1.2, 1.1).translate(x0 + wx, 2.5, 1.535), 0xfff0cc));
    });

    // glass doors: yellow frame + two leaves that slide into the wall
    DOOR_LOCAL.forEach((dl) => {
      const xc = x0 + dl;
      [-1, 1].forEach((s) => box(body, 0.08, 2.4, 0.04, 0xe0b030, xc + s * 0.69, 1.5, 1.52));
      box(body, 1.46, 0.08, 0.04, 0xe0b030, xc, 2.64, 1.52);
      [-1, 1].forEach((dir) => {
        const leaf = new THREE.Group();
        leaf.position.set(xc + dir * 0.325, 1.45, 1.46);
        leaf.add(new THREE.Mesh(leafFrameGeo, leafMat), new THREE.Mesh(leafGlassGeo, glassDoorMat));
        trainG.add(leaf);
        leaves.push({ mesh: leaf, x: xc + dir * 0.325, dir });
      });
    });
  }

  // a driver cab (engine): dir = 1 is the front (white headlights), dir = -1 is the back (red lights)
  const cab = (xs, dir) => {
    const mid = xs + ENGINE_LEN / 2;
    const xe = xs + (dir > 0 ? ENGINE_LEN : 0);   // the outer end of the body
    const n = xe + dir * 1.5;                      // the tip of the nose
    box(body, ENGINE_LEN, 3.5, 3.0, 0xaab3bb, mid, 2.05, 0);
    box(body, ENGINE_LEN + 0.02, 0.32, 3.02, 0x2f6fa8, mid, 1.1, 0);     // blue stripe
    box(body, ENGINE_LEN - 0.4, 0.3, 2.2, 0x3a3f45, mid, 3.95, 0);       // roof
    box(body, 1.6, 0.3, 1.5, 0x59616a, mid, 4.2, 0);                     // roof unit
    box(body, ENGINE_LEN - 1, 0.45, 2.4, 0x15171a, mid, 0.1, 0);         // underframe
    box(body, 2.8, 0.3, 1.9, 0x1b1d20, mid, -0.15, 0);                   // bogie
    box(body, 1.9, 0.5, 1.5, 0x1b1d20, mid, -0.35, 0);
    [-0.9, 0.9].forEach((ax) => {
      [-0.72, 0.72].forEach((wz) => {
        body.push(tint(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 12).rotateX(Math.PI / 2).translate(mid + ax, WHEEL_Y, wz), 0x2a2d31));
      });
      box(body, 0.08, 0.08, 1.5, 0x2a2d31, mid + ax, WHEEL_Y, 0);
    });
    box(body, 1.64, 1.24, 0.03, 0x15181b, mid, 2.5, 1.515);              // side window
    lit.push(tintRaw(new THREE.PlaneGeometry(1.5, 1.1).translate(mid, 2.5, 1.535), 0xfff0cc));

    // the sloped nose
    const noseGeo = new THREE.ExtrudeGeometry(prof, { depth: 3.0, bevelEnabled: false }).translate(0, 2.05, -1.5);
    if (dir < 0) noseGeo.rotateY(Math.PI);
    trainG.add(new THREE.Mesh(tint(noseGeo.translate(xe, 0, 0), 0xaab3bb), noseMat));
    trainG.add(new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 1.9).rotateY(dir * Math.PI / 2).rotateZ(dir * 0.617).translate(xe + dir * 0.966, 2.05 + 0.987, 0),
      windMat
    ));
    box(body, 0.25, 0.5, 2.9, 0x1b1d20, xe + dir * 1.45, 0.45, 0);        // bumper
    lit.push(tintRaw(new THREE.PlaneGeometry(1.6, 0.3).rotateY(dir * Math.PI / 2).translate(n + dir * 0.012, 1.95, 0), 0xff9a2e)); // destination sign
    lit.push(tintRaw(new THREE.PlaneGeometry(2.9, 0.4).rotateY(dir * Math.PI / 2).translate(n + dir * 0.01, 0.75, 0), 0xd9b52e));   // yellow band

    // lights
    const headGeo = mergeGeometries([-1, 1].map((s) => new THREE.CircleGeometry(0.16, 16).rotateY(dir * Math.PI / 2).translate(n + dir * 0.015, 1.1, s)));
    trainG.add(new THREE.Mesh(headGeo, new THREE.MeshBasicMaterial({ color: dir > 0 ? 0xfffbe8 : 0xff3322, fog: false })));
    [-1, 1].forEach((s) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: dir > 0 ? 0xfff1d0 : 0xff3a22, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false,
      }));
      sp.position.set(n + dir * 0.2, 1.1, s);
      sp.scale.set(dir > 0 ? 8 : 3, dir > 0 ? 8 : 3, 1);
      trainG.add(sp);
    });
    if (dir > 0) {
      trainG.add(new THREE.Mesh(
        new THREE.PlaneGeometry(40, 3.4).rotateX(-Math.PI / 2).translate(n + 20, -1.62, 0),
        new THREE.MeshBasicMaterial({ map: beamTexture(), color: 0xfff1d0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
      ));
    }
  };
  cab(0, -1);                         // back engine
  cab(TRAIN_FRONT - ENGINE_LEN, 1);   // front engine

  trainG.add(new THREE.Mesh(mergeGeometries(body), new THREE.MeshBasicMaterial({ vertexColors: true })));
  trainG.add(new THREE.Mesh(mergeGeometries(lit), new THREE.MeshBasicMaterial({ vertexColors: true })));
  trainG.add(new THREE.Mesh(mergeGeometries(inter), new THREE.MeshBasicMaterial({ vertexColors: true })));

  // light pouring out of the train onto the platform
  trainG.add(new THREE.Mesh(
    new THREE.PlaneGeometry(TRAIN_FRONT, 5).rotateX(-Math.PI / 2).translate(TRAIN_FRONT / 2, 0.33, 4.2),
    new THREE.MeshBasicMaterial({ map: glowTex, color: 0xfff0d0, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  ));
  trainG.position.set(OFF_START, TRAIN_LIFT, 0);
  scene.add(trainG);

  scene.add(new THREE.Mesh(mergeGeometries(solid), new THREE.MeshBasicMaterial({ vertexColors: true })));

    // ceiling lamps: some on, some dim, some dead, two flicker (see LAMP_PATTERN)
  const lampG = { on: [], dim: [], off: [], A: [], B: [] };
  const poolG = { on: [], dim: [], A: [], B: [] };
  const coneG = { on: [], dim: [], A: [], B: [] };
  let li = 0;
  let flickN = 0;
    for (let x = -108; x <= 152; x += 8) {
    let s = LAMP_PATTERN[li++ % LAMP_PATTERN.length];
    if (s === 'flick') s = flickN++ % 2 === 0 ? 'A' : 'B';
    [5.5, 0].forEach((z) => lampG[s].push(new THREE.BoxGeometry(3, 0.06, 0.5).translate(x, 5.35, z)));
    if (s !== 'off') {
      poolG[s].push(new THREE.PlaneGeometry(7, 5).rotateX(-Math.PI / 2).translate(x, 1.04, 5.5));
      coneG[s].push(new THREE.CylinderGeometry(0.5, 1.9, 4.6, 14, 1, true).translate(x, 3.05, 5.5));
    }
  }
  const coneTex = makeConeTexture();
  const lampMats = {
    on: new THREE.MeshBasicMaterial({ color: LAMP_STATION }),
    dim: new THREE.MeshBasicMaterial({ color: LAMP_STATION.clone().multiplyScalar(LAMP_DIM) }),
    off: new THREE.MeshBasicMaterial({ color: 0x0b0f10 }),
    A: new THREE.MeshBasicMaterial({ color: LAMP_STATION }),
    B: new THREE.MeshBasicMaterial({ color: LAMP_STATION }),
  };
  const poolBase = { on: 0.3, dim: 0.3 * LAMP_DIM, A: 0.3, B: 0.3 };
  const coneBase = { on: 0.12, dim: 0.12 * LAMP_DIM, A: 0.12, B: 0.12 };
  const poolMats = {};
  const coneMats = {};
  const addGroup = (list, mat) => { if (list.length) scene.add(new THREE.Mesh(mergeGeometries(list), mat)); };
  Object.keys(lampG).forEach((k) => addGroup(lampG[k], lampMats[k]));
  Object.keys(poolG).forEach((k) => {
    poolMats[k] = new THREE.MeshBasicMaterial({
      map: glowTex, color: 0xff9a3a, transparent: true, opacity: poolBase[k], blending: THREE.AdditiveBlending,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    addGroup(poolG[k], poolMats[k]);
  });
  Object.keys(coneG).forEach((k) => {
    coneMats[k] = new THREE.MeshBasicMaterial({
      map: coneTex, color: 0xffb060, transparent: true, opacity: coneBase[k],
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    addGroup(coneG[k], coneMats[k]);
  });
  // flicker: 1 = full, 0 = out
  const setFlick = (k, v) => {
    lampMats[k].color.copy(LAMP_STATION).multiplyScalar(v);
    poolMats[k].opacity = poolBase[k] * v;
    coneMats[k].opacity = coneBase[k] * v;
  };

  // dust floating in the light
  const DUST = 220;
  const dp = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) {
    dp[i * 3] = -14 + Math.random() * 64;
    dp[i * 3 + 1] = 1.2 + Math.random() * 4;
    dp[i * 3 + 2] = 1 + Math.random() * 8;
  }
  const dgeo = new THREE.BufferGeometry();
  dgeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({
    color: 0xffd2a0, size: 0.07, transparent: true, opacity: 0.45, depthWrite: false,
  }));
  dust.frustumCulled = false;
  scene.add(dust);
  const dustTick = (dt) => {
    const now = performance.now() * 0.0003;
    for (let i = 0; i < DUST; i++) {
      const k = i * 3;
      dp[k + 1] += dt * (0.03 + (i % 5) * 0.01);
      dp[k] += dt * 0.04 * Math.sin(i + now);
      if (dp[k + 1] > 5.2) dp[k + 1] = 1.2;
    }
    dgeo.attributes.position.needsUpdate = true;
  };

  // exit sign
  scene.add(new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 0.44).rotateY(Math.PI).translate(28, 4.6, 9.34),
    new THREE.MeshBasicMaterial({ map: makeExitSign() })
  ));

  // the hanging clock
  const clock = makeClock();
  const clockG = new THREE.Group();
  clockG.position.set(CLOCK_X, 4.45, 4.0);
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x0b0c0e });
  const cb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.65, 1.8), darkMat);
  const rodGeo = new THREE.BoxGeometry(0.03, 0.8, 0.03);
  const r1 = new THREE.Mesh(rodGeo, darkMat);
  r1.position.set(0, 0.725, 0.7);
  const r2 = new THREE.Mesh(rodGeo, darkMat);
  r2.position.set(0, 0.725, -0.7);
  const clockMat = new THREE.MeshBasicMaterial({ map: clock.tex });
  const faceA = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.55).rotateY(Math.PI / 2), clockMat);
  faceA.position.x = 0.101;
  const faceB = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.55).rotateY(-Math.PI / 2), clockMat);
  faceB.position.x = -0.101;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xff3a1a, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.35, depthWrite: false,
  }));
  glow.scale.set(3, 1.6, 1);
  glow.position.x = 0.4;
  clockG.add(cb, r1, r2, faceA, faceB, glow);
  scene.add(clockG);

  function setDoors(open) {
    for (const l of leaves) l.mesh.position.x = l.x + l.dir * 0.65 * open;
  }

    return { scene, cam, trainG, setDoors, clock, setFlick, dustTick };
}

// ============================================================================
//  The train interior (shot 3)
// ============================================================================
function buildTrainScene(mergeGeometries) {
  GRADE_ON = false;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.Fog(0x000000, 30, 170);
  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 230);
  cam.rotation.order = 'YXZ';
  cam.userData.baseFov = 60;


  const sh = [];
  const lamps = [];
  const pools = [];
    const wall = 0x2a2f35;

  box(sh, CAR_W, 0.1, CAR_L, 0x1b1d20, 0, -0.05, 0);
  box(sh, CAR_W, 0.1, CAR_L, 0x25282c, 0, CAR_H + 0.05, 0);

    [-1, 1].forEach((side) => {
    const x = side * (CAR_W / 2 + 0.05);
    // the right wall has a gap where the open door is (z 0.85 to 2.15)
    const segs = side === 1 ? [[-CAR_L / 2, 0.85], [2.15, CAR_L / 2]] : [[-CAR_L / 2, CAR_L / 2]];
    segs.forEach(([a0, b0]) => {
      const mid = (a0 + b0) / 2;
      box(sh, 0.1, 1.2, b0 - a0, wall, x, 0.6, mid);
      box(sh, 0.1, CAR_H - 2.0, b0 - a0, wall, x, (2.0 + CAR_H) / 2, mid);
      let start = a0;
      const pillar = (a, b) => { if (b - a > 0.001) box(sh, 0.1, 0.8, b - a, wall, x, 1.6, (a + b) / 2); };
      WINDOW_Z.forEach((z) => {
        if (z < a0 || z > b0) return;
        const a = z - 0.5;
        if (a > start) pillar(start, a);
        start = z + 0.5;
      });
      pillar(start, b0);
    });
    if (side === 1) box(sh, 0.1, CAR_H - 2.1, 1.3, wall, x, (2.1 + CAR_H) / 2, 1.5); // wall above the door
  });

  const zf = -CAR_L / 2 - 0.05;
  box(sh, CAR_W + 0.2, CAR_H - 2.1, 0.1, wall, 0, (2.1 + CAR_H) / 2, zf);
  [-1, 1].forEach((s) => {
    box(sh, 1.4, 0.9, 0.1, wall, s * 1.4, 0.45, zf);
    box(sh, 0.1, 1.2, 0.1, wall, s * 0.75, 1.5, zf);
    box(sh, 0.1, 1.2, 0.1, wall, s * 2.05, 1.5, zf);
  });

  [-1, 1].forEach((side) => [-1.5, 1.5].forEach((z) => {
    if (side === 1 && z === 1.5) return;
    box(sh, 0.05, 2.1, 1.3, 0x4a525c, side * (CAR_W / 2 - 0.03), 1.05, z);
  }));

  [-1, 1].forEach((side) => SEAT_Z.forEach((z) => {
    box(sh, 0.6, 0.1, 1.2, 0x2c3a52, side * 1.6, 0.45, z);
    box(sh, 0.1, 0.6, 1.2, 0x2c3a52, side * 1.88, 0.85, z);
    box(sh, 0.5, 0.45, 1.1, 0x15171a, side * 1.6, 0.22, z);
  }));

  POLES.forEach((z) => sh.push(tint(new THREE.CylinderGeometry(0.03, 0.03, CAR_H, 8).translate(0, CAR_H / 2, z), 0xaab3bb)));
  [-0.7, 0.7].forEach((x) => sh.push(tint(
    new THREE.CylinderGeometry(0.025, 0.025, CAR_L - 1, 6).rotateX(Math.PI / 2).translate(x, CAR_H - 0.15, 0), 0xaab3bb)));

  [-7.5, -2.5, 2.5, 7.5].forEach((z) => {
    lamps.push(new THREE.BoxGeometry(0.3, 0.03, 1.4).translate(0, CAR_H - 0.02, z));
    pools.push(new THREE.PlaneGeometry(3.2, 7).rotateX(-Math.PI / 2).translate(0, 0.03, z));
  });

  const shellGeo = mergeGeometries(sh);
  const lampGeo = mergeGeometries(lamps);
  const poolGeo = mergeGeometries(pools);
  const panelGeo = new THREE.BoxGeometry(0.7, 2.1, 0.06);
  const slabGeo = new THREE.BoxGeometry(0.05, 2.1, 1.3);
    // glass door leaf: thin frame + clear glass
  const leafFrameGeo = mergeGeometries([
    new THREE.BoxGeometry(0.05, 0.1, 0.65).translate(0, 1.0, 0),
    new THREE.BoxGeometry(0.05, 0.3, 0.65).translate(0, -0.9, 0),
    new THREE.BoxGeometry(0.05, 2.1, 0.07).translate(0, 0, -0.29),
    new THREE.BoxGeometry(0.05, 2.1, 0.07).translate(0, 0, 0.29),
  ]);
  const leafGlassGeo = new THREE.PlaneGeometry(0.51, 1.7).rotateY(Math.PI / 2).translate(0, 0.1, 0);
      const doorGlassMat = new THREE.MeshBasicMaterial({
    color: 0x05080c, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide,
  });
  const doorFrameMat = new THREE.MeshBasicMaterial({ color: 0x8a96a3 });
  const poolTex = glowTexture();
  const glowTex = glowTexture();

  const cars = [];
  for (let k = 1; k <= 5; k++) {
    const g = new THREE.Group();
    g.position.z = (k - 5) * CAR_L;
    scene.add(g);
    const shellMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const panelMat = new THREE.MeshBasicMaterial({ color: PANEL_BASE });
    const lampMat = new THREE.MeshBasicMaterial({ color: LAMP_CAR, fog: false });
    const poolMat = new THREE.MeshBasicMaterial({
      map: poolTex, color: 0x8fa4c4, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    g.add(new THREE.Mesh(shellGeo, shellMat), new THREE.Mesh(lampGeo, lampMat), new THREE.Mesh(poolGeo, poolMat));

    const pl = new THREE.Mesh(panelGeo, panelMat);
    const pr = new THREE.Mesh(panelGeo, panelMat);
    pl.position.set(-1.05, 1.05, -CAR_L / 2 + 0.04);
    pr.position.set(1.05, 1.05, -CAR_L / 2 + 0.04);
    g.add(pl, pr);

    const car = { g, shellMat, panelMat, lampMat, poolMat, pl, pr, leafA: null, leafB: null };
        if (k === 5) {
      const makeLeaf = () => {
        const lg = new THREE.Group();
          lg.add(new THREE.Mesh(leafFrameGeo, doorFrameMat), new THREE.Mesh(leafGlassGeo, doorGlassMat));
        return lg;
      };
      car.leafA = makeLeaf();
      car.leafB = makeLeaf();
      car.leafA.position.set(CAR_W / 2 - 0.03, 1.05, 1.5);
      car.leafB.position.set(CAR_W / 2 - 0.03, 1.05, 1.5);
      g.add(car.leafA, car.leafB);
    } else {
      const slab = new THREE.Mesh(slabGeo, panelMat);
      slab.position.set(CAR_W / 2 - 0.03, 1.05, 1.5);
      g.add(slab);
    }
    cars.push(car);
  }

  const lockDot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2a1a, fog: false }));
  lockDot.position.set(0, 1.75, -100 - CAR_L / 2 + 0.1);
  const lockGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0xff2a1a, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.8, depthWrite: false, fog: false,
  }));
  lockGlow.scale.set(0.8, 0.8, 1);
  lockGlow.position.copy(lockDot.position);
  lockDot.visible = false;
  lockGlow.visible = false;
  scene.add(lockDot, lockGlow);

  const platG = new THREE.Group();
  platG.position.set(3.4, 0, PLAT_Z0);
  const platMat = new THREE.MeshBasicMaterial({ color: 0xa9bdb6, fog: false });
  const pillarMat = new THREE.MeshBasicMaterial({ color: 0x39424a, fog: false });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xd9b52e, fog: false });
  platG.add(new THREE.Mesh(new THREE.PlaneGeometry(40, 3.2).rotateY(-Math.PI / 2).translate(0, 1.6, 0), platMat));
  platG.add(new THREE.Mesh(new THREE.PlaneGeometry(40, 0.12).rotateY(-Math.PI / 2).translate(-0.01, 0.12, 0), lineMat));
  [-14, 9].forEach((z) => platG.add(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 3.2).rotateY(-Math.PI / 2).translate(-0.01, 1.6, z), pillarMat)));
  scene.add(platG);

  const outGeo = new THREE.BoxGeometry(0.25, 0.25, 2.5);
  const outMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: false });
  const outLamps = [];
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(outGeo, outMat);
      m.position.set(side * 3.2, 1.6, 0);
      m.visible = false;
      scene.add(m);
      outLamps.push({ m, base: i * 30 + (side > 0 ? 15 : 0) });
    }
  });
  let outOff = 0;
  GRADE_ON = true;

  return {
            scene, cam, platG,
    setCar(k, lamp, shell) {
      const c = cars[k - 1];
      c.lampMat.color.copy(LAMP_CAR).multiplyScalar(lamp);
      c.poolMat.opacity = 0.1 * lamp;
      c.shellMat.color.setScalar(shell);
      c.panelMat.color.copy(PANEL_BASE).multiplyScalar(shell);
    },
    setDoor(k, open) {
      const c = cars[k - 1];
      c.pl.position.x = -(0.35 + 0.7 * open);
      c.pr.position.x = 0.35 + 0.7 * open;
    },
    setSideDoor(open) {
      const c = cars[4];
      c.leafA.position.z = 1.5 - (0.325 + 0.65 * open);
      c.leafB.position.z = 1.5 + (0.325 + 0.65 * open);
    },
    showLock(on) { lockDot.visible = on && RED_LOCK_LIGHT; lockGlow.visible = on && RED_LOCK_LIGHT; },
    updateOut(dt, speed, show) {
      outOff += speed * dt;
      for (const o of outLamps) {
        o.m.visible = show;
        o.m.position.z = ((o.base + outOff) % 90) - 45;
      }
    },
  };
}

// ============================================================================
//  Outside shot: lights die car by car
//  index 0 = engine, 1..4 = compartments, 5 = yours (nearest to the camera)
// ============================================================================
function buildOutsideScene(mergeGeometries) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x010204);
  scene.fog = new THREE.Fog(0x010204, 40, 240);
  const cam = new THREE.PerspectiveCamera(46, 1, 0.2, 400);
  cam.rotation.order = 'YXZ';
  cam.userData.baseFov = 46;

  const CAB_LEN = 5;
  const GAP = 0.5;
  const carZ = [0];
  for (let i = 1; i <= 5; i++) carZ.push(CAB_LEN / 2 + GAP + CAR_L / 2 + (i - 1) * (CAR_L + GAP));

  carZ.push(carZ[5] + CAR_L / 2 + GAP + CAB_LEN / 2); // index 6 = rear engine
  const glowTex = glowTexture();
  const bodyCol = 0x2b323a;

    function makeBody(len, winZ, winW, doorZ, big) {
    const sh = [];   // outside shell
    const inn = [];  // inside of the car (lit, dims when the lamps die)
    const gl = [];   // glass of windows and doors
    const y0 = 0.4, y1 = 3.3, w0 = 1.4, w1 = 2.3, d0 = 0.5, d1 = 2.6;
    const ib = (w, h, d, col, x, y, z) => inn.push(tintRaw(new THREE.BoxGeometry(w, h, d).translate(x, y, z), col));

    const WIN_HALF = 0.5, WIN_B = 1.5, WIN_T = 2.3;
    const runs = [];
    let sx0 = 0.1;
  WIN_X.forEach((wx) => { if (wx - WIN_HALF > sx0) runs.push([sx0, wx - WIN_HALF]); sx0 = wx + WIN_HALF; });   
  runs.push([sx0, CAR_BODY - 0.1]);

    // outer wall with real holes for the windows and the glass doors
    const ops = [
      ...winZ.map((z) => ({ z, w: winW, b: w0, t: w1 })),
      ...doorZ.map((z) => ({ z, w: 1.3, b: d0, t: d1 })),
    ].sort((p, q) => p.z - q.z);
    const wall = (a, b, ya, yb) => {
      if (b - a > 0.001 && yb - ya > 0.001) box(sh, 0.4, yb - ya, b - a, bodyCol, 1.9, (ya + yb) / 2, (a + b) / 2);
    };
    let start = -len / 2;
    ops.forEach((o) => {
      const a = o.z - o.w / 2;
      const b = o.z + o.w / 2;
      wall(start, a, y0, y1);
      wall(a, b, y0, o.b);
      wall(a, b, o.t, y1);
      gl.push(new THREE.PlaneGeometry(o.w, o.t - o.b).rotateY(Math.PI / 2).translate(1.9, (o.b + o.t) / 2, o.z));
      start = b;
    });
    wall(start, len / 2, y0, y1);

    // door frames
    doorZ.forEach((z) => {
  [-0.65, 0, 0.65].forEach((dz) => box(sh, 0.05, d1 - d0, 0.05, 0x59616a, 2.12, (d0 + d1) / 2, z + dz));
  box(sh, 0.05, 0.06, 1.35, 0x59616a, 2.12, d1, z);
  box(sh, 0.05, 0.06, 1.35, 0x59616a, 2.12, d0, z);
  if (!big) [-0.33, 0.33].forEach((dz) => box(sh, 0.06, d1 - d0 - 0.1, 0.62, 0x39424c, 2.1, (d0 + d1) / 2, z + dz));
});

    // closed shell around the inside
    box(sh, 3.8, 0.1, len, bodyCol, -0.2, 0.45, 0);
    box(sh, 3.8, 0.7, len, bodyCol, -0.2, 2.95, 0);
    box(sh, 0.1, 2.1, len, bodyCol, -2.1, 1.55, 0);
    [-1, 1].forEach((s) => box(sh, 3.8, 2.1, 0.1, bodyCol, -0.2, 1.55, s * (len / 2 - 0.05)));
    box(sh, 3.4, 0.3, len * 0.96, 0x0c0e11, 0, 0.25, 0);
    box(sh, 0.05, 0.14, len, 0x1d4a73, 2.115, 0.95, 0);

    // the inside: floor, ceiling, walls, gangway doors
    ib(3.7, 0.02, len - 0.2, 0x7d8389, -0.2, 0.51, 0);
    ib(3.7, 0.02, len - 0.2, 0xf2f6fa, -0.2, 2.59, 0);
    ib(0.02, 2.1, len - 0.2, 0xcfd6dc, -2.03, 1.55, 0);
    [-1, 1].forEach((s) => {
      ib(3.7, 2.1, 0.02, 0xb9c1c8, -0.2, 1.55, s * (len / 2 - 0.12));
      if (big || s === 1) ib(1.3, 1.95, 0.025, 0x2a2e35, -0.2, 1.5, s * (len / 2 - 0.125));
    });

    // poles, rails, hanging handles
    POLES.forEach((z) => {
      if (Math.abs(z) < len / 2 - 0.5) inn.push(tintRaw(new THREE.CylinderGeometry(0.03, 0.03, 2.09, 8).translate(-0.2, 1.55, z), 0xdde3e8));
    });
    [-0.9, 0.5].forEach((x) => {
      inn.push(tintRaw(new THREE.CylinderGeometry(0.025, 0.025, len - 1, 6).rotateX(Math.PI / 2).translate(x, 2.45, 0), 0xdde3e8));
      for (let z = -len / 2 + 1.5; z <= len / 2 - 1.5; z += 1.5) {
        ib(0.02, 0.3, 0.02, 0x1d1f22, x, 2.3, z);
        inn.push(tintRaw(new THREE.TorusGeometry(0.07, 0.012, 6, 10).translate(x, 2.08, z), 0xdde3e8));
      }
    });
    (big ? [-7.5, -2.5, 2.5, 7.5] : [0]).forEach((z) => ib(0.3, 0.03, 1.4, 0xffffff, -0.2, 2.57, z));

    if (big) {
      const seat = (sx, bx, z) => {
        ib(0.6, 0.1, 1.2, 0x3d5584, sx, 0.95, z);
        ib(0.1, 0.6, 1.2, 0x3d5584, bx, 1.3, z);
        ib(0.5, 0.45, 1.1, 0x23262b, sx, 0.72, z);
      };
      SEAT_Z.forEach((z) => { seat(1.25, 1.55, z); seat(-1.65, -1.95, z); });
      [-8, 0, 8].forEach((z) => box(sh, 1.4, 0.3, 4, 0x1a1e23, 0.2, 3.45, z));
    } else {
      ib(3.5, 0.9, 0.5, 0x15181c, -0.2, 0.96, -len / 2 + 0.45); // driver's desk
      box(sh, 1.4, 0.3, 3, 0x1a1e23, 0.2, 3.45, 1.5);
    }
    return { shell: mergeGeometries(sh), inn: mergeGeometries(inn), glass: mergeGeometries(gl) };
  }

  const cabBody = makeBody(CAB_LEN, [1.0], 1.3, [-1.5], false);
    // the engine's front: the same sloped nose, dark windshield, yellow band and orange sign as at the station
  function addEngineFront(parent, len) {
    const zf = -len / 2; // front face of the body
    const NW = 4.0;      // nose width
    const NL = 1.8;      // how far the nose sticks out

    const prof = new THREE.Shape();
    prof.moveTo(0, 0.4);
    prof.lineTo(NL, 0.4);
    prof.lineTo(NL, 2.02);
    prof.lineTo(0.48, 3.3);
    prof.lineTo(0, 3.3);
    prof.closePath();
    const noseGeo = tint(
      new THREE.ExtrudeGeometry(prof, { depth: NW, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-NW / 2, 0, zf),
      bodyCol
    );
    const noseMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    parent.add(new THREE.Mesh(noseGeo, noseMat));

    // dark windshield on the slope
    const ws = new THREE.BufferGeometry();
    ws.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      -1.9, 2.02, zf - NL,  1.9, 2.02, zf - NL,  1.9, 3.3, zf - 0.48,  -1.9, 3.3, zf - 0.48,
    ]), 3));
    ws.setIndex([0, 1, 2, 0, 2, 3]);
    parent.add(new THREE.Mesh(ws, new THREE.MeshBasicMaterial({
      color: 0x1a2a3a, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    })));

    // yellow band, orange destination sign and a dark bumper on the front face
    const faceZ = zf - NL - 0.012;
    parent.add(
      new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.4).rotateY(Math.PI).translate(0, 0.85, faceZ),
        new THREE.MeshBasicMaterial({ color: 0xd9b52e })),
      new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.3).rotateY(Math.PI).translate(0, 1.75, faceZ - 0.002),
        new THREE.MeshBasicMaterial({ color: 0xff9a2e, fog: false })),
      new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.5, 0.3).translate(0, 0.45, zf - NL - 0.1),
        new THREE.MeshBasicMaterial({ color: 0x15181b }))
    );
    return noseMat;
  }
  
  const carBody = makeBody(CAR_L, WINDOW_Z, 1.0, [1.5], true);
  const silMat = new THREE.MeshBasicMaterial({ vertexColors: true });


  const glassMat = new THREE.MeshBasicMaterial({ color: 0x0a0f14, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const cars = [];
    for (let k = 0; k < 7; k++) {
    const isCab = k === 0 || k === 6;
    const b = isCab ? cabBody : carBody;
    const len = isCab ? CAB_LEN : CAR_L;
    const g = new THREE.Group();
    g.position.z = carZ[k];
    if (k === 6) g.scale.z = -1; // rear engine: mirrored, nose points backwards
    const shell = new THREE.MeshBasicMaterial({ vertexColors: true });
        const inn = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
        g.add(new THREE.Mesh(b.shell, shell), new THREE.Mesh(b.inn, inn), new THREE.Mesh(b.glass, glassMat));
        const noseMat = isCab ? addEngineFront(g, len) : null;

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0x9fb8e0, blending: THREE.AdditiveBlending, transparent: true,
      opacity: 0.26, depthWrite: false, fog: false,
    }));
    halo.position.set(3.0, 2.0, 0);
    halo.scale.set(len + 2, 3.5, 1);
    const spill = new THREE.Mesh(
      new THREE.PlaneGeometry(7, len + 4).rotateX(-Math.PI / 2).translate(4.6, 0.03, 0),
      new THREE.MeshBasicMaterial({
        map: glowTex, color: 0x8fa4c4, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      })
    );
    g.add(halo, spill);
    scene.add(g);
    cars.push({ shell, inn, halo, spill, noseMat });
  }

  // the engine headlights stay on
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfffbe8, fog: false });
  const hlZ = -CAB_LEN / 2 - 1.8 - 0.03;
  [-1, 1].forEach((s) => {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), headMat);
    lamp.position.set(s * 1.1, 1.15, hlZ);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xfff1d0, blending: THREE.AdditiveBlending, transparent: true,
      opacity: 0.9, depthWrite: false, fog: false,
    }));
    sp.position.copy(lamp.position);
    sp.scale.set(9, 9, 1);
    scene.add(lamp, sp);
  });
  scene.add(new THREE.Mesh(
    new THREE.PlaneGeometry(60, 5).rotateX(-Math.PI / 2).translate(30, 0, 0).rotateY(Math.PI / 2).translate(0, 0.12, hlZ),
    new THREE.MeshBasicMaterial({
      map: beamTexture(), color: 0xfff1d0, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false,
    })
  ));

    // rear engine: red tail lights
  const tailZ = carZ[6] + CAB_LEN / 2 + 1.8 + 0.03;
  [-1, 1].forEach((s) => {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3322, fog: false }));
    lamp.position.set(s * 1.1, 1.15, tailZ);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xff3a22, blending: THREE.AdditiveBlending, transparent: true,
      opacity: 0.7, depthWrite: false, fog: false,
    }));
    sp.position.copy(lamp.position);
    sp.scale.set(3, 3, 1);
    scene.add(lamp, sp);
  });

  // ground, rails, tunnel wall
  scene.add(new THREE.Mesh(
    new THREE.PlaneGeometry(80, 500).rotateX(-Math.PI / 2).translate(0, 0, 100),
    new THREE.MeshBasicMaterial({ color: 0x06080b })
  ));
  const rails = [];
  [-0.72, 0.72].forEach((x) => box(rails, 0.1, 0.1, 500, 0x3a424a, x, 0.05, 100));
  scene.add(new THREE.Mesh(mergeGeometries(rails), new THREE.MeshBasicMaterial({ vertexColors: true })));
  scene.add(new THREE.Mesh(
    new THREE.PlaneGeometry(500, 7).rotateY(Math.PI / 2).translate(-9, 3.5, 100),
    new THREE.MeshBasicMaterial({ color: 0x0b1016 })
  ));

  // pillars and lamps that slide past
  const scrollG = new THREE.Group();
  const pil = [];
  const lampG = [];
  const glowG = [];
  for (let z = -120; z <= 360; z += 12) box(pil, 0.8, 7, 0.8, 0x141a20, -8.7, 3.5, z);
  for (let z = -120; z <= 360; z += 24) {
    lampG.push(new THREE.BoxGeometry(0.2, 0.2, 1.8).translate(-8.3, 5.8, z));
    glowG.push(new THREE.PlaneGeometry(9, 4).rotateY(Math.PI / 2).translate(-8.95, 5.2, z));
  }
  scrollG.add(
    new THREE.Mesh(mergeGeometries(pil), new THREE.MeshBasicMaterial({ vertexColors: true })),
    new THREE.Mesh(mergeGeometries(lampG), new THREE.MeshBasicMaterial({ color: 0xffcf8a, fog: false })),
    new THREE.Mesh(mergeGeometries(glowG), new THREE.MeshBasicMaterial({
      map: glowTex, color: 0xffb865, transparent: true, opacity: 0.12,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }))
  );
  scene.add(scrollG);
  let off = 0;
  return {
        scene, cam, carZ,
    setCar(k, lamp) {
      const c = cars[k];
      c.inn.color.setRGB(1, 0.93, 0.8).multiplyScalar(0.06 + 0.94 * lamp);
      c.shell.color.setScalar(0.45 + 0.55 * lamp);
      c.halo.material.opacity = 0.04 * lamp * (k === 0 || k === 6 ? 0.5 : 1);
      c.spill.material.opacity = 0.08 * lamp;
      if (c.noseMat) c.noseMat.color.setScalar(0.45 + 0.55 * lamp);
    },
    scroll(dt, speed) {
      off += speed * dt;
      scrollG.position.z = off % 24;
    },
  };
}

  // ============================================================================
//  Railway points: a drone comes down from above, the blades slide to the other side
// ============================================================================
function makeBallastTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#17191c';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 700; i++) {
    const v = 30 + Math.random() * 55;
    g.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    const s = 1 + Math.random() * 3;
    g.fillRect(Math.random() * 128, Math.random() * 128, s, s * (0.6 + Math.random() * 0.8));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function buildPointsScene(mergeGeometries) {
  const HEEL_Z = -5.4;   // where the blades are hinged
  const LEN = 5.2;       // blade length (the tips are at HEEL_Z + LEN)
  const GAP = 0.26;      // how far the blade tips travel
  const STOCK_X = 0.8;   // the fixed outer rails
  const BLADE_X = 0.68;  // the blades are hinged just inside them
  const BAR_DIST = LEN - 1.6;
  const BAR_Z = HEEL_Z + BAR_DIST; // the bar that ties the two blades together
  const MOTOR_X = 1.9;
  const LAMP_X = 3.2;
  const LAMP_Z = 1.6;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x010204);
  scene.fog = new THREE.Fog(0x010204, 32, 130);
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
  cam.userData.baseFov = 50;
  const glowTex = glowTexture();
  const additive = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
  const noFight = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };

  // the ground
  const ballast = makeBallastTexture();
  ballast.repeat.set(40, 56);
  scene.add(new THREE.Mesh(
    new THREE.PlaneGeometry(70, 90).rotateX(-Math.PI / 2).translate(0, 0, -10),
    new THREE.MeshBasicMaterial({ map: ballast, color: 0xb8c2ca })
  ));

  // fixed parts: sleepers and rails (the diverging route curves away to the left)
  const fixed = [];
  const rail = (pts, off) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[i + 1];
      const L = Math.hypot(x1 - x0, z1 - z0);
      const a = Math.atan2(x1 - x0, z1 - z0);
      const mx = (x0 + x1) / 2 + off * Math.cos(a);
      const mz = (z0 + z1) / 2 - off * Math.sin(a);
      fixed.push(tint(new THREE.BoxGeometry(0.16, 0.05, L + 0.05).rotateY(a).translate(mx, 0.045, mz), 0x2f353b));
      fixed.push(tintRaw(new THREE.BoxGeometry(0.08, 0.07, L + 0.05).rotateY(a).translate(mx, 0.12, mz), 0x8b959d));
    }
  };
  const straight = [[0, 9], [0, -24]];
  rail(straight, -STOCK_X);
  rail(straight, STOCK_X);
  const diverge = [];
  for (let z = HEEL_Z; z >= -24; z -= 0.9) {
    const s = HEEL_Z - z;
    diverge.push([-0.012 * s * s, z]);
  }
  rail(diverge, -STOCK_X);
  rail(diverge, STOCK_X);
  for (let z = 8.8; z > -24; z -= 0.68) {
    fixed.push(tint(new THREE.BoxGeometry(z > HEEL_Z - 3 ? 3.2 : 2.7, 0.12, 0.24).translate(0, 0.06, z), 0x3b342d));
  }
  for (let i = 4; i < diverge.length - 1; i++) {
    const [x0, z0] = diverge[i];
    const [x1, z1] = diverge[i + 1];
    const a = Math.atan2(x1 - x0, z1 - z0);
    fixed.push(tint(new THREE.BoxGeometry(2.7, 0.12, 0.24).rotateY(a).translate(x0, 0.065, z0), 0x3b342d));
  }
  scene.add(new THREE.Mesh(mergeGeometries(fixed), new THREE.MeshBasicMaterial({ vertexColors: true })));

  // the two blades (hinged at the heel, the tips slide sideways)
  const bladeMat = new THREE.MeshBasicMaterial({ color: 0x8f9aa3 });
  const bladeTopMat = new THREE.MeshBasicMaterial({ color: 0xdbe3ea });
  const makeBlade = (x) => {
    const g = new THREE.Group();
    g.position.set(x, 0, HEEL_Z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, LEN), bladeMat);
    body.position.set(0, 0.11, LEN / 2);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, LEN), bladeTopMat);
    top.position.set(0, 0.195, LEN / 2);
    g.add(body, top);
    scene.add(g);
    return g;
  };
  const bladeL = makeBlade(-BLADE_X);
  const bladeR = makeBlade(BLADE_X);

  // the bar between the blades, the rod to the motor, and the motor box
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.04, 0.1), new THREE.MeshBasicMaterial({ color: 0x5b646c }));
  bar.position.set(0, 0.15, BAR_Z);
  const rod = new THREE.Mesh(new THREE.BoxGeometry(1, 0.04, 0.07), new THREE.MeshBasicMaterial({ color: 0x4b535a }));
  rod.position.set(0, 0.15, BAR_Z);
  const motor = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.42, 0.65), new THREE.MeshBasicMaterial({ color: 0x2a3036 }));
  motor.position.set(MOTOR_X + 0.45, 0.21, BAR_Z);
  const motorLed = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.1), new THREE.MeshBasicMaterial({ color: 0xffb020 }));
  motorLed.position.set(MOTOR_X + 0.45, 0.435, BAR_Z);
  scene.add(bar, rod, motor, motorLed);

  // a signal lantern: green before, red after
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x33ff66, fog: false });
  const lampHead = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), lampMat);
  lampHead.position.set(LAMP_X, 0.98, LAMP_Z);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.07), new THREE.MeshBasicMaterial({ color: 0x20252a }));
  post.position.set(LAMP_X, 0.45, LAMP_Z);
  const lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x33ff66, opacity: 0.8, fog: false, ...additive }));
  lampGlow.position.copy(lampHead.position);
  lampGlow.scale.set(2.4, 2.4, 1);
  const lampPool = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2).translate(LAMP_X, 0.03, LAMP_Z),
    new THREE.MeshBasicMaterial({ map: glowTex, color: 0x33ff66, opacity: 0.45, ...additive, ...noFight })
  );
  scene.add(post, lampHead, lampGlow, lampPool);

  // a cold light on the ground around the points (like a floodlight far above)
  scene.add(new THREE.Mesh(
    new THREE.PlaneGeometry(20, 22).rotateX(-Math.PI / 2).translate(0, 0.02, -2),
    new THREE.MeshBasicMaterial({ map: glowTex, color: 0x7f9fc0, opacity: 0.5, ...additive, ...noFight })
  ));

  // dust floating in the air, so the drone's descent has some depth
  const DUST = 160;
  const dp = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) {
    dp[i * 3] = -6 + Math.random() * 12;
    dp[i * 3 + 1] = 0.4 + Math.random() * 7;
    dp[i * 3 + 2] = -9 + Math.random() * 12;
  }
  const dgeo = new THREE.BufferGeometry();
  dgeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({
    color: 0xcfe0e8, size: 0.05, transparent: true, opacity: 0.5, depthWrite: false,
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  const green = new THREE.Color(0x33ff66);
  const red = new THREE.Color(0xff2a1a);
  const mix = new THREE.Color();

  // k = 0: the blades are on one side, k = 1: on the other side
  function setPoints(k) {
    const s = GAP * k;
    bladeL.rotation.y = s / LEN;
    bladeR.rotation.y = (s - GAP) / LEN;
    const xl = -BLADE_X + BAR_DIST * (s / LEN);
    const xr = BLADE_X + BAR_DIST * ((s - GAP) / LEN);
    bar.position.x = (xl + xr) / 2;
    bar.scale.x = xr - xl;
    rod.position.x = (xr + MOTOR_X) / 2;
    rod.scale.x = MOTOR_X - xr;
    mix.copy(green).lerp(red, smooth((k - 0.3) / 0.5));
    lampMat.color.copy(mix);
    lampGlow.material.color.copy(mix);
    lampPool.material.color.copy(mix);
  }

  function tick(dt, t) {
    for (let i = 0; i < DUST; i++) {
      const j = i * 3;
      dp[j + 1] += dt * (0.05 + (i % 5) * 0.02);
      dp[j] += dt * 0.08 * Math.sin(i + t * 0.6);
      if (dp[j + 1] > 7.6) dp[j + 1] = 0.4;
    }
    dgeo.attributes.position.needsUpdate = true;
    lampGlow.material.opacity = 0.7 + 0.15 * Math.sin(t * 3);
    motorLed.material.color.setHex(Math.sin(t * 6) > 0 ? 0xffb020 : 0x5a3a08);
  }

  return { scene, cam, setPoints, tick };
}

// ============================================================================
//  The Darkness inside the train: a low, close shot down the dark aisle after the lights died
// ============================================================================
function buildDarknessScene(mergeGeometries) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.Fog(0x000000, 3, 12); // everything farther than 12 m is pitch black
  const cam = new THREE.PerspectiveCamera(52, 1, 0.05, 60);
  cam.userData.baseFov = 52;
  const glowTex = glowTexture();
  const additive = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
  const noFight = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const ENV_BRIGHT = 0.3; // 1 = as before, 0 = pitch black

  // ---- the compartment (same layout as the game), shifted so the creature stands between two poles ----
  const carG = new THREE.Group();
  carG.position.z = 2.5;
  scene.add(carG);

  const shell = [];
  const sb = (w, h, d, col, x, y, z) => shell.push(tintRaw(new THREE.BoxGeometry(w, h, d).translate(x, y, z), col));
  const WALL = 0x232a31;
  sb(CAR_W, 0.1, CAR_L, 0x14171b, 0, -0.05, 0);          // floor
  sb(CAR_W, 0.1, CAR_L, 0x1a1e23, 0, CAR_H + 0.05, 0);    // ceiling
  [-1, 1].forEach((side) => {
    const x = side * (CAR_W / 2 + 0.05);
    sb(0.1, 1.2, CAR_L, WALL, x, 0.6, 0);
    sb(0.1, CAR_H - 2.0, CAR_L, WALL, x, (2.0 + CAR_H) / 2, 0);
    let start = -CAR_L / 2;
    const pillar = (a, b) => sb(0.1, 0.8, b - a, WALL, x, 1.6, (a + b) / 2);
    WINDOW_Z.forEach((z) => {
      const a = z - 0.5;
      if (a > start) pillar(start, a);
      start = z + 0.5;
    });
    pillar(start, CAR_L / 2);
    [1.5].forEach((z) => sb(0.05, 2.1, 1.3, 0x2b333b, side * (CAR_W / 2 - 0.03), 1.05, z)); // closed side door
  });
  [-1, 1].forEach((e) => {
    sb(CAR_W + 0.2, CAR_H, 0.1, WALL, 0, CAR_H / 2, e * (CAR_L / 2 + 0.05));                         // end wall
    [-0.35, 0.35].forEach((dx) => sb(0.7, 2.1, 0.06, 0x2b333b, dx, 1.05, e * (CAR_L / 2 - 0.03)));   // closed doors
  });

  // seats, poles, rails and hanging handles
  [-1, 1].forEach((side) => SEAT_Z.forEach((z) => {
    sb(0.6, 0.1, 1.2, 0x1d2840, side * 1.6, 0.45, z);
    sb(0.1, 0.6, 1.2, 0x1d2840, side * 1.88, 0.85, z);
    sb(0.5, 0.45, 1.1, 0x0d0f12, side * 1.6, 0.22, z);
  }));
  POLES.forEach((z) => shell.push(tintRaw(new THREE.CylinderGeometry(0.03, 0.03, CAR_H, 8).translate(0, CAR_H / 2, z), 0x78838d)));
  [-0.7, 0.7].forEach((x) => {
    shell.push(tintRaw(new THREE.CylinderGeometry(0.025, 0.025, CAR_L - 1, 6).rotateX(Math.PI / 2).translate(x, CAR_H - 0.15, 0), 0x78838d));
    for (let z = -11; z <= 11; z += 1.5) {
      sb(0.02, 0.3, 0.02, 0x15171a, x, CAR_H - 0.3, z);
      shell.push(tintRaw(new THREE.TorusGeometry(0.08, 0.012, 6, 12).translate(x, CAR_H - 0.53, z), 0x78838d));
    }
  });

    carG.add(new THREE.Mesh(
    mergeGeometries(shell),
    new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(ENV_BRIGHT, ENV_BRIGHT, ENV_BRIGHT) })
  ));

  // ceiling lamps: three are dead, one keeps flickering
  const dead = [];
  [-2.5, 2.5, 7.5].forEach((z) => dead.push(new THREE.BoxGeometry(0.3, 0.03, 1.4).translate(0, CAR_H - 0.02, z)));
  carG.add(new THREE.Mesh(mergeGeometries(dead), new THREE.MeshBasicMaterial({ color: 0x0b0d10 })));
  const flickMat = new THREE.MeshBasicMaterial({ color: 0xcfe0ff, fog: false });
  const flickLamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 1.4).translate(0, CAR_H - 0.02, -7.5), flickMat);
  const flickPool = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 7).rotateX(-Math.PI / 2).translate(0, 0.03, -7.5),
    new THREE.MeshBasicMaterial({ map: glowTex, color: 0x8fa4c4, opacity: 0.06, ...additive, ...noFight })
  );
  carG.add(flickLamp, flickPool);

  // window glass
  const glassG = [];
  [-1, 1].forEach((side) => WINDOW_Z.forEach((z) => {
    glassG.push(new THREE.PlaneGeometry(1, 0.8).rotateY(Math.PI / 2).translate(side * (CAR_W / 2), 1.6, z));
  }));
  carG.add(new THREE.Mesh(
    mergeGeometries(glassG),
    new THREE.MeshBasicMaterial({ color: 0x2a3a52, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide })
  ));

  // warm lamps outside slide past the windows
  const outL = [];
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 5; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb865, opacity: 0.2, fog: false, ...additive }));
      sp.scale.set(1.6, 1.0, 1);
      const pool = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 4).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffa860, opacity: 0.03, ...additive, ...noFight })
      );
      carG.add(sp, pool);
      outL.push({ sp, pool, side, base: i * 12 + (side > 0 ? 6 : 0) });
    }
  });

  // cold light on the floor around the creature, and a faint glow at the far end of the aisle (the next car)
  scene.add(new THREE.Mesh(
    new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2).translate(0, 0.03, -0.4),
    new THREE.MeshBasicMaterial({ map: glowTex, color: 0x7f9fc0, opacity: 0.08, ...additive, ...noFight })
  ));
  const back = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x4a5c72, opacity: 0.05, fog: false, ...additive }));
  back.position.set(0, 1.3, -7.5);
  back.scale.set(6, 4, 1);
  scene.add(back);

  // ---- the creature (it floats, so its base never touches the floor) ----
  const ent = new THREE.Group();
  const body = new THREE.Group();
  ent.add(body);
  scene.add(ent);
  const voidMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x030304, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide });

  // smoky body: wide at the top, narrowing into a thin tail
  const profile = [[0.02, 0.28], [0.07, 0.5], [0.15, 0.85], [0.27, 1.3], [0.38, 1.8], [0.42, 2.3]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const tail = new THREE.Mesh(new THREE.LatheGeometry(profile, 16), voidMat);
  tail.scale.z = 0.65;
  body.add(tail);

  // smoke wisps hanging from it (they sway)
  const wisps = [];
  for (let i = 0; i < 46; i++) {
    const yTop = 0.7 + Math.random() * 1.4;
    const ang = Math.random() * Math.PI * 2;
    const rad = 0.06 + 0.3 * (yTop / 1.7);
    const len = Math.min(0.4 + Math.random() * 0.9, yTop - 0.18);
    const w = new THREE.Group();
    w.position.set(Math.cos(ang) * rad, yTop, Math.sin(ang) * rad * 0.65);
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.03 + Math.random() * 0.06, len, 5), smokeMat);
    m.rotation.x = Math.PI;
    m.position.y = -len / 2;
    w.add(m);
    w.userData.phase = Math.random() * 6.28;
    body.add(w);
    wisps.push(w);
  }

  // two swords: the handle is swallowed by a black sleeve, the blade points down, the tip hovers over the floor
  const bladeMat = new THREE.MeshBasicMaterial({ color: 0x9aa4ad, fog: false });
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xe8eef4, fog: false });
  const guardMat = new THREE.MeshBasicMaterial({ color: 0x6f757b });
  const arms = [];
  [-1, 1].forEach((s) => {
    const arm = new THREE.Group();
    arm.position.set(s * 0.5, 1.35, 0.05);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.05, 1.0, 8), voidMat);
    sleeve.position.y = 0.5;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.2, 0.014), bladeMat);
    blade.position.y = -0.6;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 1.2, 0.018), edgeMat);
    edge.position.set(-0.02, -0.6, 0);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0375, 0.14, 4), bladeMat);
    tip.rotation.x = Math.PI;
    tip.scale.z = 0.2;
    tip.position.y = -1.27;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.04), guardMat);
    const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xdfe9f5, opacity: 0.8, fog: false, ...additive }));
    glint.scale.set(0.3, 0.3, 1);
    arm.add(sleeve, blade, edge, tip, guard, glint);
    body.add(arm);
    arms.push({ arm, glint, s });
  });

  // low smoke drifting along the floor around its base
  const puffMat = new THREE.SpriteMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false });
  const puffs = [];
  for (let i = 0; i < 26; i++) {
    const p = new THREE.Sprite(puffMat);
    const sc = 0.4 + Math.random() * 0.6;
    p.scale.set(sc, sc * 0.7, 1);
    p.userData = { ang: Math.random() * 6.28, rad: 0.15 + Math.random() * 0.8, y: 0.1 + Math.random() * 0.22, spd: 0.15 + Math.random() * 0.25, ph: Math.random() * 6.28 };
    ent.add(p);
    puffs.push(p);
  }

  // k = 0..1 over the shot: it drifts slowly toward the camera, floating up and down
  function tick(dt, t, k) {
    ent.position.set(lerp(-0.45, 0.35, k), Math.sin(t * 1.3) * 0.04, lerp(-0.7, -0.15, k));
    body.rotation.z = Math.sin(t * 0.8) * 0.03;
    for (const w of wisps) {
      w.rotation.z = Math.sin(t * 1.6 + w.userData.phase) * 0.28;
      w.rotation.x = Math.cos(t * 1.3 + w.userData.phase) * 0.22;
    }
    for (const a of arms) {
      a.arm.rotation.z = a.s * 0.14 + Math.sin(t * 0.9 + a.s) * 0.035;
      a.arm.rotation.x = -0.12 + Math.sin(t * 1.1 + a.s * 2) * 0.03;
      a.glint.position.set(0, -1.12 + Math.sin(t * 2 + a.s) * 0.05, 0.02);
      a.glint.material.opacity = 0.45 + 0.4 * Math.sin(t * 3 + a.s);
    }
    for (const p of puffs) {
      const u = p.userData;
      u.ang += u.spd * dt;
      p.position.set(Math.cos(u.ang) * u.rad, u.y + Math.sin(t + u.ph) * 0.03, Math.sin(u.ang) * u.rad * 0.7);
    }

    // the dying lamp at the far end flickers
    const fl = Math.sin(t * 47) * Math.sin(t * 13.3) > 0.1 ? 0.04 : (Math.sin(t * 5) > -0.2 ? 0.8 : 0.15);
    flickMat.color.setRGB(0.4 * fl, 0.44 * fl, 0.5 * fl);
    flickPool.material.opacity = 0.06 * fl;

    // lamps outside slide past the windows (the train runs toward -z)
    for (const o of outL) {
      const z = ((o.base + t * TRAIN_SPEED) % 60) - 30;
      o.sp.position.set(o.side * 3.4, 1.7, z);
      o.pool.position.set(o.side * 0.9, 0.03, z);
    }
  }

  return { scene, cam, ent, tick };
}

// ============================================================================
//  Sound
// ============================================================================
function makeAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  if (ctx.state === 'suspended') ctx.resume();
  const master = ctx.createGain();
  master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor(); // keeps loud moments from clipping
  master.connect(comp).connect(ctx.destination);

  const len = ctx.sampleRate * 2;
  const nb = ctx.createBuffer(1, len, ctx.sampleRate);
  const nd = nb.getChannelData(0);
  for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;

  const loopNoise = (type, freq, q = 0.7) => {
    const s = ctx.createBufferSource();
    s.buffer = nb;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    s.connect(f).connect(g).connect(master);
    s.start();
    return { f, g };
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
  const burst = (dur, type, freq, vol, delay = 0, q = 0.7) => {
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    s.buffer = nb;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master);
    s.start(t);
    s.stop(t + dur + 0.02);
  };

  const humG = ctx.createGain();
  humG.gain.value = 0;
  humG.connect(master);
  [[50, 'sine'], [100, 'triangle']].forEach(([f, type]) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.connect(humG);
    o.start();
  });
  const buzz = loopNoise('bandpass', 120, 3);
  const rum = loopNoise('lowpass', 160);

  const set = (param, v, tc) => param.setTargetAtTime(v, ctx.currentTime, tc);
    // traction motor: two always-running oscillators, only volume and pitch change
  const mo = ctx.createOscillator();
  mo.type = 'sawtooth';
  mo.frequency.value = 70;
  const mf = ctx.createBiquadFilter();
  mf.type = 'lowpass';
  mf.frequency.value = 700;
  const mg = ctx.createGain();
  mg.gain.value = 0;
  mo.connect(mf).connect(mg).connect(master);
  mo.start();
  const wo = ctx.createOscillator();   // thin whine on top
  wo.type = 'sine';
  wo.frequency.value = 400;
  const wg = ctx.createGain();
  wg.gain.value = 0;
  wo.connect(wg).connect(master);
  wo.start();
  let wheelT = 0;

  return {
    ctx,
    hum(on) { set(humG.gain, on ? 0.05 : 0, 0.3); set(buzz.g.gain, on ? 0.05 : 0, 0.3); },
    rumble(level, cutoff) { set(rum.g.gain, level * 3, 0.12); set(rum.f.frequency, cutoff, 0.2); },
    chime() { tone(880, 0.35, 0.12); tone(660, 0.45, 0.12, 'sine', null, 0.28); },
        // station PA: click, two-tone chime, a thin hiss under the voice, click at the end
    pa() {
      burst(0.05, 'highpass', 3000, 0.12);
      tone(660, 0.5, 0.14);
      tone(523, 0.8, 0.14, 'sine', null, 0.45);
      burst(4.2, 'bandpass', 2600, 0.025, 0.9, 0.7);
      burst(0.05, 'highpass', 3000, 0.12, 5.2);
    },
    hiss(vol = 0.2, dur = 0.7) { burst(dur, 'highpass', 2500, vol); },
    squeal(dur) {
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(1900, t);
      o.frequency.linearRampToValueAtTime(800, t + dur);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1400;
      f.Q.value = 5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f).connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 0.05);
    },
    clack(delay = 0) { tone(70, 0.08, 0.12, 'square', null, delay); },
        // wheels on the rail joints: the faster the train, the faster the "ta-tak ta-tak"
    wheels(dt, v, gain = 1) {
      if (v < 1.5) { wheelT = 0; return; }
      wheelT -= dt;
      if (wheelT > 0) return;
      const vol = (0.05 + 0.07 * Math.min(1, v / 15)) * gain;
      const f = 62 + Math.random() * 16;
      tone(f, 0.08, vol, 'square');
      tone(f, 0.08, vol * 0.85, 'square', null, 0.12);
      wheelT = clamp(14.4 / v, 0.28, 1.2);
    },
    // electric traction motor: volume 0..1, speed in m/s
    motor(level, speed) {
      const t = ctx.currentTime;
      mg.gain.setTargetAtTime(level * 0.06, t, 0.15);
      wg.gain.setTargetAtTime(level * 0.008, t, 0.15);
      mo.frequency.setTargetAtTime(70 + speed * 14, t, 0.2);
      wo.frequency.setTargetAtTime(380 + speed * 55, t, 0.2);
    },
    // train horn (two notes, low-passed)
    horn(vol = 0.1) {
      const t = ctx.currentTime;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.08);
      g.gain.setValueAtTime(vol, t + 0.9);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      [311, 392].forEach((f) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.connect(lp);
        o.start(t);
        o.stop(t + 1.6);
      });
      lp.connect(g).connect(master);
    },
    // door-closing warning: three beeps
    beeps() { [0, 0.3, 0.6].forEach((d) => tone(1900, 0.15, 0.1, 'sine', null, d)); },
    // air brakes letting go
    airRelease(vol = 0.18, dur = 1.2) {
      burst(dur, 'highpass', 1800, vol);
      burst(dur * 0.6, 'bandpass', 900, vol * 0.6, 0, 0.8);
      tone(80, 0.3, 0.12, 'sine', 45, 0.05);
    },
    // doors sliding open: hiss, then a soft clunk
    doorOpen() { burst(0.8, 'highpass', 2500, 0.2); tone(130, 0.25, 0.2, 'sine', 70, 0.55); },
    // the train lurches as it pulls away
    jolt() { tone(60, 0.35, 0.3, 'sine', 35); burst(0.15, 'lowpass', 300, 0.25); },
        step() { burst(0.06, 'lowpass', 260, 0.3); tone(90, 0.07, 0.14, 'sine', 55); },
            // something huge arrives: a deep dread tone, and a steel scrape
    dread() { tone(40, 2.6, 0.3, 'sine', 30); burst(2.4, 'lowpass', 180, 0.15); },
    scrape() { burst(1.4, 'bandpass', 3200, 0.07, 0.1, 2); tone(2400, 1.0, 0.03, 'sine', 3200, 0.2); },
    lightOff(v = 1) { burst(0.06, 'highpass', 4500, 0.14 * v); tone(60, 0.25, 0.22 * v, 'sine', 35); },
    doorShut() { tone(120, 0.2, 0.28, 'sine', 55); burst(0.12, 'bandpass', 1600, 0.12, 0, 1.2); },
    lockClunk() {
      tone(190, 0.06, 0.2, 'square');
      burst(0.05, 'highpass', 3000, 0.18);
      tone(80, 0.4, 0.3, 'sine', 40, 0.02);
    },
    swell(dur) {
      const t = ctx.currentTime;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 140;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + dur);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.4);
      [38, 57].forEach((f) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.connect(lp);
        o.start(t);
        o.stop(t + dur + 0.5);
      });
      lp.connect(g).connect(master);
    },
    boom() { tone(48, 1.4, 0.45, 'sine', 28); burst(0.5, 'lowpass', 200, 0.3); },
    points() {
      tone(70, 0.08, 0.14, 'square');
      tone(70, 0.08, 0.14, 'square', null, 0.17);
      tone(95, 0.25, 0.3, 'square', 50, 0.55);
      burst(0.1, 'lowpass', 400, 0.2, 0.55);
    },
    end() {
      set(master.gain, 0, 0.4);
      setTimeout(() => { try { ctx.close(); } catch (e) { /* already closed */ } }, 2500);
    },
  };
}

function disposeScene(sc) {
  if (!sc) return;
  sc.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const m = o.material;
    if (m) (Array.isArray(m) ? m : [m]).forEach((mm) => { if (mm.map) mm.map.dispose(); mm.dispose(); });
  });
}

// ============================================================================
//  The opening itself
// ============================================================================
export function createOpening({ renderer, mergeGeometries, hud = null, warm = null, skip = false, onDone = null }) {
  if (skip) return { get active() { return false; }, update() {}, start() {} };

  let started = false;
  let active = true;
  let ending = false;
  let done = false;
  let scene = null;
  let cam = null;
  let st = null;
  let tr = null;
  let ox = null;
  let pt = null;
  let dk = null;
  let audio = null;
  let shots = [];
  let shotIdx = -1;
  let shotT = 0;
  let fade = 1;
  let gt = 0;
  let prevCtrl = '';
  let prevPR = 1;

  const root = div('position:fixed;inset:0;z-index:1000;touch-action:none;user-select:none;-webkit-user-select:none;font-family:system-ui,sans-serif');
  const styleEl = document.createElement('style');
  styleEl.textContent = '@keyframes opPulse{0%,100%{opacity:.35}50%{opacity:1}}';
  const fadeEl = div('position:absolute;inset:0;background:#000;opacity:1');
  const barTop = div('position:absolute;left:0;right:0;top:0;height:12%;background:#000;transform:translateY(-100%);transition:transform .9s ease');
  const barBot = div('position:absolute;left:0;right:0;bottom:0;height:12%;background:#000;transform:translateY(100%);transition:transform .9s ease');
  const capEl = div(
    'position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;padding:0 24px;' +
    'color:#d8d8d8;font-weight:300;font-size:clamp(15px,3.4vw,28px);line-height:1.5;letter-spacing:.32em;' +
    'text-transform:uppercase;text-shadow:0 0 14px rgba(255,40,30,.55);opacity:0;pointer-events:none'
  );
  capEl.textContent = CAPTION;
    const subEl = div(
    'position:absolute;left:0;right:0;bottom:17%;text-align:center;padding:0 24px;' +
    'color:#e6e6e6;font-weight:300;font-size:clamp(14px,2.6vw,22px);letter-spacing:.28em;' +
    'text-transform:uppercase;text-shadow:0 0 10px rgba(0,0,0,.9);opacity:0;pointer-events:none'
  );
  subEl.textContent = SUBTITLE;
  const titleEl = div('position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;cursor:pointer');
  titleEl.innerHTML =
    '<div style="font-size:20px;letter-spacing:.35em;text-transform:uppercase;animation:opPulse 1.8s ease-in-out infinite">Tap to begin</div>' +
    '<div style="margin-top:14px;font-size:12px;opacity:.45;letter-spacing:.15em">SOUND ON</div>';
  const skipBtn = div(
    'position:absolute;top:14px;right:14px;padding:6px 14px;border-radius:16px;color:rgba(255,255,255,.75);' +
    'background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.35);font-size:13px;cursor:pointer;display:none'
  );
  skipBtn.textContent = 'Skip \u25B8';
    root.append(styleEl, fadeEl, barTop, barBot, capEl, subEl, titleEl, skipBtn);
  document.body.appendChild(root);

  const grade = makeGrade();

  root.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!started) begin(); });
  skipBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); requestSkip(); });
  const onKey = (e) => { if (!started && (e.code === 'Space' || e.code === 'Enter')) begin(); };
  const onVis = () => {
    if (!audio) return;
    if (document.hidden) audio.ctx?.suspend?.();
    else audio.ctx?.resume?.();
  };
  window.addEventListener('keydown', onKey);

  function hideUI() {
    const ctrl = document.getElementById('controls');
    if (ctrl) { prevCtrl = ctrl.style.display; ctrl.style.display = 'none'; }
    if (hud) hud.style.display = 'none';
  }
  function showUI() {
    const ctrl = document.getElementById('controls');
    if (ctrl) ctrl.style.display = prevCtrl;
    if (hud) hud.style.display = '';
  }

  function fit(c) {
    const asp = window.innerWidth / window.innerHeight;
    const f = asp < 1 ? Math.min(1.7, 1 + (1 - asp) * 0.9) : 1;
    const fov = c.userData.baseFov * f;
    if (c.aspect !== asp || c.fov !== fov) {
      c.aspect = asp;
      c.fov = fov;
      c.updateProjectionMatrix();
    }
  }

    function stationTick(dt) {
    st.clock.draw(Math.floor(gt) % 2 === 0);
    // lamp A: a short burst of flicker now and then
    const qa = Math.sin(gt * 2.3) + Math.sin(gt * 5.9 + 1.3);
    st.setFlick('A', qa > 1.55 ? (Math.sin(gt * 60) > 0 ? 0.9 : 0.1) : 1);
    // lamp B: stutters more, and sometimes goes completely dead for a moment
    const qb = Math.sin(gt * 1.7 + 2.0) + Math.sin(gt * 4.3 + 0.4);
    st.setFlick('B', qb < -1.45 ? 0.04 : qb > 1.3 ? (Math.sin(gt * 41) > 0.1 ? 0.85 : 0.08) : 0.9);
    st.dustTick(dt);
  }

   function makeShots() {
    let a = {};
    let c = {};
    let d = {};
    let e = {};
    let g = {};
    let h = {};

    // the train arrives over shots 1 and 2 as ONE continuous movement
    const S1 = 6.5;  // shot 1 length
    const S2 = 7.5;  // shot 2 length
    const trainAt = (T) => {
      const u = clamp((T - 0.8) / T_MOVE);
      return { u, x: OFF_START + (OFF_STOP - OFF_START) * (1 - Math.pow(1 - u, 3)) };
    };

    return [
      // 1. LEFT CORNER: the train rushes in from behind the camera and brakes
      {
        dur: S1,
        enter() {
          scene = st.scene;
          cam = st.cam;
          a = { sq: false, horn: false };
          st.trainG.position.x = OFF_START;
          st.setDoors(0);
        },
        tick(t, dt) {
          fade = 1 - smooth(t / 1.6);
          stationTick(dt);
          const k = trainAt(t);
          st.trainG.position.x = k.x;
          const nose = k.x + TRAIN_FRONT;
          const close = Math.pow(clamp(1 - Math.abs(cam.position.x - nose) / 120), 1.5);
          const speed = k.u > 0 && k.u < 1 ? (1 - k.u) * (1 - k.u) : 0;
          audio.rumble(close * (0.12 + 0.88 * speed) * 0.6, 120 + 200 * close);
          audio.motor(close * clamp(speed * 2.5), Math.min(30, ARRIVE_V * speed));
          audio.wheels(dt, ARRIVE_V * speed, close);
          if (!a.horn && t >= 1.2) { a.horn = true; audio.horn(0.07); }
          if (!a.sq && k.u >= 0.3) { a.sq = true; audio.squeal(4.0); }
          const s = t / S1;
          cam.position.set(-52 + 2.5 * s, 2.6 + 0.3 * s + Math.sin(t * 0.7) * 0.02, 8.6 - 0.4 * s);
          cam.lookAt(clamp(nose + 6, -22, 14), 1.8, 0.4);
        },
      },
      // 2. RIGHT CORNER: the same arrival from the other end, doors open at the end
      {
        dur: S2,
        enter() {
          scene = st.scene;
          cam = st.cam;
          a = { stop: false, chime: false, open: false, brake: false };
          st.setDoors(0);
        },
        tick(t, dt) {
          fade = 0;
          stationTick(dt);
          const T = S1 + t;
          const k = trainAt(T);
          st.trainG.position.x = k.x;
          const nose = k.x + TRAIN_FRONT;
          const close = Math.pow(clamp(1 - (cam.position.x - nose - 14) / 140), 1.5);
          const speed = k.u > 0 && k.u < 1 ? (1 - k.u) * (1 - k.u) : 0;
          audio.rumble(close * (0.12 + 0.88 * speed) * 0.55, 120 + 200 * close);
          audio.motor(close * clamp(speed * 2.5), Math.min(30, ARRIVE_V * speed));
          audio.wheels(dt, ARRIVE_V * speed, close);
          if (!a.brake && k.u >= 0.6) { a.brake = true; audio.airRelease(0.07, 3.0); }
          if (!a.open && T >= 12.7) { a.open = true; audio.doorOpen(); }
          if (!a.stop && k.u >= 0.985) { a.stop = true; audio.airRelease(0.22, 1.4); }
          if (!a.chime && T >= 12.6) { a.chime = true; audio.chime(); }
          st.setDoors(smooth((T - 12.7) / 1.3));
          const s = t / S2;
          cam.position.set(157 - 2.0 * s, 3.5 - 0.4 * s, 8.8 - 0.8 * s);
          cam.lookAt(122, 1.8, 0.4);
        },
      },
    // 3. POV: you stand on the platform, look up at the clock, see the train, walk to the door
      {
        dur: 13.0,
        enter() {
          scene = st.scene;
          cam = st.cam;
          c = { pa: false, step: 0.3 };
          audio.motor(0.12, 0); // the parked train hums quietly
          st.trainG.position.x = OFF_STOP;
          st.setDoors(1);
        },
        tick(t, dt) {
          stationTick(dt);
          audio.rumble(0.03, 120);
          if (!c.pa && t >= 2.2) {
            c.pa = true;
            audio.pa();
            setTimeout(() => { if (!ending && !done) announce(ANNOUNCE_TEXT); }, 1100);
          }

          const SX = 2.8, SZ = 6.0;              // where you stand
          const EX = PLAYER_X + 0.3, EZ = 1.45;  // where you end: inside the doorway
          const wk = clamp((t - 6.8) / 4.4);     // walking progress 0..1
          const wp = smooth(wk);
          const px = lerp(SX, EX, wp);
          const pz = lerp(SZ, EZ, wp);

          // stand still and look up at the clock, then turn toward the train
          const look = smooth((t - 4.6) / 1.8);
          const yawClock = 0.95 + Math.sin(t * 0.5) * 0.012;
          const yawTrain = Math.atan2(-(PLAYER_X - px), 2 + pz);
          const yaw = lerp(yawClock, yawTrain, look);
          const pitch = lerp(0.49, -0.03, smooth((t - 4.8) / 2.0));

          const moving = wk > 0.02 && wk < 0.98 ? 1 : 0;
          const bob = moving * Math.sin(t * 11.4) * 0.025;
          const sway = moving * Math.sin(t * 5.7) * 0.008;
          const breathe = Math.sin(t * 1.4) * 0.012;
          cam.position.set(px + sway, 2.6 + breathe + bob, pz);
          cam.rotation.set(pitch, yaw, sway * 0.6);

          if (moving) {
            c.step -= dt;
            if (c.step <= 0) { audio.step(); c.step = 0.55; }
          }

          subEl.style.opacity = (smooth((t - 3.2) / 0.6) * (1 - smooth((t - 7.4) / 0.8))).toFixed(3);
          fade = smooth((t - 11.6) / 1.2);
        },
      },
      // 4. inside: the door closes, the train starts to move
      {
        dur: 5.4,
        enter() {
          scene = tr.scene;
          cam = tr.cam;
          c = { chime: false, hiss: false, shut: false, rel: false, jolt: false };
          audio.hum(false);
          for (let k = 1; k <= 5; k++) { tr.setCar(k, 1, 1); tr.setDoor(k, 1); }
          tr.setSideDoor(1);
          tr.platG.visible = true;
          tr.platG.position.z = PLAT_Z0;
          tr.showLock(false);
        },
        tick(t, dt) {
          fade = Math.max(1 - smooth(t / 0.5), smooth((t - 4.8) / 0.6));
          if (!c.chime && t >= 0.3) { c.chime = true; audio.beeps(); }
          if (!c.hiss && t >= 1.1) { c.hiss = true; audio.hiss(0.2, 0.8); }
          tr.setSideDoor(1 - smooth((t - 1.1) / 0.9));
          if (!c.shut && t >= 2.1) { c.shut = true; audio.doorShut(); }
          if (!c.rel && t >= 2.35) { c.rel = true; audio.airRelease(0.14, 0.9); }
          if (!c.jolt && t >= 2.6) { c.jolt = true; audio.jolt(); }

          const tm = Math.max(0, t - 2.6);
          const acc = 18;
          const tA = TRAIN_SPEED / acc;
          const dist = tm < tA ? 0.5 * acc * tm * tm : 0.5 * acc * tA * tA + TRAIN_SPEED * (tm - tA);
          const v = tm < tA ? acc * tm : TRAIN_SPEED;
          tr.platG.position.z = PLAT_Z0 + dist;
          tr.platG.visible = dist < 45;
          tr.updateOut(dt, v, dist > 28);
                    audio.rumble(0.04 + 0.4 * (v / TRAIN_SPEED), 160 + 120 * (v / TRAIN_SPEED));
          audio.motor(t > 2.5 ? (v < TRAIN_SPEED ? 1 : 0.55) : 0, v);
          audio.wheels(dt, v);
          const sway = smooth(tm / 1.5);
          cam.position.set(-0.3 + Math.sin(t * 1.3) * 0.012 * sway, 1.55 + Math.sin(t * 9) * 0.007 * sway, 0.9);
          cam.rotation.set(-0.03, -Math.PI / 2 + Math.sin(t * 1.1) * 0.004 * sway, Math.sin(t * 0.9) * 0.006 * sway);

          const turn = smooth((t - 0.4) / 2.6);
          cam.position.set(0.2 + Math.sin(t * 1.3) * 0.012 * sway, 1.55 + Math.sin(t * 9) * 0.007 * sway, 3.2);
          cam.rotation.set(-0.03, -0.87 * turn + Math.sin(t * 1.1) * 0.004 * sway, Math.sin(t * 0.9) * 0.006 * sway);
        },
      },
      // 5. DRONE: flies along the outside, engine -> compartments 1,2,3,4 -> ours.
      //    Each compartment flickers and dies as the drone reaches it.
      {
        dur: DRONE_TIME + 2.2,
        enter() {
          scene = ox.scene;
          cam = ox.cam;
          d = { off: [], nextClack: 0 };
          for (let k = 0; k < 7; k++) ox.setCar(k, 1);
          audio.swell(DRONE_TIME + 0.5);
        },
        tick(t, dt) {
          fade = Math.max(1 - smooth(t / 1.0), smooth((t - (DRONE_TIME + 1.3)) / 0.9));
          ox.scroll(dt, TRAIN_SPEED);
          audio.rumble(0.45, 280);
          audio.motor(0.6, TRAIN_SPEED);
          audio.wheels(dt, TRAIN_SPEED);
          const p = clamp((t - 0.7) / DRONE_TIME);
          const m = smooth(p);
          const z = lerp(DRONE_Z0, DRONE_Z1, m);

          for (let k = 0; k < 7; k++) {
            const zOff = ox.carZ[k] - DRONE_LEAD;
            let lamp = 1;
            if (z >= zOff) lamp = 0;
            else if (z >= zOff - 7) lamp = Math.sin((t + k * 0.37) * 55) > 0.1 ? 1 : 0.15; // flicker, then out
            ox.setCar(k, lamp);
            if (z >= zOff && !d.off[k]) {
              d.off[k] = true;
              audio.lightOff(0.35 + 0.13 * k);
              if (k === 0) audio.lockClunk();
            }
          }

          // the drone glides beside the windows, then slows and turns to face our compartment
          const look = lerp(16, 1.5, p * p);
          cam.position.set(lerp(7.5, 5.0, m) + Math.sin(t * 0.9) * 0.1, 2.3 + Math.sin(t * 0.7) * 0.12, z);
          cam.lookAt(1.5, 1.9, z + look);
          cam.rotation.z = Math.sin(t * 0.6) * 0.02;
        },
      },

            // 6. RAILWAY POINTS: a drone comes down from high above, the blades slide to the other side
      {
        dur: POINTS_TIME,
        enter() {
          scene = pt.scene;
          cam = pt.cam;
          g = { clunk: false, shut: false };
          pt.setPoints(0);
          audio.rumble(0.1, 150);
          audio.motor(0, 0);
        },
        tick(t, dt) {
          fade = Math.max(1 - smooth(t / 0.9), smooth((t - (POINTS_TIME - 0.9)) / 0.8));
          pt.tick(dt, t);

          // the blades slide from one side to the other
          const mv = smooth((t - POINTS_MOVE_AT) / POINTS_MOVE_TIME);
          pt.setPoints(mv);
          if (!g.clunk && t >= POINTS_MOVE_AT) { g.clunk = true; audio.lockClunk(); }
          if (!g.shut && t >= POINTS_MOVE_AT + POINTS_MOVE_TIME) { g.shut = true; audio.doorShut(); }
          audio.rumble(0.12 + 0.2 * Math.sin(Math.PI * clamp((t - POINTS_MOVE_AT) / POINTS_MOVE_TIME)), 160);

          // the drone: from high above, down toward the blades, always looking almost straight down
          const k = smooth(clamp(t / (POINTS_TIME - 0.5)));
          const roll = Math.sin(t * 0.7) * 0.05 * (1 - k * 0.6);
          cam.up.set(Math.sin(roll), 0, -Math.cos(roll));
          cam.position.set(lerp(1.5, 0.35, k) + Math.sin(t * 0.9) * 0.06, lerp(26, 3.1, k), lerp(9, -1.0, k));
          cam.lookAt(lerp(0, 0.35, k), 0, lerp(-3, -1.25, k));
        },
      },

      // 7. THE DARKNESS: a very low, close ground shot. Only its smoky lower body and a sword are shown.
      {
        dur: DARK_TIME,
        enter() {
          scene = dk.scene;
          cam = dk.cam;
          h = { scrape: false };
          audio.rumble(0.3, 200);
          audio.dread();
        },
        tick(t, dt) {
          const k = clamp(t / DARK_TIME);
          fade = Math.max(1 - smooth(t / 0.35), smooth((t - (DARK_TIME - 0.3)) / 0.3));
          dk.tick(dt, t, k);
          if (!h.scrape && t >= 0.5) { h.scrape = true; audio.scrape(); }
          const pos = dk.ent.position;
          audio.wheels(dt, TRAIN_SPEED, 0.7);
          cam.position.set(0.1 + Math.sin(t * 0.9) * 0.03, 0.3 + Math.sin(t * 1.7) * 0.006, lerp(2.3, 1.75, smooth(k)));
          cam.lookAt(pos.x * 0.5, 0.75, pos.z);
          cam.rotation.z = Math.sin(t * 0.7) * 0.02;
        },
      },

      // 6. black screen: the text
      {
        dur: 5.6,
        enter() {
          scene = null;
          renderer.clear();
          fade = 1;
          e = { warmed: false, boom: false, pts: false };
          audio.rumble(0, 100);
          audio.motor(0, 0);
        },
        tick(t) {
          fade = 1;
          if (!e.warmed && t > 0.15) {
            e.warmed = true;
            try { if (warm) warm(); } catch (err) { /* compiled on first game frame instead */ }
          }
          if (!e.boom && t > 0.6) { e.boom = true; audio.boom(); }
          if (!e.pts && t > 1.7) { e.pts = true; audio.points(); }
          if (!ending) capEl.style.opacity = (smooth((t - 0.8) / 1.2) * (1 - smooth((t - 4.6) / 0.9))).toFixed(3);
        },
      },
    ];
  }



  function nextShot() {
    shotIdx++;
    shotT = 0;
    if (shotIdx >= shots.length) { finish(); return; }
    shots[shotIdx].enter();
    shots[shotIdx].tick(0, 0);
  }

  function begin() {
    started = true;
        try {
      const w = window.speechSynthesis;
      w.getVoices();
      const u0 = new SpeechSynthesisUtterance(' ');
      u0.volume = 0;
      w.speak(u0);
    } catch (e) { /* ignore */ }
        prevPR = renderer.getPixelRatio();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    titleEl.style.display = 'none';
    try {
      audio = makeAudio();
    } catch (err) {
      audio = new Proxy({}, { get: () => () => {} });
    }
    st = buildStation(mergeGeometries);
    tr = buildTrainScene(mergeGeometries);
    ox = buildOutsideScene(mergeGeometries);
    pt = buildPointsScene(mergeGeometries);
    dk = buildDarknessScene(mergeGeometries);
    renderer.compile(st.scene, st.cam);
    renderer.compile(tr.scene, tr.cam);
    renderer.compile(ox.scene, ox.cam);
    renderer.compile(pt.scene, pt.cam);
    renderer.compile(dk.scene, dk.cam);
    hideUI();
    shots = makeShots();
    audio.hum(true);
    barTop.style.transform = 'none';
    barBot.style.transform = 'none';
    if (SKIP_BUTTON) skipBtn.style.display = 'block';
    document.addEventListener('visibilitychange', onVis);
    nextShot();
  }

  function requestSkip() {
    if (ending || done || !started) return;
    ending = true;
    fadeEl.style.transition = 'opacity .4s ease';
    fadeEl.style.opacity = '1';
    capEl.style.opacity = '0';
    subEl.style.opacity = '0';
    try { window.speechSynthesis.cancel(); } catch (e) {}
    setTimeout(finish, 450);
  }

    function finish() {
    if (done) return;
    done = true;
    try { window.speechSynthesis.cancel(); } catch (e) {}
    active = false;
    showUI();
    capEl.style.opacity = '0';
    barTop.style.transform = 'translateY(-100%)';
    barBot.style.transform = 'translateY(100%)';
    skipBtn.style.display = 'none';
    titleEl.style.display = 'none';
    fadeEl.style.transition = 'opacity 1.3s ease'; // the black cover fades away
    fadeEl.style.opacity = '0';
    grade.fadeOut();
    root.style.pointerEvents = 'none';
    if (audio) audio.end();
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('keydown', onKey);
    setTimeout(() => {
      root.remove();
      grade.remove();
      renderer.setPixelRatio(prevPR);
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      disposeScene(st && st.scene);
      disposeScene(tr && tr.scene);
      disposeScene(ox && ox.scene);
      disposeScene(pt && pt.scene);
      disposeScene(dk && dk.scene);
    }, 1600);
    if (onDone) onDone();
  }

  function update(rawDt) {
    if (!active) return;
    const dt = Math.min(rawDt, 0.05);
    gt += dt;
    grade.tick(rawDt);
    if (!started) return;
    const s = shots[shotIdx];
    if (!ending) shotT += dt;
    s.tick(shotT, dt);
    if (!ending && shotT >= s.dur) {
      nextShot();
      if (!active) return;
    }
    if (scene) {
      fit(cam);
      renderer.render(scene, cam);
    }
    if (!ending) fadeEl.style.opacity = fade.toFixed(3);
  }

    return {
    get active() { return active; },
    update,
    start() { if (!started) begin(); },   // lets the home screen start the opening
  };

}
