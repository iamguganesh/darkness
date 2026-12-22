import { createHunter } from './pursuit.js';
import { carriageSound } from './carriageSound.js';
import { createAmbush } from './ambush.js';
import { createScore } from './score.js';
import { lightCarriage, fitCarriage, addHaze, addTrail, wireLamps, cushion } from './carriage.js?v=8';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { createOpening } from './opening.js?v=7';
import { createDarkness } from './darkness.js?v=6';
import { createResources, phoneDef } from './resources.js';
import { createJourney } from './journey.js';
import { createOutside } from './outside.js?v=5';
import { createEnding } from './ending.js?v=7';
import { createEnding3 } from './ending3.js?v=7';
import { skinHud } from './hud.js';
import { createKills } from './kills.js?v=6';
import { createEnding2 } from './ending2.js?v=7';
import { createGuide } from './guide.js';

// ---------- Device ----------
const isMobile = matchMedia('(pointer: coarse)').matches;

// ---------- Graphics quality: low / medium / high -----F-----
const QUALITY_PRESETS = {
  //          max resolution, antialias, torch glow, lights on neighbour cars, max glass shards, how far cars are drawn
  low:    { ratio: 0.75, aa: false, spill: 0,   neighborLights: false, maxShards: 80,  visDist: 22,   fps30: true  },
  medium: { ratio: 1.25, aa: false, spill: 0.6, neighborLights: false, maxShards: 150, visDist: 28,   fps30: false },
  high:   { ratio: 2,    aa: true,  spill: 1,   neighborLights: true,  maxShards: 300, visDist: 31.5, fps30: false },
};

function detectQuality() {
  try {
    const url = new URLSearchParams(location.search).get('gfx');      // ?gfx=low for testing
    if (QUALITY_PRESETS[url]) return url;
    const saved = localStorage.getItem('gfx');
    if (QUALITY_PRESETS[saved]) return saved;
  } catch (e) { /* storage blocked: use the automatic choice */ }
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory;
  const pixels = innerWidth * innerHeight * Math.min(2, devicePixelRatio) ** 2;
  if (mem <= 2 || cores <= 2 || (isMobile && (cores <= 4 || mem <= 3))) return 'low';
  if (cores <= 4 || mem <= 4 || pixels > 6500000) return 'medium';
  if (isMobile && (cores < 8 || !mem || pixels > 3200000)) return 'medium';
  return 'high';
}

const gfx = detectQuality();
const Q = QUALITY_PRESETS[gfx];
let lagMode = false;   // set by adaptQuality when even the lowest resolution is too slow

// ---------- Train size (meters) ----------
const COMP_LENGTH = 25;
const COMP_WIDTH = 4;
const COMP_HEIGHT = 2.6;
const TRAIN_SPEED = 110/3.6; // m/s, each car is 25 / 15 = 1.7 s behind the one ahead
const SIDES = [-1, 1];

// ---------- Input state ----------
const buttons = { forward: false, back: false, left: false, right: false };
const keys = {};
let playerX = 0.44;
let playerZ = 2.5;
let yaw = 0;
let pitch = 0;
let gameTime = 0; // only advances while the game is running (pauses in hidden tabs)
let trackT = 0;  // the train's own clock: it only moves while the train moves (curves, tunnels, rails and clacks follow it)
let trackDt = 0; // how much of it passed this frame

// ---------- Renderer, scene, camera ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: Q.aa,
  powerPreference: 'high-performance',
});
const MAX_PIXEL_RATIO = Math.min(window.devicePixelRatio, Q.ratio);
const MIN_PIXEL_RATIO = Math.min(MAX_PIXEL_RATIO, gfx === 'low' ? 0.6 : 0.75);
let pixelRatio = MAX_PIXEL_RATIO;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.Fog(0x030609, 3, 18); // far things vanish into darkness

const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 60);
camera.position.set(0, 1.6, 0);
camera.rotation.order = 'YXZ';

// ---------- Lights (the count stays fixed, so no shader recompiles) ----------
const AMBIENT_BASE = 0.6;
const GLOW_BASE = 7.5;
const ambient = new THREE.AmbientLight(0x667788, AMBIENT_BASE);
scene.add(ambient);

const glow = new THREE.PointLight(0x8899aa, GLOW_BASE, 10);
camera.add(glow);

// core beam: narrow, bright, reaches far (this is what hits the far wall)
const TORCH_INTENSITY = 220;
const torch = new THREE.SpotLight(0xfff2d8, 0, 60, 0.16, 0.35, 1.4);
torch.position.set(0.1, -0.1, 0);
torch.target.position.set(0, 0, -1);
camera.add(torch);
camera.add(torch.target);

// spill: wide, dim, short. It softly lights the area around the beam (no hard circle edge)
const SPILL_INTENSITY = 18;
const torchSpill = new THREE.SpotLight(0xffe6c0, 0, 14, 0.7, 1, 2);
torchSpill.position.set(0.1, -0.1, 0);
torchSpill.target.position.set(0, 0, -1);
camera.add(torchSpill);
camera.add(torchSpill.target);
scene.add(camera);

// ---------- Merging helpers: many boxes -> one mesh ----------
const matteMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
const metalMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.4 });
const ceilingMat = new THREE.MeshBasicMaterial({ color: 0xcfe0ff });

// ---------- How bright the compartments and the engine cab get when their lights are on ----------
const BRIGHT_COMPARTMENT = 14; // try 8 (soft) to 25 (very bright)
const BRIGHT_ENGINE = 14;      // the same for the engine cab
const carBrightU = { value: 0 };
const cabBrightU = { value: 0 };

// lets a surface light itself with its own colour, so dark paint turns bright when the lights are on
// (at 0 the material looks exactly as before)
function selfLit(mat, uniform) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBright = uniform;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBright;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uBright;');
  };
}
const lampLevel = { value: 1 };
wireLamps(ceilingMat);
lightCarriage(matteMat, lampLevel, carBrightU);
lightCarriage(metalMat, lampLevel, carBrightU);


// a pane of glass: almost clear, very dark tint, only a faint sheen
function makeGlassTexture() {
  const W = 256;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(10,14,18)'; // dark neutral tint, no glow
  g.fillRect(0, 0, W, H);
  // one very faint diagonal reflection
  const gr = g.createLinearGradient(80, 0, 130, 0);
  gr.addColorStop(0, 'rgba(120,140,160,0)');
  gr.addColorStop(0.5, 'rgba(120,140,160,.18)');
  gr.addColorStop(1, 'rgba(120,140,160,0)');
  g.save();
  g.translate(W / 2, H / 2);
  g.rotate(-0.45);
  g.translate(-W / 2, -H / 2);
  g.fillStyle = gr;
  g.fillRect(80, -200, 50, H + 400);
  g.restore();
  // Condensation gathers along the edges of the windows.
  for (let i = 0; i < 480; i++) {
    const x = Math.random()*W, y = Math.random()*H;
    g.fillStyle = i%5 ? 'rgba(163,196,216,.23)' : 'rgba(185,210,234,.57)';
    g.fillRect(x,y,1,i%7 ? 1.6 : Math.random()*42);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const glassTexture = makeGlassTexture();
const glassMat = new THREE.MeshStandardMaterial({
  map: glassTexture,
  emissiveMap: glassTexture,
  emissive: 0x89a9c0,
  color: 0x30363c,
  transparent: true,
  opacity: 0.24,
  roughness: 1.0,
  metalness: 0.0,
  depthWrite: false,
  side: THREE.DoubleSide,
});



// sliding door = thin frame + glass pane (frame is merged, so it is cheap)
const doorFrameGeo = mergeGeometries([
  new THREE.BoxGeometry(0.07, 2.1, 0.07).translate(-0.315, 0, 0),
  new THREE.BoxGeometry(0.07, 2.1, 0.07).translate(0.315, 0, 0),
  new THREE.BoxGeometry(0.7, 0.1, 0.07).translate(0, 1.0, 0),
  new THREE.BoxGeometry(0.7, 0.3, 0.07).translate(0, -0.9, 0),
]);
const doorGlassGeo = new THREE.PlaneGeometry(0.56, 1.7).translate(0, 0.1, 0);
const panelMat = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.6, metalness: 0.4 });
selfLit(panelMat, carBrightU); // the sliding doors get bright with the rest

const parts = { matte: [], metal: [] };
const lampParts = [];

function tint(geo, color) {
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

function addPart(geo, color, bucket = 'matte') {
  parts[bucket].push(tint(geo, color));
}

function box(w, h, d, color, x, y, z) {
  addPart(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
}

// everything in one compartment goes in this group, so we can copy it
const compartment = new THREE.Group();
scene.add(compartment);

// glass that the hammer can break: each pane is its own mesh with an id
function addBreakable(geo, id) {
  const m = new THREE.Mesh(geo, glassMat);
  m.userData.breakId = id;
  compartment.add(m);
}

// ---------- Compartment layout ----------
const WINDOW_Z = [-10, -8.5, -7, -5.5, -3.5, -1.5, 3.5, 5.5, 7, 8.5, 10];
const WIN_W = 1.0;
const WIN_BOTTOM = 1.2;
const WIN_TOP = 2.0;

const GLASS_BOTTOM = 0.9;
const GLASS_TOP = 2.1;
const GLASS_X0 = 0.8;
const GLASS_X1 = 2.0;

const OPEN_DIST = 0.7;

function buildDoors(end) {
  const z = end * (COMP_LENGTH / 2 - 0.03);
  SIDES.forEach((s) => {
    const panel = new THREE.Group();
        const gl = new THREE.Mesh(doorGlassGeo, glassMat);
    gl.userData.breakId = `door:${end}`;
    panel.add(new THREE.Mesh(doorFrameGeo, panelMat), gl);
    panel.position.set(s * 0.35, 1.05, z);
    panel.userData.slide = { closedX: s * 0.35, dir: s, end };
    compartment.add(panel);
  });
}

function buildSideWall(side) {
  const half = COMP_WIDTH / 2;
  const x = side * (half + 0.05);
  const color = 0x393b3b;

    // wall pieces: ONE full-height door gap (z 0.85..2.15), the rest is wall with windows
  const segs = [[-COMP_LENGTH / 2, 0.85], [2.15, COMP_LENGTH / 2]];
  segs.forEach(([a0, b0]) => {
    const mid = (a0 + b0) / 2;
    box(0.1, WIN_BOTTOM, b0 - a0, color, x, WIN_BOTTOM / 2, mid);
    box(0.1, COMP_HEIGHT - WIN_TOP, b0 - a0, color, x, (WIN_TOP + COMP_HEIGHT) / 2, mid);

    const pillar = (a, b) => {
      if (b - a > 0.001) box(0.1, WIN_TOP - WIN_BOTTOM, b - a, color, x, (WIN_BOTTOM + WIN_TOP) / 2, (a + b) / 2);
    };
        let start = a0;
    WINDOW_Z.forEach((z) => {
      if (z < a0 || z > b0) return;

      // NEW: a dark glass pane in every window hole
      compartment.add(new THREE.Mesh(
        new THREE.PlaneGeometry(WIN_W, WIN_TOP - WIN_BOTTOM)
          .rotateY(Math.PI / 2)
          .translate(side * (half), (WIN_BOTTOM + WIN_TOP) / 2, z),
        glassMat
      ));

      const a = z - WIN_W / 2;
      if (a > start) pillar(start, a);
      start = z + WIN_W / 2;
    });
    pillar(start, b0);
  });

    // wall above the door
  box(0.1, COMP_HEIGHT - 2.1, 1.3, color, x, (2.1 + COMP_HEIGHT) / 2, SIDE_DOOR_Z);
}

function buildEndWall(end) {
  const z = end * (COMP_LENGTH / 2 + 0.05);
  const color = 0x393b3b;
  const W = COMP_WIDTH + 0.2;
  const h = GLASS_TOP - GLASS_BOTTOM;
  const y = (GLASS_TOP + GLASS_BOTTOM) / 2;
  const DOOR_HALF = 0.7;

  box(W, COMP_HEIGHT - GLASS_TOP, 0.1, color, 0, (GLASS_TOP + COMP_HEIGHT) / 2, z);
  box(1.4, 0.1, 0.3, 0x1b1d20, 0, -0.06, z);

  SIDES.forEach((s) => {
    const bw = W / 2 - DOOR_HALF;
    box(bw, GLASS_BOTTOM, 0.1, color, s * (DOOR_HALF + bw / 2), GLASS_BOTTOM / 2, z);
    box(GLASS_X0 - DOOR_HALF, h, 0.1, color, s * (DOOR_HALF + GLASS_X0) / 2, y, z);
    box(W / 2 - GLASS_X1, h, 0.1, color, s * (GLASS_X1 + W / 2) / 2, y, z);

        addBreakable(
      new THREE.PlaneGeometry(GLASS_X1 - GLASS_X0, h).translate(s * (GLASS_X0 + GLASS_X1) / 2, y, z),
      `wall:${end}:${s}`
    );
  });
}

function buildCompartment() {
  const half = COMP_WIDTH / 2;

  box(COMP_WIDTH, 0.1, COMP_LENGTH, 0x24272b, 0, -0.05, 0);
  box(COMP_WIDTH, 0.1, COMP_LENGTH, 0x25282c, 0, COMP_HEIGHT + 0.05, 0);
  buildSideWall(-1);
  buildSideWall(1);
  buildEndWall(-1);
  buildEndWall(1);
  buildDoors(-1);
  buildDoors(1);

    // side doors: ONE per side, two glass leaves that slide (the "doors" button on the dashboard)
  SIDES.forEach((side) => {
    const x = side * (half - 0.03);
    [-1, 1].forEach((dir) => {
      const zc = SIDE_DOOR_Z + dir * 0.325;
      const leaf = new THREE.Group();
      leaf.position.set(x, 1.05, zc);
      leaf.userData.sideSlide = { closedZ: zc, dir };
      leaf.add(new THREE.Mesh(sideLeafFrameGeo, sideLeafMat));
      const gl = new THREE.Mesh(sideLeafGlassGeo, glassMat);
      gl.userData.breakId = `side:${side}:${SIDE_DOOR_Z}`; // the hammer still breaks it
      leaf.add(gl);
      compartment.add(leaf);
    });
  });

  fitCarriage(box, WINDOW_Z, POLES);
  // seats
  const seatZ = [-10, -8.5, -7, -5.5, 5.5, 7, 8.5, 10];
  SIDES.forEach((side) => {
    seatZ.forEach((z) => {
      for (const offset of [-.3,.3]) {
        addPart(cushion(.6,.1,.59,side*1.6,.45,z+offset),0x374966);
        addPart(cushion(.12,.58,.59,side*1.88,.815,z+offset),0x34465d);
      }
      box(.52,.055,1.18,0x596572,side*1.6,.374,z);
      box(.07,.19,1.16,0x151b23,side*1.92,.56,z);
      box(0.5, 0.45, 1.1, 0x15171a, side * 1.6, 0.22, z);
    });
  });

  // poles
  POLES.forEach((z) => {
    addPart(
      new THREE.CylinderGeometry(0.03, 0.03, COMP_HEIGHT, 8).translate(0, COMP_HEIGHT / 2, z),
      0x9aa3ab,
      'metal'
    );
  });

  // handle rails
  [-0.7, 0.7].forEach((x) => {
    addPart(
      new THREE.CylinderGeometry(0.025, 0.025, COMP_LENGTH - 1, 6)
        .rotateX(Math.PI / 2)
        .translate(x, COMP_HEIGHT - 0.15, 0),
      0x9aa3ab,
      'metal'
    );
  });

  // ceiling lamps (these are what flicker)
  [-7.5, -2.5, 2.5, 7.5].forEach((z) => {
    for (const x of [-.084,.084])
      lampParts.push(new THREE.BoxGeometry(.117,.03,1.4).translate(x, COMP_HEIGHT-.02,z));
  });
}

function bakeCompartment() {
  [['matte', matteMat], ['metal', metalMat]].forEach(([bucket, mat]) => {
    compartment.add(new THREE.Mesh(mergeGeometries(parts[bucket]), mat));
    parts[bucket].forEach((g) => g.dispose());
  });
  compartment.add(new THREE.Mesh(mergeGeometries(lampParts), ceilingMat));

}

// ---------- Passenger side doors: ONE per side, two glass leaves that slide open ----------
const SIDE_DOOR_Z = 1.5;      // where the door is on each side wall
const SIDE_OPEN_DIST = 0.65;  // how far each leaf slides
const sideLeafFrameGeo = mergeGeometries([
  new THREE.BoxGeometry(0.05, 0.1, 0.65).translate(0, 1.0, 0),
  new THREE.BoxGeometry(0.05, 0.3, 0.65).translate(0, -0.9, 0),
  new THREE.BoxGeometry(0.05, 2.1, 0.07).translate(0, 0, -0.29),
  new THREE.BoxGeometry(0.05, 2.1, 0.07).translate(0, 0, 0.29),
]);
const sideLeafGlassGeo = new THREE.PlaneGeometry(0.51, 1.7).rotateY(Math.PI / 2).translate(0, 0.1, 0);
const sideLeafMat = new THREE.MeshStandardMaterial({ color: 0x4a525c, roughness: 0.9, metalness: 0 });
selfLit(sideLeafMat, carBrightU);

const POLES = [-10, -5, 0, 5, 10];
const hunter = createHunter(POLES);
buildCompartment();
bakeCompartment();

// ---------- Hanging handles: ONE instanced mesh per car ----------
const HANDLE_Y = COMP_HEIGHT - 0.15;
const HANDLE_DATA = [];
[-0.7, 0.7].forEach((x) => {
  for (let z = -11; z <= 11; z += 1.5) HANDLE_DATA.push({ x, z, phase: z * 0.15 });
});

const handleGeo = mergeGeometries([
  tint(new THREE.BoxGeometry(0.02, 0.3, 0.02).translate(0, -0.15, 0), 0x1d1f22),
  tint(new THREE.TorusGeometry(0.08, 0.012, 6, 12).translate(0, -0.38, 0), 0x9aa3ab),
]);

const dummy = new THREE.Object3D();

function swingHandles(mesh, curve, t) {
  for (let i = 0; i < HANDLE_DATA.length; i++) {
    const d = HANDLE_DATA[i];
    dummy.position.set(d.x, HANDLE_Y, d.z);
    dummy.rotation.set(
      Math.sin(t * 1.7 + d.phase) * 0.02,
      0,
      -curve * 0.22 + Math.sin(t * 1.3 + d.phase) * 0.03
    );
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

function makeHandles() {
  const m = new THREE.InstancedMesh(handleGeo, metalMat, HANDLE_DATA.length);
  m.frustumCulled = false; // handles spread over the whole car
  swingHandles(m, 0, 0);
  return m;
}

// ---------- Sliding doors ----------
function collectDoors(group) {
  const list = [];
  group.traverse((o) => { if (o.userData.slide) list.push(o); });
  return list;
}

function collectGlass(group) {
  const list = [];
  group.traverse((o) => { if (o.userData.breakId) list.push(o); });
  return list;
}

function collectSideDoors(group) {
  const list = [];
  group.traverse((o) => { if (o.userData.sideSlide) list.push(o); });
  return list;
}

function slidePanels(list, end, amount) {
  for (const o of list) {
    const d = o.userData.slide;
    if (d.end === end) o.position.x = d.closedX + d.dir * OPEN_DIST * amount;
  }
}

// ---------- The rest of the train ----------
const CARS_EACH_SIDE = 2;
const MAX_BEND = 0.12;
const VIS_DIST2 = Q.visDist * Q.visDist;
const cars = { '-1': [], '1': [] }; // -1 = ahead of you, 1 = behind you
const TRAIN_CARS = 8;
const START_CAR = 4;     // you start in the 5th car (0 = front of the train)
let carIndex = START_CAR;

// does a car exist i+1 steps ahead (s = -1) or behind (s = 1) you?
const carExists = (s, i) => {
  const n = carIndex + s * (i + 1);
  return n >= 0 && n < TRAIN_CARS;
};
const hasNeighbor = (s) => carExists(s, 0);

SIDES.forEach((s) => {
  for (let i = 0; i < CARS_EACH_SIDE; i++) {
    const car = compartment.clone(); // shares the merged geometry
    car.doors = collectDoors(car);
    car.glass = collectGlass(car);
    car.sideDoors = collectSideDoors(car);
    car.handles = makeHandles();
    car.add(car.handles);
    scene.add(car);
    cars[s].push(car);
  }
});

// your own compartment (added after cloning, so the cars got their own)
const ownDoors = collectDoors(compartment);
const ownGlass = collectGlass(compartment);
const ownSideDoors = collectSideDoors(compartment);
const ownHandles = makeHandles();
compartment.add(ownHandles);

let hasTorch = false; // true while the torch is in your hands (refreshHands keeps it up to date)

// ---------- Driver cabs (the engine) at both ends of the train ----------
const CAB_LEN = 5;
const CAB_BACK = 2.0;   // half width where the cab meets the car
const CAB_FRONT = 1.3;  // half width at the nose
const CAB_JOINT = COMP_LENGTH / 2 + 0.1;      // where the cab starts, from the car centre
const CAB_LIMIT = CAB_JOINT + CAB_LEN - 1.05; // how far you can walk in (stops at the dashboard)
const SEAT_Z = CAB_JOINT + 2.9;
const cabHalfW = (d) => CAB_BACK - (CAB_BACK - CAB_FRONT) * (d / CAB_LEN);

let engineLocked = true; // unlocked with the key, or broken with the hammer // later: set true, and unlock it when the player finds a clue

let rearLocked = true; // the rear engine can only be unlocked with the dashboard button (not with the key or the hammer)

let rearGlassBroken = false;
let rearGlassHits = 0;
const REAR_GLASS_HITS = 5; // hammer hits needed to break the rear windshield

const cabAt = (s) => (s < 0 ? !engineLocked && carIndex === 0 : !rearLocked && carIndex === TRAIN_CARS - 1);
const hasDoorway = (s) => hasNeighbor(s) || cabAt(s);
const canEnterCab = (s) => cabAt(s) && doorOpen[s] > 0.9;

// every button, switch and lever on the dashboard (add your own here later)
// round = push button, switch = rocker, lever = big handle; row 0 is far, row 1 is nearest to you
const CAB_CONTROLS = [
  { id: 'horn',      kind: 'round', x: -1.0, row: 1, color: 0xffcc33, on: false, momentary: true, label: 'Horn' },
  { id: 'headlamp',  kind: 'round', x: -0.7, row: 1, color: 0xfff2cc, on: true,  label: 'Headlamp' },
  { id: 'signal',    kind: 'round', x: 0.8,  row: 1, color: 0x33ff66, on: false, momentary: true, big: true, glow: true, label: 'Pass the signal' },
  { id: 'throttle',  kind: 'lever', x: -0.9, row: 0, color: 0xff7733, on: false, label: 'Speed up' },
  { id: 'slow',      kind: 'lever', x: -0.5, row: 0, color: 0xffcc33, on: false, label: 'Slow down' },
  { id: 'rearunlock', kind: 'round', x: 0.5, row: 1, color: 0xcc66ff, on: false, label: 'Unlock the rear engine' },
  { id: 'power',     kind: 'round', x: -0.4, row: 1, color: 0x66ccff, on: false, label: 'Electricity' },
];

// each game, the round buttons swap places and colours,
// so the purple button is a different job every time
{
  const round = CAB_CONTROLS.filter((c) => c.kind === 'round');
  const xs = shuffle(round.map((c) => c.x));
  const colors = shuffle(round.map((c) => c.color));
  round.forEach((c, i) => {
    c.x = xs[i];
    c.color = colors[i];
  });
}

const controlState = {};
CAB_CONTROLS.forEach((c) => (controlState[c.id] = c.on));
let powerOn = false; // the electricity button: phones, wifi and the torch charger

// ---------- The journey: speed, levers, dead-end countdown, signal (all in js/journey.js) ----------
const journey = createJourney({
  startSpeed: TRAIN_SPEED,
  deadEndSeconds: 143,  // 4 min 48 s at the starting speed (use 20 to test the crash quickly)
  byDistance: false,     // true: faster = less time, slower = more time. false: a plain countdown
  onSaved: () => { signalPassedAt = gameTime; },
  onWarning: (s) => {
    toast(`Dead end in ${s} seconds!`);
    if (audioCtx) horn();
  },
  onCrash: () => {
    shake = 2; // the screen shakes hard, then the black "you died" screen comes 2.4 s later
    thudSound(1);
    crashSound();
    setTimeout(() => thudSound(1), 250);
  },
});

const LEVERS = ['throttle', 'slow'];

// in some games the slow-down lever is faulty: it snaps the first time it is held pulled for a moment
const LEVER_FAIL_CHANCE = 0.2;                            // 2 games in 10
const slowLeverFails = Math.random() < LEVER_FAIL_CHANCE; // decided once, when the game loads
let slowBroken = false;

// ---------- Light switches: the compartment lights and the engine light, only one can be on ----------
let carLightsOn = false;
let engineLightOn = false;
let carMix = 0;    // 0 = compartments dark, 1 = fully lit (it fades smoothly)
let engineMix = 0; // the same for the engine cab

// switches a dashboard control from code (so the other light button pops back out)
function setControl(id, on) {
  for (const h of frontCab.userData.hits) {
    const c = h.userData.control;
    if (c.id !== id) continue;
    c.on = on;
    controlState[id] = on;
    paintControl(c);
  }
}

// mode: 'cars', 'engine' or 'off'
function setLights(mode) {
  carLightsOn = mode === 'cars';
  engineLightOn = mode === 'engine';
  frontCab.userData.lamp.material.color.setHex(engineLightOn ? 0x9fb4c8 : 0x151a20);
}

function updateLights(dt) {
  carMix += ((carLightsOn ? 1 : 0) - carMix) * Math.min(1, dt * 6);
  engineMix += ((engineLightOn ? 1 : 0) - engineMix) * Math.min(1, dt * 6);
  carBrightU.value = carMix * BRIGHT_COMPARTMENT * (1 - blackout);
  cabBrightU.value = engineMix * BRIGHT_ENGINE * (1 - blackout);
}

const cabMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
selfLit(cabMat, cabBrightU); // the engine cab has its own brightness


const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const trackMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });

// ----- the track you see through the windshield (one mesh, updated every frame) -----
const TRACK_STEPS = 28;
const TRACK_STEP = 2.5;
const RAIL_Y = -1.0;

function makeTrack() {
  const n = TRACK_STEPS + 1;
  const pos = new Float32Array(n * 8 * 3); // per node: 4 rail corners + 4 sleeper corners
  const col = new Float32Array(n * 8 * 3);
  const idx = [];
  for (let i = 0; i < n; i++) {
    const fade = Math.pow(1 - i / n, 1.4); // fades into the dark with distance
    for (let v = 0; v < 8; v++) {
      const k = (i * 8 + v) * 3;
      const b = (v < 4 ? 0.6 : 0.3) * fade;
      col[k] = b * 0.9;
      col[k + 1] = b;
      col[k + 2] = b * 1.1;
    }
    const a = i * 8;
    idx.push(a + 4, a + 5, a + 7, a + 4, a + 7, a + 6);
    if (i < n - 1) {
      const b2 = a + 8;
      idx.push(a, a + 1, b2 + 1, a, b2 + 1, b2);
      idx.push(a + 2, a + 3, b2 + 3, a + 2, b2 + 3, b2 + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(pos, 3);
  attr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, trackMat);
  mesh.frustumCulled = false;
  return { mesh, pos, attr, nx: new Float32Array(n), nz: new Float32Array(n), no: new Float32Array(n) };
}

// k = which car this cab belongs to (same numbering as the curves), dir = 1 looking ahead, -1 looking back
function updateTrack(cab, t, dt, k, dir) {
  const tr = cab.userData.track;
  const { pos, nx, nz, no } = tr;
  const n = TRACK_STEPS + 1;
  const tc = t - k * COMP_LENGTH / TRAIN_SPEED;
  const bend = (tm) => curveAt(tm) + DEEP_LOOK * deepShape(tm); // a deep curve bends the track about 2.3 times more
  const base = curveAt(tc); // the deep part is NOT subtracted, so the track stays sharply bent for the whole deep curve

  // the path: each step turns by how much the track bends that far ahead
  let x = 0;
  let z = -CAB_LEN;
  for (let i = 0; i < n; i++) {
      const o = -MAX_BEND * (bend(tc + dir * i * TRACK_STEP / TRAIN_SPEED) - base);
    if (i > 0) {
      x -= Math.sin(o) * TRACK_STEP;
      z -= Math.cos(o) * TRACK_STEP;
    }
    nx[i] = x;
    nz[i] = z;
    no[i] = o;
  }

  // sleepers slide toward you at train speed
  const ph = ((t * TRAIN_SPEED) % TRACK_STEP) / TRACK_STEP;
  const f = dir > 0 ? 1 - ph : ph; // front cab: the sleepers rush toward you. Rear cab: they move away from you
  for (let i = 0; i < n; i++) {
    const b = i * 24;
    const set = (v, px, pz, y = RAIL_Y) => {
      const q = b + v * 3;
      pos[q] = px;
      pos[q + 1] = y;
      pos[q + 2] = pz;
    };
    const sx = Math.cos(no[i]);
    const sz = -Math.sin(no[i]);
    set(0, nx[i] - sx * 0.77, nz[i] - sz * 0.77);
    set(1, nx[i] - sx * 0.69, nz[i] - sz * 0.69);
    set(2, nx[i] + sx * 0.69, nz[i] + sz * 0.69);
    set(3, nx[i] + sx * 0.77, nz[i] + sz * 0.77);
    if (i < n - 1) {
      const cx = nx[i] + (nx[i + 1] - nx[i]) * f;
      const cz = nz[i] + (nz[i + 1] - nz[i]) * f;
      const tx = (nx[i + 1] - nx[i]) / TRACK_STEP;
      const tz = (nz[i + 1] - nz[i]) / TRACK_STEP;
      const px = -tz;
      const pz = tx;
      const y = RAIL_Y - 0.03;
      set(4, cx - px - tx * 0.12, cz - pz - tz * 0.12, y);
      set(5, cx + px - tx * 0.12, cz + pz - tz * 0.12, y);
      set(6, cx - px + tx * 0.12, cz - pz + tz * 0.12, y);
      set(7, cx + px + tx * 0.12, cz + pz + tz * 0.12, y);
    } else {
      for (let v = 4; v < 8; v++) set(v, nx[i], nz[i]);
    }
  }
  tr.attr.needsUpdate = true;

  // a signal light comes toward you now and then and flashes past
    const sg = tr.signal;
  sg.d += (dir > 0 ? -TRAIN_SPEED : TRAIN_SPEED) * dt; // front: the signal comes toward you. Rear: it moves away
  const FAR = TRACK_STEPS * TRACK_STEP - 2;
  if (dir > 0 ? sg.d < -3 : sg.d > FAR) {
    sg.d = dir > 0 ? FAR : -3;
    const r = Math.random();
    sg.lamp.material.color.setHex(r < 0.6 ? 0x33ff66 : r < 0.85 ? 0xffbb22 : 0xff3322);
  }
  const di = Math.max(0, Math.min(TRACK_STEPS - 1, Math.floor(sg.d / TRACK_STEP)));
  const fr = Math.max(0, Math.min(1, sg.d / TRACK_STEP - di));
  sg.lamp.position.set(
    nx[di] + (nx[di + 1] - nx[di]) * fr + 2.4,
    RAIL_Y + 3.4,
    nz[di] + (nz[di + 1] - nz[di]) * fr + (sg.d < 0 ? -sg.d : 0)
  );
}

// ----- the cab itself -----
function makeCab(active) {
  const L = CAB_LEN;
  const cab = new THREE.Group();
  const solid = [];
  const lights = [];
  const wallC = 0x20252b;
  const dashC = 0x15181c;
  const seatC = 0x2c3a52;
  const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  const put = (list, geo, color, x, y, z, ry = 0, rx = 0) => {
    if (rx) geo.rotateX(rx);
    if (ry) geo.rotateY(ry);
    list.push(tint(geo.translate(x, y, z), color));
  };

  // tapered floor and ceiling (the ceiling ends where the windshield leans in)
  const flat = (depth, y) => {
    const sh = new THREE.Shape();
    sh.moveTo(-CAB_BACK, 0);
    sh.lineTo(CAB_BACK, 0);
    sh.lineTo(cabHalfW(depth), depth);
    sh.lineTo(-cabHalfW(depth), depth);
    put(solid, new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), wallC, 0, y, 0);
  };
  flat(L, -0.05);
  flat(L - 0.8, COMP_HEIGHT);

  // angled side walls
  const dW = CAB_BACK - CAB_FRONT + 0.05;
  const slope = Math.atan2(dW, L);
  SIDES.forEach((s) =>
    put(solid, BOX(0.1, COMP_HEIGHT, Math.hypot(dW, L)), wallC,
      s * ((CAB_BACK + CAB_FRONT) / 2 + 0.05), COMP_HEIGHT / 2, -L / 2, s * slope)
  );

  // solid nose panel and the dashboard under the windshield
  put(solid, BOX(CAB_FRONT * 2 + 0.3, 0.95, 0.1), wallC, 0, 0.475, -L);
  put(solid, BOX(CAB_FRONT * 2 - 0.1, 0.95, 0.7), dashC, 0, 0.475, -L + 0.45);

  // two driver seats
  [-0.6, 0.6].forEach((x) => {
    put(solid, BOX(0.5, 0.1, 0.5), seatC, x, 0.5, -L + 2.0);
    put(solid, BOX(0.5, 0.7, 0.1), seatC, x, 0.9, -L + 2.25);
    put(solid, BOX(0.14, 0.45, 0.14), dashC, x, 0.22, -L + 2.0);
  });

  // windshield leaning back at the top, like a locomotive nose
  const dy = COMP_HEIGHT - 0.95;
  const dz = 0.8;
  const glassLen = Math.hypot(dy, dz);
  const tilt = Math.atan2(dz, dy);
  [-CAB_FRONT, 0, CAB_FRONT].forEach((x) =>
    put(solid, BOX(0.06, glassLen, 0.05), wallC, x, 0.95 + dy / 2, -L + dz / 2, 0, tilt)
  );
    const windshield = new THREE.Mesh(
    new THREE.PlaneGeometry(CAB_FRONT * 2, glassLen).rotateX(tilt).translate(0, 0.95 + dy / 2, -L + dz / 2),
    glassMat
  );
  cab.add(windshield);
  cab.userData.windshield = windshield;

  // gauge faces and the row of indicator lights on the dashboard
  [-0.3, 0.3].forEach((x) =>
    put(lights, new THREE.CircleGeometry(0.11, 16).rotateX(-Math.PI / 2), active ? 0xffe9b0 : 0x2a2d31, x, 0.955, -L + 0.28)
  );
  if (active) {
    const led = [0x33ff88, 0xffaa22, 0xff3333, 0x55aaff];
    for (let i = 0; i < 8; i++) put(lights, BOX(0.06, 0.02, 0.06), led[i % 4], -1.05 + i * 0.3, 0.96, -L + 0.75);
  }

  cab.add(new THREE.Mesh(mergeGeometries(solid), cabMat));
  cab.add(new THREE.Mesh(mergeGeometries(lights), lampMat));

  // ceiling lamp (the 'cablight' button switches it)
  const lamp = new THREE.Mesh(
    BOX(0.4, 0.03, 1.0),
    new THREE.MeshBasicMaterial({ color: active ? 0x9fb4c8 : 0x151a20 })
  );
  lamp.position.set(0, COMP_HEIGHT - 0.02, -L / 2);
  cab.add(lamp);
  cab.userData.lamp = lamp;

  // gauge needles
  cab.userData.needles = [];
  [-0.3, 0.3].forEach((x, i) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.965, -L + 0.28);
    const needle = new THREE.Mesh(BOX(0.012, 0.006, 0.09), new THREE.MeshBasicMaterial({ color: active ? 0xff5533 : 0x3a3d42 }));
    needle.position.z = -0.045;
    pivot.add(needle);
    cab.add(pivot);
    cab.userData.needles.push({ pivot, base: i ? 0.3 : -0.5, amp: i ? 0.06 : 0.03, freq: i ? 0.9 : 2.1, revs: i === 0 });
  });

  // buttons, switches and levers (each one is its own mesh, so you can tap it)
  const rowZ = [-L + 0.28, -L + 0.62];
  cab.userData.hits = [];
  CAB_CONTROLS.forEach((def) => {
    const c = { ...def, on: active ? def.on : false };
    const mat = new THREE.MeshBasicMaterial({ color: def.color });
    const pivot = new THREE.Group();
    pivot.position.set(def.x, 0.95, rowZ[def.row]);
    let mesh;
          if (def.kind === 'round') {
      const r = def.big ? 0.12 : 0.08;
      // dark ring around the button, like the housing it sits in
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.35, r * 1.4, 0.03, 20),
        new THREE.MeshBasicMaterial({ color: 0x2c3036 })
      );
      ring.position.y = 0.015;
      pivot.add(ring);
      // the cap you press: a little smaller at the top, sitting above the ring
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r, 0.05, 20), mat);
      mesh.position.y = 0.05;
    } else if (def.kind === 'switch') {
      mesh = new THREE.Mesh(BOX(0.05, 0.14, 0.05), mat);
      mesh.position.y = 0.07;
      c.tilt = 0.45;
    } else {
      mesh = new THREE.Mesh(BOX(0.06, 0.32, 0.06), mat);
      mesh.position.y = 0.16;
      c.tilt = 0.55;
    }
    pivot.add(mesh);
    cab.add(pivot);
    c.mat = mat;
    c.pivot = def.kind === 'round' ? null : pivot;
    c.cap = def.kind === 'round' ? mesh : null; // the part that moves down when pressed
    c.mesh = mesh; // the visible part (the lever can break it)
    paintControl(c);
// an invisible, bigger box around the control, so it is easy to tap
const hw = def.kind === 'switch' ? 0.15 : def.big ? 0.3 : 0.22;
const hit = new THREE.Mesh(BOX(hw, 0.3, hw), new THREE.MeshBasicMaterial({ visible: false }));
hit.position.y = 0.1;
hit.userData.control = c;
pivot.add(hit);
if (active) cab.userData.hits.push(hit);
  });

  // the track ahead, and the signal lamp that flashes past
  const track = makeTrack();
  cab.add(track.mesh);
  const sig = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0x33ff66, fog: false }));
  sig.frustumCulled = false;
    // a mast under the lamp, so it does not float (it reaches the ground 3.5 m below)
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.07, 3.5, 6),
    new THREE.MeshBasicMaterial({ color: 0x3a4652, fog: false })
  );
  mast.position.y = -1.75;
  sig.add(mast);  
  cab.add(sig);
  track.signal = { lamp: sig, d: 22 };
  cab.userData.track = track;

  return cab;
}

const frontCab = makeCab(true);
frontCab.position.z = -CAB_JOINT;
const rearCab = makeCab(false); // the back cab is switched off: dark and not pressable
rearCab.rotation.y = Math.PI;
rearCab.position.z = CAB_JOINT;

// the cab belongs to whichever car is first (or last) in the train
function placeCab(cab, index) {
  let host = null;
  if (carIndex === index) {
    host = compartment;
  } else {
    const side = index < carIndex ? -1 : 1;
    const i = Math.abs(index - carIndex) - 1;
    if (i < CARS_EACH_SIDE) host = cars[side][i];
  }
  if (host) host.add(cab);
  else cab.removeFromParent();
}

function updateCabs() {
  placeCab(frontCab, 0);
  placeCab(rearCab, TRAIN_CARS - 1);
}
updateCabs();
setLights('off'); // both lights start off

// tt = the train's own clock, trackStep = how much of it passed this frame, t / dt = real time
function updateCabView(tt, trackStep, t, dt) {
  const revTarget = 0.35 + 0.65 * Math.min(1, journey.speed / journey.maxSpeed);
  engineRevs += (revTarget - engineRevs) * Math.min(1, dt * 1.5);
  if (carIndex <= 1) {
    updateTrack(frontCab, tt, trackStep, -START_CAR, 1);
    for (const n of frontCab.userData.needles) {
      n.pivot.rotation.y = n.base + (n.revs ? engineRevs * 0.9 : 0) + Math.sin(t * n.freq) * n.amp;
    }
  }
  if (carIndex >= TRAIN_CARS - 2) updateTrack(rearCab, tt, trackStep, TRAIN_CARS - 1 - START_CAR, -1);
}

// ----- pressing the controls -----
function paintControl(c) {
  if (c.broken) return; // a broken lever stays as it is
  c.mat.color.setHex(c.color).multiplyScalar(c.on ? 1 : c.glow ? 0.6 : 0.22);
  if (c.pivot) c.pivot.rotation.x = c.on ? -c.tilt : c.tilt;
  if (c.cap) c.cap.position.y = c.on ? 0.035 : 0.05; // pressed in = lower
}

// what each control does. Your clues will hook in here later.
function onControl(id, on) {
  if (id === 'horn') horn();
  if (id === 'headlamp') trackMat.color.setScalar(on ? 1 : 0.45);

    if (id === 'power') {
    powerOn = on;
    portPowered = on;
    controlSound('lever');
    toast(on ? 'The power is on' : 'The power is off');
    placeWifi();// the wifi signs light up or go dark
  }

  if (id === 'rearunlock') {
    if (rearLocked) {
      rearLocked = false;
      controlSound('lever');
      toast('The rear engine door is unlocked');
    } else {
      toast('The rear engine door is already unlocked');
    }
    setControl('rearunlock', true); // it stays lit once pressed
  }

  if (LEVERS.includes(id)) {
    // only one lever at a time: pushing one puts the others back
    if (on) {
      for (const h of frontCab.userData.hits) {
        const c = h.userData.control;
        if (c.id !== id && LEVERS.includes(c.id) && c.on) {
          c.on = false;
          controlState[c.id] = false;
          paintControl(c);
        }
      }
    }
    journey.setLever(id, on);
    if (id === 'slow' && on && slowLeverFails && !slowBroken) setTimeout(breakSlowLever, 1800);
  }

    if (id === 'signal') {
    const r = journey.passSignal();
    if (r === 'sent') {
      setTimeout(() => thudSound(0.5), 300);
      setTimeout(() => thudSound(0.6), 3500);
    } else if (r === 'already') {
      toast('The signal has already been sent');
    }
  }
}

function pressControl(mesh) {
  const c = mesh.userData.control;
  if (c.broken) { clickSound(); toast('The lever is broken'); return; }
  c.on = !c.on;
  controlState[c.id] = c.on;
  paintControl(c);
  controlSound(c.kind);
  onControl(c.id, c.on);
  if (c.momentary) {
    setTimeout(() => {
      c.on = false;
      controlState[c.id] = false;
      paintControl(c);
    }, 180);
  }
}

// the slow-down lever on the dashboard
function slowControl() {
  for (const h of frontCab.userData.hits) if (h.userData.control.id === 'slow') return h.userData.control;
  return null;
}

// it snaps (only if the player is still holding it pulled)
function breakSlowLever() {
  const c = slowControl();
  if (slowBroken || !c || !c.on) return;
  slowBroken = true;
  c.broken = true;
  c.on = false;
  controlState.slow = false;
  journey.setLever('slow', false);   // the train keeps its speed from now on
  c.pivot.rotation.x = 0;            // the stub stands straight
  c.mesh.scale.y = 0.25;             // a short broken stub
  c.mesh.position.y = 0.04;
  c.mat.color.setHex(0x4a2a2a);      // dull and dead
  shake = 0.35;
  crashSound();
  thudSound(0.7);
  toast('The slow-down lever snaps. The train cannot slow down');
}

const raycaster = new THREE.Raycaster();
raycaster.far = 3.5; // only things within arm's reach
const ndc = new THREE.Vector2();

function pressAt(cx, cy) {
        if (tryClimb() || tryGlass(cx, cy) || tryLight() || tryPickItems(cx, cy) || tryPort() || tryEngineDoor() || tryRearDoor() || tryCall()) return;
    if (isMobile && toggleGrip()) return;
  if (carIndex !== 0) return;
  ndc.set((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = raycaster.intersectObjects(frontCab.userData.hits, false)[0];
  if (hit) pressControl(hit.object);
}

// one light per neighbour car, on PC only (lights are expensive on phones)
const neighborLights = {};
if (Q.neighborLights) {
  SIDES.forEach((s) => {
    const l = new THREE.PointLight(0x9fb4c8, 8, 14);
    scene.add(l);
    neighborLights[s] = l;
  });
}

// ---------- The Darkness (all its code is in js/darkness.js) ----------
const GHOST_TEST = false; // true = it floats 4 m in front of you so you can look at it
const darkness = createDarkness({ test: GHOST_TEST });
darkness.attachTo(GHOST_TEST ? compartment : cars['-1'][0]); // test: your own car. Normal: the car ahead, so it bends with it

// ---------- Track curves: the front of the train hits them first ----------
const CURVE = { firstMin: 10, firstMax: 25, duration: 6, gapMin: 8, gapMax: 35, deepChance: 0.3, deepScale: 1.6 };
const DEEP_LOOK = 6.0; // extra bend, drawn only on the track you see, so a deep curve looks deep
const curveEvents = [];
let nextCurveStart = CURVE.firstMin + Math.random() * (CURVE.firstMax - CURVE.firstMin);
let nextCurveDir = Math.random() < 0.5 ? -1 : 1; 

function ensureCurves(untilTime) {
  while (nextCurveStart < untilTime) {
          curveEvents.push({
      start: nextCurveStart,
      dir: nextCurveDir,
      deep: Math.random() < CURVE.deepChance,
      fall: Math.random() < 0.5, // true = this deep curve knocks you down, false = it throws you sideways
    });
    nextCurveDir = Math.random() < 0.5 ? -1 : 1; // left or right, no pattern
    nextCurveStart += CURVE.duration + CURVE.gapMin + Math.random() * (CURVE.gapMax - CURVE.gapMin);
  }
}

function smoothstep(x) {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
}

function curveAt(time) {
  const ramp = 1.5;
  for (let i = 0; i < curveEvents.length; i++) {
    const e = curveEvents[i];
    const local = time - e.start;
    if (local >= 0 && local <= CURVE.duration) {
      return e.dir * (e.deep ? CURVE.deepScale : 1) * smoothstep(local / ramp) * smoothstep((CURVE.duration - local) / ramp);
    }
  }
  return 0;
}

// only the deep curves (this is what pushes you)
function deepAt(time) {
  for (let i = 0; i < curveEvents.length; i++) {
    const e = curveEvents[i];
    if (!e.deep) continue;
    const local = time - e.start;
    if (local >= 0 && local <= CURVE.duration) {
            deepFallFlag = e.fall;
      return e.dir * smoothstep(local / 1.5) * smoothstep((CURVE.duration - local) / 1.5);
    }
  }
  return 0;
}

// the deep curves alone (no side effects). It is used only to draw how sharply the track ahead bends
function deepShape(time) {
  for (let i = 0; i < curveEvents.length; i++) {
    const e = curveEvents[i];
    if (!e.deep) continue;
    const local = time - e.start;
    if (local >= 0 && local <= CURVE.duration) {
      return e.dir * smoothstep(local / 1.5) * smoothstep((CURVE.duration - local) / 1.5);
    }
  }
  return 0;
}

// a metal squeal about 2 seconds before a deep curve reaches your car
function updateDeepWarning(t) {
  const offset = ((carIndex - START_CAR) * COMP_LENGTH) / TRAIN_SPEED;
  for (const e of curveEvents) {
    if (e.deep && !e.warned && t >= e.start + offset - 2) {
      e.warned = true;
      if (t < e.start + offset + 1) { squeal(); showHoldHint(); }
    }
  }
}

function squeal() {
  if (!audioCtx) return;
  caption('metal squealing', 3);
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(1800, now);
  osc.frequency.linearRampToValueAtTime(2600, now + 2.2);
  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 2200;
  bp.Q.value = 6;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.05, now + 0.8);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
  osc.connect(bp).connect(g).connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 3.5);
}

let curveRaw = 0;    // the exact curve your car feels
let deepRaw = 0; // the deep curve your car feels right now
let deepFallFlag = false; // is the current deep curve the "knocks you down" kind?
let curveAmount = 0; // smoothed, so the camera doesn't jump when you change cars

function updateCurve(t, dt) {
  ensureCurves(t + (START_CAR + CARS_EACH_SIDE) * COMP_LENGTH / TRAIN_SPEED + 1);
  while (curveEvents.length && curveEvents[0].start + CURVE.duration < t - 30) curveEvents.shift();
    const feel = Math.min(1.3, journey.speed / TRAIN_SPEED); // a slow train feels curves less, a stopped one not at all
  curveRaw = curveAt(t - (carIndex - START_CAR) * COMP_LENGTH / TRAIN_SPEED);
  deepRaw = deepAt(t - (carIndex - START_CAR) * COMP_LENGTH / TRAIN_SPEED) * feel;
  curveAmount += (curveRaw * feel - curveAmount) * Math.min(1, dt * 4);
}

function updateTrain(tt, t) {
  const h0 = -MAX_BEND * curveRaw;
  for (const s of SIDES) {
    const list = cars[s];
    let px = 0;
    let pz = 0;
    let prev = 0;
    for (let i = 0; i < list.length; i++) {
      const car = list[i];
      const k = (carIndex - START_CAR) + s * (i + 1);
      const c = curveAt(tt - k * COMP_LENGTH / TRAIN_SPEED);
      const o = -MAX_BEND * c - h0;
      const half = s * COMP_LENGTH / 2;
      px += half * Math.sin(prev) + half * Math.sin(o);
      pz += half * Math.cos(prev) + half * Math.cos(o);
      car.position.set(px, 0, pz);
      car.rotation.y = o;
      prev = o;

      const dx = px - camera.position.x;
      const dz = pz - camera.position.z;
      car.visible = carExists(s, i) && dx * dx + dz * dz < VIS_DIST2;
      if (car.visible) swingHandles(car.handles, c, t);
    }
    const l = neighborLights[s];
    if (l) {
      l.position.set(list[0].position.x, 2.2, list[0].position.z);
      l.intensity = carExists(s, 0) ? 8 * (1 - blackout) : 0; // intensity, not visible, so no shader recompile
    }
  }
}

// ---------- Door opening ----------
const doorOpen = { '-1': 0, '1': 0 };
const wasNear = { '-1': false, '1': false };

function applyDoors() {
  for (const s of SIDES) {
    slidePanels(ownDoors, s, doorOpen[s]);
    slidePanels(cars[s][0].doors, -s, doorOpen[s]);
    slidePanels(cars[s][0].doors, s, 0);
    slidePanels(cars[s][1].doors, -s, 0);
    slidePanels(cars[s][1].doors, s, 0);
  }
}

function updateDoors(dt) {
  for (const s of SIDES) {
    // only opens if there is a car on that side
    const near = hasDoorway(s) && playerZ * s > (wasNear[s] ? 8.5 : 9.5);
    if (near !== wasNear[s]) {
            wasNear[s] = near;
      if (near && hasNeighbor(s)) maybeDoorAmbush(s);
      if (!(doorBroken && carIndex === 0 && s === -1)) doorSound(near); // a broken door makes no hiss
    }
    const target = near ? 1 : 0;
    if (doorOpen[s] !== target) {
      doorOpen[s] += (target - doorOpen[s]) * Math.min(1, dt * 5);
      if (Math.abs(target - doorOpen[s]) < 0.002) doorOpen[s] = target;
      slidePanels(ownDoors, s, doorOpen[s]);
      slidePanels(cars[s][0].doors, -s, doorOpen[s]);
    }
  }
}

// ---------- Passenger side doors: all of them open together ----------
let sideDoorsWanted = false;
let sideOpen = 0; // 0 = closed, 1 = open

function setSideDoors(amount) {
  const set = (list) => {
    for (const o of list) {
      const d = o.userData.sideSlide;
      o.position.z = d.closedZ + d.dir * SIDE_OPEN_DIST * amount;
    }
  };
  set(ownSideDoors);
  for (const s of SIDES) for (const car of cars[s]) set(car.sideDoors);
}

function updateSideDoors(dt) {
  const target = sideDoorsWanted ? 1 : 0;
  if (sideOpen === target) return;
  sideOpen += (target - sideOpen) * Math.min(1, dt * 3);
  if (Math.abs(target - sideOpen) < 0.002) sideOpen = target;
  setSideDoors(sideOpen);
}

// walking up to an open door while the train runs fast
const NO_EXIT_SPEED = 3; // m/s (about 11 km/h): faster than this and you cannot go outside
let exitMsgCool = 0;

// leaving through a broken passenger door is possible, but only when the train is slow
const EXIT_MAX_SPEED = 25 / 3.6;   // 25 km/h, the same limit as climbing out of the rear window

// which side's passenger door is broken in this compartment? (the side of x, or 0)
function brokenDoorSide(x) {
  const s = Math.sign(x);
  const b = brokenGlass[carIndex];
  return s && b && b.has(`side:${s}:${SIDE_DOOR_Z}`) ? s : 0;
}

// the Darkness stands in the doorway of a broken door that has no light near it, and you step back
function blockDoorway(side) {
  if (exitMsgCool > 0 || hunt?.breach || chase.on || fa.phase !== 'idle') return;
  exitMsgCool = 3.5;
  darkness.attachTo(compartment);
  darkness.group.position.set(side * 2.7, 0, SIDE_DOOR_Z);
  darkness.group.rotation.y = -side * Math.PI / 2;      // it faces you
  darkness.setForced(true);
  setTimeout(() => { if (!hunt?.shown && !hunt?.breach && !chase.on && fa.phase === 'idle' && !playerCaught && !kill.on && !ending3.active) darkness.setForced(false); }, 1300);
  huntFlash = 0.4;                                      // a flash of light shows it
  tunnelLight.position.set(side * 5, 2.2, SIDE_DOOR_Z);
  thudSound(0.6);
  toast('The Darkness waits in the doorway. It will not come near a light');
  playerX = side * 0.6;                                 // you step back
}

function updateExitBlock(dt) {
  exitMsgCool -= dt;
  const atDoor = sideOpen > 0.9 && Math.abs(playerZ - SIDE_DOOR_Z) < 0.8 && Math.abs(playerX) > 0.75;
  if (atDoor && journey.speed > NO_EXIT_SPEED && exitMsgCool <= 0) {
    toast('You cannot go outside while the train is moving fast');
    exitMsgCool = 3.5;
  }
  // the train has stopped at the station and the player walks out of an open door: the second ending
  if (atDoor && rescueBraking && journey.speed < 0.3 && !ending2.active) startEnding2(Math.sign(playerX));

  // a door broken with the hammer: the third ending, but only when the train is slow
    // a door broken with the hammer: the third ending, but only when the train is slow AND a lit candle is near the door
  const bs = brokenDoorSide(playerX);
  if (bs && Math.abs(playerZ - SIDE_DOOR_Z) < 0.8 && Math.abs(playerX) > 0.75 && !ending3.active && !playerCaught) {
    if (journey.speed > EXIT_MAX_SPEED) {
      if (exitMsgCool <= 0) {
        toast('The train is too fast. Slow down below 25 km/h to jump out');
        exitMsgCool = 3.5;
      }
    } else if (!candleProtects(bs * 2, SIDE_DOOR_Z, CANDLE_SAFE_R)) {
      blockDoorway(bs);        // no light: it is waiting in the doorway
    }
  }
}

// the broken door can be left only when you press E (or tap): slow train + lit candle near the door
function exitDoorReady() {
  const bs = brokenDoorSide(playerX);
  if (!bs || ending3.active || playerCaught) return 0;
  if (Math.abs(playerZ - SIDE_DOOR_Z) > 0.8 || Math.abs(playerX) < 0.75) return 0;
  if (journey.speed > EXIT_MAX_SPEED) return 0;
  return candleProtects(bs * 2, SIDE_DOOR_Z, CANDLE_SAFE_R) ? bs : 0;
}

function tryExitDoor() {
  const bs = exitDoorReady();
  if (!bs) return false;
  startEnding3(bs);
  return true;
}

// is the point (x, y, z) near the middle of the screen? (minDot: 0.9 = narrow, 0.7 = wide)
const lookDir = new THREE.Vector3();
const lookTo = new THREE.Vector3();
function lookingAt(x, y, z, minDot = 0.9) {
  camera.getWorldDirection(lookDir);
  lookTo.set(x - camera.position.x, y - camera.position.y, z - camera.position.z);
  const d = lookTo.length();
  return d > 0 && lookTo.dot(lookDir) / d > minDot;
}

// the temporary "Jump out" button
const jumpBtn = document.createElement('button');
jumpBtn.textContent = 'Jump out';
jumpBtn.style.cssText =
  'position:fixed;left:50%;bottom:42%;transform:translateX(-50%);z-index:50;padding:12px 26px;border-radius:26px;' +
  'border:1.5px solid rgba(255,255,255,.6);background:rgba(0,0,0,.55);color:#fff;' +
  'font:600 16px system-ui,sans-serif;letter-spacing:.04em;display:none;cursor:pointer;' +
  'touch-action:none;user-select:none;-webkit-tap-highlight-color:transparent';
document.body.appendChild(jumpBtn);
jumpBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  startTrainSound();
  tryExitDoor();
});

// shows only while you look at a broken door that is safe to leave by (slow train + lit candle near it)
function updateJumpButton() {
  const bs = exitDoorReady();
  const show = !!bs && lookingAt(bs * 2, 1.0, SIDE_DOOR_Z, 0.85);
  jumpBtn.style.display = show ? 'block' : 'none';
}

function startEnding2(side) {
  markEnding(2);
  if (audioCtx) audioCtx.suspend();   // the game's sounds stop (the ending will get its own)
  curveEvents.length = 0;             // a straight track, so every car lines up with the platform
  nextCurveStart = Infinity;
  updateCurve(trackT, 0);
  updateTrain(trackT, gameTime);
  journey.hide();                     // the speed and timer text in the top-left
  ending2.start({ musicMuted, side, playerX, playerZ, yaw, pitch });
}

function startEnding3(side) {
  markEnding(3);
  if (audioCtx) audioCtx.suspend();       // the game's sounds stop, the ending will make its own
  hunt = null;                             // the Darkness stops hunting at the door (this is from Step 19)
  darkness.setForced(false);
  curveEvents.length = 0;                  // a straight track
  nextCurveStart = Infinity;
  updateCurve(trackT, 0);
  updateTrain(trackT, gameTime);
  journey.hide();
  ending3.start({ musicMuted, side, playerX, playerZ, yaw, pitch, v0: journey.speed });
}

const canGo = (s) => hasNeighbor(s) && doorOpen[s] > 0.9;

// small label showing which compartment you are in
const hud = document.createElement('div');
hud.style.cssText =
  'position:fixed;top:12px;left:0;right:0;text-align:center;' +
  'color:rgba(255,255,255,.45);font:14px system-ui,sans-serif;pointer-events:none';
document.body.appendChild(hud);
function updateHud() {
  hud.textContent = `Compartment ${carIndex + 1} / ${TRAIN_CARS}`;
}
updateHud();
const guide = createGuide({ isMobile, mirror: hud });   // it hides itself whenever the HUD is hidden (opening, endings)

// ---------- Phones: landscape only ----------
const rotateEl = document.createElement('div');
rotateEl.textContent = 'Please turn your phone sideways to play';
rotateEl.style.cssText =
  'position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;' +
  'background:#000;color:#fff;font:18px system-ui,sans-serif;text-align:center;padding:24px';
document.body.appendChild(rotateEl);

const isPortraitPhone = () => isMobile && window.innerHeight > window.innerWidth;

function checkOrientation() {
  rotateEl.style.display = isPortraitPhone() ? 'flex' : 'none';
}
window.addEventListener('resize', checkOrientation);
window.addEventListener('orientationchange', checkOrientation);
checkOrientation();


// you walked through the door: move into the next car's own frame
function switchCar(s) {
  const car = cars[s][0];
  const o = car.rotation.y;
  const dx = playerX - car.position.x;
  const dz = playerZ - car.position.z;
  const cos = Math.cos(o);
  const sin = Math.sin(o);
  playerX = dx * cos - dz * sin;
  playerZ = dx * sin + dz * cos;
  yaw -= o;
  carIndex += s;
  updateCabs();

  // the door you came through is now behind you, still open
  doorOpen[-s] = doorOpen[s];
  wasNear[-s] = true;
  doorOpen[s] = 0;
  wasNear[s] = false;
  applyDoors();

  updateCurve(trackT, 0); // refresh the curve for the new car
  updateTrain(trackT, gameTime); // reposition the other cars before drawing    // reposition the other cars before drawing
  updateHud();
  placeWifi();
  applyEngineDoorState();
  applyGlassState();
}

// ---------- Tunnel lights: 13 - 3 - 4 - 20 sequence ----------
// the old 13-3-4-20 sequence is now the average of these ranges
const TUNNEL = {
  firstMin: 8, firstMax: 18,       // seconds before the first tunnel
  lightsMin: 3, lightsMax: 6,      // how many lights in one tunnel
  intervalMin: 2, intervalMax: 4,  // seconds between lights
  outsideMin: 12, outsideMax: 30,  // seconds outside before the next tunnel
};
const rand = (a, b) => a + Math.random() * (b - a);
const SWEEP_TIME = 1.0;

const tunnelLight = new THREE.PointLight(0xffcc88, 0, 14);
scene.add(tunnelLight);

let nextSweep = rand(TUNNEL.firstMin, TUNNEL.firstMax);
let lightsLeft = Math.round(rand(TUNNEL.lightsMin, TUNNEL.lightsMax));
let sweepStart = -100;
let sweepActive = false;
let tunnelUntil = 0;
let inTunnel = false;

// a lamp on a post, so it does not float (it flashes past during a tunnel light)
const outsideHeadGeo = new THREE.BoxGeometry(0.3, 0.3, 1.8).translate(0, 5.4, 0);
const outsidePostGeo = new THREE.BoxGeometry(0.2, 6.5, 0.2).translate(0, 2.15, 0);
const outsideHeadMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
const outsidePostMat = new THREE.MeshBasicMaterial({ color: 0x2a3440 });
const outsideLamps = SIDES.map((side) => {
  const lamp = new THREE.Group();
  lamp.add(
    new THREE.Mesh(outsideHeadGeo, outsideHeadMat),
    new THREE.Mesh(outsidePostGeo, outsidePostMat)
  );
  lamp.position.set(side * 9.8, 0, 0);
  lamp.userData.side = side;
  lamp.visible = false;
  scene.add(lamp);
  return lamp;
});

// ---------- The world outside the train (all its code is in js/outside.js) ----------
const outside = createOutside({ scene, mergeGeometries, refSpeed: TRAIN_SPEED, low: gfx === 'low' });

// while you wait for help, the Darkness stands in YOUR compartment, in the aisle, in the direction you are facing.
// It comes closer as the wait goes on (about 11 m at first, 2.2 m at the end).
function placeGhostNearPlayer() {
  const threat = rescueProgress();
  const gap = 11 - 8.8 * threat + (Math.random() - 0.5) * 1.5;
  let dir = Math.cos(yaw) < 0 ? 1 : -1;                              // which end of the car you are facing (+z or -z)
  let z = playerZ + dir * gap;
  if (Math.abs(z) > 11.6) { dir = -dir; z = playerZ + dir * gap; }   // no room that way: it stands at the other end
  z = Math.max(-11.6, Math.min(11.6, z));
  darkness.attachTo(compartment);                                    // into your own compartment
  darkness.group.position.set(0, 0, z);
  darkness.group.rotation.y = dir > 0 ? Math.PI : 0;                 // it faces you
  thudSound(0.2 + 0.3 * threat);                                     // a low thump as the light hits it
}

// Background appearances must never move the actor during a committed attack.
function encounterActive() {
  return huntActive() || chase.on || fa.phase !== 'idle' || stalk.active ||
    dark.phase === 'back' || kill.on || playerCaught;
}

function updateTunnelLights(t) {
  if (t >= nextSweep) {
    sweepStart = t;
    const gap = rand(TUNNEL.intervalMin, TUNNEL.intervalMax); // time until the next light
    tunnelUntil = t + gap + 0.5;

      if (!encounterActive()) {
        darkness.nextLight();                                    // maybe show the shadow, one step closer than last time
        if (rescueOn && !rescueArrived && darkness.shown) placeGhostNearPlayer();
      }

    lightsLeft--;
    if (lightsLeft > 0) {
      nextSweep = t + gap; // another light in the same tunnel
    } else {
      // tunnel over: a random stretch outside, then a new tunnel with a random number of lights
      nextSweep = t + gap + rand(TUNNEL.outsideMin, TUNNEL.outsideMax) * (1 - 0.75 * rescueProgress()); // the lights come more often while you wait for help
      lightsLeft = Math.round(rand(TUNNEL.lightsMin, TUNNEL.lightsMax));
    }
  }
  inTunnel = t < tunnelUntil;

    const p = (t - sweepStart) / SWEEP_TIME;
  const active = p >= 0 && p <= 1;
  darkness.setSweep(active ? p : -1);
  if (active) {
    const z = -14 + p * 28;
    tunnelLight.position.set(0, 2.2, z);
    tunnelLight.intensity = 45 * Math.sin(p * Math.PI);
    const zn = outside.zone();
    const postX = zn === 'tunnel' ? 9.8 : zn === 'bridge' ? 8.2 : 0; // 0 = no visible lamp (the forest)
    for (const l of outsideLamps) {
      l.visible = postX > 0;
      l.position.set(l.userData.side * postX, 0, z);
    }
  } else if (sweepActive) {
    tunnelLight.intensity = 0;
    for (const l of outsideLamps) l.visible = false;
  }
  sweepActive = active;
}

// ---------- Flickering ceiling lights (worse inside tunnels) ----------
const updateHaze = addHaze(compartment, gfx === 'low');
const updateTrail = addTrail(compartment);
let baseLevel = 1;
let nextFlicker = 6;
let flickerEnd = 0;
let flickerDepth = 1;
let failing = 1;

function updateFlicker(t, dt) {
  if (t >= nextFlicker) {
    nextFlicker = t + (inTunnel ? 0.3 + Math.random() * 1.0 : 5 + Math.random() * 9);
    failing = (failing + 1 + Math.floor(Math.random()*3)) % 4;
    flickerEnd = t + .29 + Math.random()*.32;
    flickerDepth = inTunnel ? .06 + Math.random()*.22 : .22 + Math.random()*.28;
  }
  baseLevel += ((inTunnel ? 0.7 : 1) - baseLevel) * Math.min(1, dt * 3);
  const left = flickerEnd-t;
  const dip = left > 0 && (left > .19 || left < .095) ? flickerDepth : 1;
  const voltage = 1 - (1-dip*dip)*(1-carMix);
  const flick = baseLevel * (.94+.06*dip);

  const level = (flick + (1 - flick) * carMix) * (1 - blackout); // lights on: steady, no flicker. Blackout: dark
  lampLevel.value = level * 0.72;
  glassMat.emissiveIntensity = level * 0.75;
  updateHaze(t, level, torchLevel, failing, voltage);
  updateTrail(carIndex === START_CAR, level, torchLevel);
  ceilingMat.color.setRGB((0.62 + 0.38 * carMix) * level, (0.75 + 0.25 * carMix) * level, level);
  const mobileBoost = isMobile ? 1.25 : 1;
  ambient.intensity = AMBIENT_BASE * mobileBoost * (0.4 + 0.6 * level) * (1 - 0.9 * blackout);
  glow.intensity = GLOW_BASE * mobileBoost * (0.4 + 0.6 * level) * (1 - 0.9 * blackout);
}

// ---------- Torch ----------
const torchBtn = document.querySelector('#controls [data-action="torch"]');
let torchOn = false;
let torchJamUntil = 0;           // the torch will not turn on until this game time
const scareLog = [];             // when the last jumpscares happened
let torchLevel = 0;
if (torchBtn) torchBtn.style.display = 'none'; // appears when you pick up the torch



// ---------- Torch battery: 87%, 1% = 4 seconds ----------
const BATTERY_START = 83;
const SECONDS_PER_PERCENT = 4;
const FLICKER_SECONDS = 10; // the torch flickers in the last 10 seconds
let batterySeconds = BATTERY_START * SECONDS_PER_PERCENT; // 348 seconds
let flickerTimer = 0;
let flickerValue = 1;

const batteryEl = document.createElement('div');
batteryEl.style.cssText =
  'position:fixed;top:12px;right:16px;color:rgba(255,255,255,.6);' +
  'font:14px system-ui,sans-serif;pointer-events:none;display:none';
document.body.appendChild(batteryEl);

function toggleTorch() {
  if (!hasTorch || batterySeconds <= 0) return;
  if (gameTime < torchJamUntil) { clickSound(); toast('The torch is dead'); return; }
  torchOn = !torchOn;
  if (torchBtn) torchBtn.classList.toggle('on', torchOn);
  clickSound();
}
function updateTorch(dt, t) {
  // docked in the port: charges only if the port has power (1% every 5 s, up to 100%)
  if (torchDocked && portPowered && batterySeconds < MAX_BATTERY_SECONDS) {
    batterySeconds = Math.min(
      MAX_BATTERY_SECONDS,
      batterySeconds + (dt * SECONDS_PER_PERCENT) / CHARGE_SECONDS_PER_PERCENT
    );
  }

  // the battery only drains while the torch is on
  if (torchOn) {
    batterySeconds = Math.max(0, batterySeconds - dt);
    if (batterySeconds === 0) {
      torchOn = false;
      if (torchBtn) torchBtn.classList.remove('on');
    }
  }

  // last 10 seconds: the light flickers, more and more as it dies
  if (torchOn && batterySeconds <= FLICKER_SECONDS) {
    flickerTimer -= dt;
    if (flickerTimer <= 0) {
      flickerTimer = 0.05 + Math.random() * 0.12;
      const worse = 1 - batterySeconds / FLICKER_SECONDS;
      flickerValue = Math.random() < 0.3 + 0.5 * worse ? 0.05 + Math.random() * 0.3 : 1;
    }
  } else {
    flickerValue = 1;
  }

  torchLevel += ((torchOn ? 1 : 0) - torchLevel) * Math.min(1, dt * 25);

  const beam = torchLevel * flickerValue * (1 + Math.sin(t * 23) * 0.015);
  torch.intensity = TORCH_INTENSITY * beam;
  torchSpill.intensity = lagMode ? 0 : SPILL_INTENSITY * Q.spill * beam;
  scene.fog.far = 18 + 22 * torchLevel + 30 * carMix; // you see farther with the torch, and when the lights are on


  // battery text (shown while you hold the torch, or while it sits in the port)
  batteryEl.style.display = hasTorch || torchDocked ? 'block' : 'none';
  const state = !torchDocked
    ? ''
    : !portPowered ? ' (no power)'
    : batterySeconds >= MAX_BATTERY_SECONDS ? ' (full)'
    : ' (charging)';
  batteryEl.textContent = `Battery ${Math.ceil(batterySeconds / SECONDS_PER_PERCENT)}%${state}`;
  batteryEl.style.color = batterySeconds <= FLICKER_SECONDS ? 'rgba(255,90,90,.9)' : 'rgba(255,255,255,.6)';
}

// ---------- Picking up the torch ----------
const pickupHint = document.createElement('div');
pickupHint.style.cssText =
  'position:fixed;bottom:110px;left:0;right:0;text-align:center;color:rgba(255,255,255,.7);' +
  'font:15px system-ui,sans-serif;pointer-events:none;display:none';
pickupHint.textContent = isMobile ? 'Tap to pick up the torch' : 'Press E to pick up the torch';
document.body.appendChild(pickupHint);

function torchNearby() {
  return (
    !hasTorch &&
    !torchDocked &&
    carIndex === torchCar &&
    Math.hypot(playerX - torchItem.position.x, playerZ - torchItem.position.z) < 1.6
  );
}

function tryPickTorch() {
  if (!torchNearby()) return false;
  torchItem.visible = false;
  giveItem('torch');
  clickSound();
  return true;
}

// ---------- Engine door, key and hammer ----------
const DOOR_HITS = 4; // hammer hits needed to break the engine door

let hasKey = false;
let hasHammer = false;
let doorHits = 0;
let doorBroken = false;
let shake = 0;

// ---------- Items you can pick up (key, hammer, candle, lighter, phones) ----------
// all of them are defined in js/resources.js
const resources = createResources({ compartment, trainCars: TRAIN_CARS, startCar: START_CAR });
const items = resources.list;

// ---------- The candle: lit with the lighter ----------
const CANDLE_WAX_SECONDS = 48;   // how long the flame can burn in total (only while it is lit)
let candleWax = CANDLE_WAX_SECONDS;
// one light, made now and moved around, so the game's lights never change in number (no shader recompile)
const candleLight = new THREE.PointLight(0xffa860, 0, 7, 2);
scene.add(candleLight);
const candleDir = new THREE.Vector3();

// hold the candle and the lighter, then press E (or tap) to light it
function tryLight() {
  if (!holds('candle') || !holds('lighter') || resources.isLit('candle')) return false;
  if (candleWax <= 0) {
    toast('The candle has burned down');
    return true;
  }
  resources.setLit('candle', true);
  clickSound();
  setTimeout(clickSound, 120);
  toast('You light the candle');
  return true;
}

function updateCandle(dt, t) {
  const it = resources.get('candle');
  let on = resources.isLit('candle');
  if (on) {
    candleWax -= dt;
    if (candleWax <= 0) {
      candleWax = 0;
      resources.setLit('candle', false);
      toast('The candle burns out');
      on = false;
    }
  }
  let gain = 1;
  if (on) {
    if (holds('candle')) {                                  // in your hand: the light is just in front of you
      camera.getWorldDirection(candleDir);
      candleLight.position.copy(camera.position).addScaledVector(candleDir, 0.4);
      candleLight.position.y -= 0.25;
    } else if (it && !it.held && it.car === carIndex) {     // on the floor of your compartment: higher and brighter
      candleLight.position.copy(it.group.position);
      candleLight.position.y += 0.5;
      gain = 2.6;
    } else {
      on = false;                                           // it lies in another compartment: no light here
    }
  }
  const flick = 0.85 + 0.1 * Math.sin(t * 14) + 0.05 * Math.sin(t * 23 + 2);
  candleLight.intensity = on ? 4 * gain * flick : 0;
}

// ---------- The candle button: a temporary button in the middle of the screen ----------
// "Light the candle" while you hold both the candle and the lighter. Once it burns: "Place the candle".
const candleBtn = document.createElement('button');
candleBtn.style.cssText =
  'position:fixed;left:50%;bottom:34%;transform:translateX(-50%);z-index:50;padding:12px 26px;border-radius:26px;' +
  'border:1.5px solid rgba(255,200,120,.7);background:rgba(20,12,4,.6);color:#ffe2b0;' +
  'font:600 16px system-ui,sans-serif;letter-spacing:.04em;display:none;cursor:pointer;' +
  'touch-action:none;user-select:none;-webkit-tap-highlight-color:transparent';
document.body.appendChild(candleBtn);
candleBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  startTrainSound();
  if (candleBtn.dataset.act === 'light') tryLight();
  else if (candleBtn.dataset.act === 'place') placeCandle();
});

// the passenger door you are next to (-1 or 1), or 0 if there is none close
function doorSideNearby() {
  const side = Math.abs(playerX) > 0.3 ? Math.sign(playerX) : (-Math.sin(yaw) >= 0 ? 1 : -1);
  return Math.hypot(playerX - side * 2, playerZ - SIDE_DOOR_Z) < 3.5 ? side : 0;
}

// puts the lit candle on the floor: in front of the door if you are at one, otherwise just in front of you
function placeCandle() {
  if (!holds('candle') || !resources.isLit('candle')) return false;
  const side = doorSideNearby();
  consume('candle');
  if (side) {
    resources.putOnFloor('candle', carIndex, side * 0.95, SIDE_DOOR_Z);
    toast('You place the candle in front of the door');
  } else {
    placeOnFloor('candle', ...spotAhead(0));
    toast('You place the candle on the floor');
  }
  clickSound();
  return true;
}

function updateCandleButton() {
  let act = '';
  if (holds('candle') && holds('lighter') && !resources.isLit('candle') && candleWax > 0) act = 'light';
  else if (holds('candle') && resources.isLit('candle')) act = 'place';
  candleBtn.dataset.act = act;
  candleBtn.style.display = act ? 'block' : 'none';
  if (act) candleBtn.textContent = act === 'light' ? 'Light the candle' : 'Place the candle';
}

// ---------- The hunt: a broken passenger door draws the Darkness ----------
const HUNT_X = [9, 6.2, 4.2, 2.7, 1.2]; // how far from the centre line it stands, one stop closer each time (the last is inside)
const HUNT_NEAR = 5;                     // it only comes while you stand within this many metres of the broken door
const HUNT_SHOW = 1.3;                   // seconds it stays in view each time
const CANDLE_SAFE_R = 4.5;               // a lit candle keeps it away from this many metres around the door
let hunt = null;
let huntFlash = 0;
let playerCaught = false;

function startHunt(car, side) {
  if (hunt) return;                      // one broken door is enough
  hunt = { car, side, stage: -1, timer: 2.5, shown: 0, breach: false };
  thudSound(0.4);
}

// true while the hunt is running in the compartment you are in (the tunnel-light ghost waits)
const huntActive = () => !!hunt && hunt.car === carIndex && !playerCaught;

// a lit candle, in your hand or on the floor of this compartment, within r metres of the point (x, z)
function candleProtects(x, z, r) {
  if (!resources.isLit('candle')) return false;
  if (holds('candle')) return Math.hypot(playerX - x, playerZ - z) < r;
  const it = resources.get('candle');
  return !!it && !it.held && it.car === carIndex && Math.hypot(it.group.position.x - x, it.group.position.z - z) < r;
}

// the screen when it catches you
const caughtEl = document.createElement('div');
caughtEl.style.cssText =
  'position:fixed;inset:0;z-index:2000;background:#000;opacity:0;pointer-events:none;display:none;' +
  'flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 24px;' +
  'color:#ddd;font-family:system-ui,sans-serif;transition:opacity 1.2s ease';
caughtEl.innerHTML =
  '<div style="font-size:clamp(20px,5vw,40px);letter-spacing:.3em;text-transform:uppercase;color:#d33">The Darkness found you</div>' +
  '<div style="margin-top:14px;font-size:clamp(13px,2.6vw,18px);opacity:.7">It was waiting at the door.</div>' +
  '<button style="margin-top:34px;padding:10px 26px;border-radius:22px;border:1px solid rgba(255,255,255,.5);' +
  'background:transparent;color:#fff;font-size:15px;cursor:pointer">Try again</button>';
caughtEl.className = 'death-panel';
caughtEl.querySelector('button').addEventListener('click', () => {
  const url = new URL(location.href);
  url.searchParams.set('skip','');
  location.replace(url);
});
document.body.appendChild(caughtEl);

function caught() {
  playerCaught = true;
  dragId = null;
  canvas.style.filter = '';
  stopAnnouncementVoice();
  document.body.classList.add('caught');
}

function finishDeath() {
  caughtEl.style.display = 'flex';
  caughtEl.style.pointerEvents = 'auto';
  requestAnimationFrame(() => {
    caughtEl.style.opacity = '1';
    caughtEl.querySelector('button').focus();
  });
}

function updateHunt(dt) {
  if (huntFlash > 0) {
    huntFlash -= dt;
    tunnelLight.intensity = 38 * Math.max(0, huntFlash / 0.4);
  }
  if (!hunt || playerCaught) return;

  const doorX = hunt.side * 2;
  const inCar = carIndex === hunt.car;
  const near = inCar && Math.hypot(playerX - doorX, playerZ - SIDE_DOOR_Z) < HUNT_NEAR;
  const safe = inCar && candleProtects(doorX, SIDE_DOOR_Z, CANDLE_SAFE_R);

  // it only comes while you stand near the broken door, and it keeps away from a lit candle
  if (!near || safe) {
    if (hunt.breach) {
      hunt.breach = false;
      hunt.timer = 3;
      hunt.stage = 1;
      warnEl.style.display = 'none';
      endStalker();
    }
    if (hunt.shown > 0) { hunt.shown = 0; darkness.setForced(false); }
    if (safe) {
      hunt.stage = -1;                           // when the candle dies, it starts again from far away
      hunt.timer = Math.max(hunt.timer, 2.5);
    }
    return;
  }

  if (chase.on || fa.phase !== 'idle' || kill.on) return;
  if (hunt.breach) {
    hunt.timer -= dt;
    const distance = pursue(dt, 3.3, hunt.timer > 0 ? 1.1 : 0);
    if (hunt.timer <= 0 && distance < 1.05) {
      warnEl.style.display = 'none';
      startKill(['guillotine', 'impale', 'lunge']);
    }
    return;
  }
  if (hunt.shown > 0) {
    hunt.shown -= dt;
    if (hunt.shown <= 0) darkness.setForced(false);
    return;
  }
  // It advances faster while the opening is out of sight.
  hunt.timer -= dt * (lookingAt(doorX, 1.35, SIDE_DOOR_Z, .68) ? .74 : 1.14);
  if (hunt.timer > 0) return;

  // it appears again, one stop closer
  hunt.stage++;
  hunt.timer = (3.2 + Math.random() * 2.2) * (1 - 0.4 * rescueProgress());
  darkness.attachTo(compartment);
  darkness.group.position.set(hunt.side * HUNT_X[hunt.stage], 0, SIDE_DOOR_Z + (Math.random() - 0.5) * 0.5);
  darkness.group.rotation.y = -hunt.side * Math.PI / 2;   // it faces the door
  darkness.setForced(true);
  hunt.shown = HUNT_SHOW;
  huntFlash = 0.4;                                        // a flash of light shows it
  tunnelLight.position.set(hunt.side * 5, 2.2, SIDE_DOOR_Z);
  thudSound(0.3 + 0.1 * hunt.stage);
  if (hunt.stage >= HUNT_X.length - 1) {
    hunt.breach = true;
    hunt.timer = 1.65;
    hunt.shown = 0;
    hunter.begin(playerX, playerZ);
    warnEl.textContent = 'Get away from the door!';
    warnEl.style.display = 'block';
    swordClang(.55);
  }
}

// ---------- The stalker: the Darkness shows up in front, behind, left or right of you ----------
const STALK_TEST = false;   // true = it shows up every 4 seconds so you can test. Set false later
const STALK_SHOW = 1.4;    // seconds it stays in view
const stalk = { active: false, shown: 0, timer: 6 };

function showStalker(side) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);   // where you look
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);    // your right hand
  const v = { front: [fx, fz], back: [-fx, -fz], right: [rx, rz], left: [-rx, -rz] }[side];
  const far = side === 'front' || side === 'back';
  const dist = far ? 6 : 1.7;
  const xMax = far ? 1.0 : 1.7;
  const x = Math.max(-xMax, Math.min(xMax, playerX + v[0] * dist));
  const z = Math.max(-11.6, Math.min(11.6, playerZ + v[1] * dist));

  darkness.attachTo(compartment);
  darkness.group.position.set(x, 0, z);
  darkness.group.rotation.y = Math.atan2(playerX - x, playerZ - z);   // it faces you
  darkness.setForced(true);
  tunnelLight.position.set(x, 2.2, z);
  huntFlash = 0.4;                 // a flash of light shows it
  thudSound(0.3);
  swordScrape(0.6, 0.12);
  stalk.active = true;
  stalk.shown = STALK_SHOW;
}

function endStalker() {
  ambush.stop();
  darkness.resetPose();
  stalk.active = false;
  darkness.setForced(false);
  darkness.group.rotation.y = 0;
  darkness.group.position.x = 0.35;
  if (!rescueOn || rescueArrived) darkness.attachTo(cars['-1'][0]);   // back to its normal place
}

function updateStalker(dt) {
  updateWatch(dt);
  updateChase(dt);
  if (chase.on || fa.phase !== 'idle' || kill.on || dark.phase !== 'idle') return;
  if (playerCaught || huntActive()) {
    if (stalk.active) endStalker();
    return;
  }
  if (stalk.active) {
    ambush.update(dt,playerX,playerZ);
    stalk.shown -= dt;
    if (stalk.shown <= 0) endStalker();
    return;
  }
  stalk.timer -= dt;
  if (stalk.timer < 1.8 && stalk.timer > 0) silence(2.6);   // the train goes quiet just before it shows up
  if (stalk.timer > 0) return;
  stalk.timer = STALK_TEST ? 4 : (14 + Math.random() * 14) * (1 - 0.7 * rescueProgress());
  if (torchOn) jumpscare();   // torch on: it is scared, it only gives a jumpscare
  else showStalker(['front', 'back', 'left', 'right'][Math.floor(Math.random() * 4)]);
}

// ---------- Jumpscare: with the torch on, it pops up in front of you and vanishes ----------
function jumpSound() {
  if (!audioCtx || !hissBuffer) return;
  caption('sudden screech', 1.5);
  const now = audioCtx.currentTime;

  // 1. a deep sub-bass hit that you feel in your chest
  const sub = audioCtx.createOscillator();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(90, now);
  sub.frequency.exponentialRampToValueAtTime(30, now + 0.5);
  const sg = audioCtx.createGain();
  sg.gain.setValueAtTime(0.0001, now);
  sg.gain.exponentialRampToValueAtTime(0.34, now + 0.015);
  sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
  sub.connect(sg).connect(audioCtx.destination);
  sub.start(now);
  sub.stop(now + 0.75);

  // 2. a dissonant screech: three clashing saws, shaking fast, sweeping upward
  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 3;
  bp.frequency.setValueAtTime(600, now);
  bp.frequency.exponentialRampToValueAtTime(3200, now + 0.35);
  const og = audioCtx.createGain();
  og.gain.setValueAtTime(0.0001, now);
  og.gain.exponentialRampToValueAtTime(0.105, now + 0.02);
  og.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
  bp.connect(og).connect(audioCtx.destination);

  const lfo = audioCtx.createOscillator();   // the shaking (vibrato)
  lfo.frequency.value = 38;
  const lfoAmt = audioCtx.createGain();
  lfoAmt.gain.value = 30;
  lfo.connect(lfoAmt);
  lfo.start(now);
  lfo.stop(now + 0.95);

  [1, 1.06, 1.414].forEach((m) => {
    const osc = audioCtx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300 * m, now);
    osc.frequency.exponentialRampToValueAtTime(900 * m, now + 0.3);
    lfoAmt.connect(osc.frequency);
    osc.connect(bp);
    osc.start(now);
    osc.stop(now + 0.95);
  });

  // 3. a burst of noise that fades slowly, like a tail
  const src = audioCtx.createBufferSource();
  src.buffer = hissBuffer;
  const hp = audioCtx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1200;
  const ng = audioCtx.createGain();
  ng.gain.setValueAtTime(0.21, now);
  ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
  src.connect(hp).connect(ng).connect(audioCtx.destination);
  src.start(now);
  src.stop(now + 0.65);

  thudSound(1);
  swordClang(0.7);
}

const SCARE_WINDOW = 90;   // seconds
const SCARE_LIMIT = 3;     // after this many scares in that time, it changes

function jumpscare() {
  const recent = scareLog.filter((ts) => gameTime - ts < SCARE_WINDOW).length;
  if (recent >= SCARE_LIMIT) { escalatedScare(); return; }   // they are getting used to it

  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);                    // where you look
  const x = Math.max(-1.0, Math.min(1.0, playerX + fx * 3));
  const z = Math.max(-11.6, Math.min(11.6, playerZ + fz * 3));
  const d = Math.hypot(x - playerX, z - playerZ);
  if (d < 2.3 || d > 3.6) { stalk.timer = 1.5; return; }             // no room in front of you: try again soon

  scareLog.push(gameTime);
  darkness.attachTo(compartment);
  darkness.group.position.set(x, 0, z);
  darkness.group.rotation.y = Math.atan2(playerX - x, playerZ - z); // it faces you
  darkness.setForced(true);
  stalk.active = true;
  stalk.shown = ambush.start(playerX,playerZ,x-playerX,z-playerZ,d);
}

const veil = document.createElement('div');
veil.className = 'ambush-veil';
document.body.appendChild(veil);
const ambush = createAmbush(darkness, {
  inhale(side) { silence(1.2); breathSound(.65*side,.105); },
  strike(x,z) {
    tunnelLight.position.set(x,2.1,z);
    huntFlash = .18;
    jumpSound();
  },
  veil(v) { veil.style.opacity = String(v); },
});

// the player got used to the jumpscare: the torch dies, then it really comes for them
function escalatedScare() {
  scareLog.length = 0;                                  // the cycle starts again after this
  stalk.timer = 20 + Math.random() * 10;
  torchOn = false;
  if (torchBtn) torchBtn.classList.remove('on');
  torchJamUntil = gameTime + 2.0;                       // the torch comes back quickly, so you can fight back
  silence(3.5);
  lightsOutSound();
  shake = 0.25;
  setTimeout(() => {
    if (playerCaught || chase.on || fa.phase !== 'idle' || kill.on) return;
    laughSound(Math.random() < 0.5 ? -0.7 : 0.7, 0.28);
    // from behind, or from a side (side attacks start closer, because the aisle is narrow)
    if (Math.random() < 0.5) startChase(0, 0.85);
    else startChase(Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2, 0.35);
  }, 1300);
}

// ---------- Warning: you walk one way without looking around ----------
const WARN_STEP = 1.5;    // time to react after the final warning
const SPAWN_DISTANCE = 7;
const chase = { turnBias: 0, on: false, stage: 0, timer: 0, car: 0, elapsed: 0, beat: 0, unseen: 0, yawRef: 0, lastX: 0, lastZ: 0, cool: 0, need: 10 };

const warnEl = document.createElement('div');
warnEl.style.cssText =
  'position:fixed;top:120px;left:0;right:0;text-align:center;color:#e33;pointer-events:none;display:none;' +
  'font:700 clamp(22px,5vw,38px) system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;text-shadow:0 0 12px #000';
document.body.appendChild(warnEl);

// counts how long you walk without turning your view
function updateWatch(dt) {
  const noise = hunter.listen(dt);
  if (kill.on || dark.phase !== 'idle' || win.on || stalk.active || chase.on || playerCaught || huntActive() || fa.phase !== 'idle') return;
  if (chase.cool > 0) { chase.cool -= dt; chase.lastX = playerX; chase.lastZ = playerZ; return; }
  const moved = Math.hypot(playerX - chase.lastX, playerZ - chase.lastZ);
  chase.lastX = playerX;
  chase.lastZ = playerZ;
  if (moved > 1) { chase.unseen = 0; return; }                   // you changed compartment
  const turn = Math.atan2(Math.sin(yaw-chase.yawRef),Math.cos(yaw-chase.yawRef));
  if (Math.abs(turn) > 1) {
    chase.turnBias = .55*chase.turnBias + .45*Math.sign(turn);
    chase.unseen = 0;
    chase.yawRef = yaw;
  }
  if (moved > dt*.8 || rescueOn) chase.unseen += dt * (1 + .55*noise);
  else chase.unseen = Math.max(0, chase.unseen + dt*(1.7*noise-.8));
  if (anyLight()) { chase.unseen = 0; return; }
  if (chase.unseen >= chase.need * (1 - 0.5 * rescueProgress())) {
    // Favour the shoulder the player checks less often.
    startChase(.65*chase.turnBias + rand(-.16,.16));
  }
}

// angle: 0 = behind you, Math.PI = in front, Math.PI/2 = your right, -Math.PI/2 = your left
function startChase(angle = 0, scale = 1) {
  if (kill.on || playerCaught || huntActive() || dark.phase !== 'idle' ||
      stalk.active || win.on || fa.phase !== 'idle' || ending.active || ending2.active || ending3.active) return;
  chase.on = true;
  chase.stage = 0;
  chase.timer = 0;
  chase.car = carIndex;
  chase.elapsed = 0;
  chase.beat = rand(1.42,1.72);
  hunter.begin(playerX, playerZ);
  const d = SPAWN_DISTANCE * scale;
  let x = Math.max(-1, Math.min(1, playerX + Math.sin(yaw+angle)*d));
  let z = Math.max(-11.6, Math.min(11.6, playerZ + Math.cos(yaw+angle)*d));
  if (Math.hypot(x-playerX,z-playerZ) < 1.45) {
    // A wall is behind the player. Approach from the open side instead.
    x = playerX > 0 ? -.92 : .92;
    z = playerZ + (playerZ > 0 ? -1.8 : 1.8);
  }
  darkness.attachTo(compartment);
  darkness.group.position.set(x,0,z);
  darkness.setForced(true);
}

// One moving actor for all attacks. Its posture and sword sounds follow actual speed.
let nextGlide = 0;
function pursue(dt, pace, standOff = 0) {
  const g = darkness.group.position;
  const speed = hunter.move(g, playerX, playerZ, dt, pace, standOff);
  const dx = playerX-g.x, dz = playerZ-g.z;
  const distance = Math.hypot(dx,dz);
  const effort = Math.min(1,speed/5);
  const reach = Math.max(0,1-distance/3);
  darkness.group.rotation.y = Math.atan2(dx,dz);
  darkness.setPose({lean: .24*effort, flare: 1+effort+reach,
    armX: [-.12-reach*1.23, -.12-effort*.5], shake: .008*reach});
  if (speed > .55 && gameTime >= nextGlide) {
    nextGlide = gameTime + .62 - effort*.35;
    floatSound(Math.max(.13,.82-distance*.084), (-dx*Math.cos(yaw)+dz*Math.sin(yaw))/Math.max(1,distance));
  }
  return distance;
}

function updateChase(dt) {
  if (!chase.on || playerCaught) return;
  const g = darkness.group.position;
  if (carIndex !== chase.car || huntActive() || anyLight()) {
    repelChase(g.x,g.z);
    return;
  }
  chase.elapsed += dt;
  chase.timer -= dt;
  if (chase.stage < 3 && chase.timer <= 0) {
    chase.stage++;
    chase.timer = chase.stage === 3 ? WARN_STEP : chase.beat;
    warnEl.textContent = 'Darkness approaching' + '!'.repeat(chase.stage);
    warnEl.style.display = 'block';
    thudSound(.2 + .15*chase.stage);
    swordScrape(.7, .08 + .07*chase.stage);
    if (chase.stage === 3) swordClang(.5);
    tunnelLight.position.set(g.x, 2.2, g.z);
    huntFlash = .3;
  }
  const strike = chase.stage === 3 && chase.timer <= 0;
  const gap = chase.stage === 1 ? 3.8 : chase.stage === 2 ? 2.1 : 1.25;
  const distance = pursue(dt, 1.2+chase.stage*1.5, strike ? 0 : gap);
  if (lookingAt(g.x,1.45,g.z,.7) || chase.elapsed > 7) repelChase(g.x,g.z);
  else if (strike && distance < .98) failChase();
}

// ---------- Holding a pole: it may come from any side, so you must look around ----------
const GRIP_CHANCE_DARK = 0.5;     // no light in hand: chance each check
const GRIP_CHANCE_TORCH = 0.07;   // torch on (or a lit candle in hand): much rarer
const GRIP_CHECK_MIN = 4;         // seconds of holding between checks
const GRIP_CHECK_MAX = 10;
const GRIP_SIDE_SCALE = 0.35;     // side attacks start closer (the aisle is narrow)
const grip = { timer: rand(GRIP_CHECK_MIN, GRIP_CHECK_MAX) };

function updateGripWatch(dt) {
  const busy = chase.on || playerCaught || kill.on || huntActive() || fa.phase !== 'idle' ||
    dark.phase !== 'idle' || stalk.active || win.on ||
    ending.active || ending2.active || ending3.active;
  if (!gripActive || busy || chase.cool > 0) {
    if (!gripActive) grip.timer = rand(GRIP_CHECK_MIN, GRIP_CHECK_MAX);   // let go: the timer starts over
    return;
  }

  grip.timer -= dt;
  if (grip.timer > 0) return;
  grip.timer = rand(GRIP_CHECK_MIN, GRIP_CHECK_MAX);

  const lit = torchOn || (holds('candle') && resources.isLit('candle'));
  const chance = (lit ? GRIP_CHANCE_TORCH : GRIP_CHANCE_DARK) * (1 + 0.5 * rescueProgress());
  if (Math.random() > chance) return;

  // pick a side that has room (0 = behind, PI = front, PI/2 = right, -PI/2 = left)
  const sides = [[0, 1], [Math.PI, 1], [Math.PI / 2, GRIP_SIDE_SCALE], [-Math.PI / 2, GRIP_SIDE_SCALE]]
    .filter(([a, s]) => Math.abs(playerZ + Math.cos(yaw + a) * SPAWN_DISTANCE * s) <= 11.6);
  if (!sides.length) return;
  const [angle, scale] = sides[Math.floor(Math.random() * sides.length)];
  startChase(angle, scale);
}

function repelChase(gx, gz) {
  chase.on = false;
  chase.unseen = 0;
  chase.yawRef = yaw;
  chase.cool = 6;                       // it leaves you alone for a while
  chase.need = rand(6, 15);
  warnEl.style.display = 'none';
  tunnelLight.position.set(gx, 2.2, gz);
  huntFlash = 0.4;
  thudSound(0.5);
  swordClang(0.6);
  endStalker();
  toast('The Darkness backs away');
}

function failChase() {
  chase.on = false;
  warnEl.style.display = 'none';
  startKill(['lunge', 'guillotine', 'swallow', 'loom']);
}


const killEl = document.createElement('div');
killEl.style.cssText = 'position:fixed;inset:0;z-index:1500;background:radial-gradient(ellipse,#65141122,#720408 80%);opacity:0;pointer-events:none';
document.body.appendChild(killEl);

// a fast whoosh, then a hit
function swordSlash(vol = 0.5) {
  if (!audioCtx || !hissBuffer) return;
  const now = audioCtx.currentTime;
  const src = audioCtx.createBufferSource();
  src.buffer = hissBuffer;
  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(700, now);
  bp.frequency.exponentialRampToValueAtTime(4500, now + 0.18);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(vol, now + 0.06);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
  src.connect(bp).connect(g).connect(audioCtx.destination);
  src.start(now);
  src.stop(now + 0.3);
  setTimeout(() => thudSound(vol * 0.9), 120);
}

// ---------- Your footsteps on the metal floor ----------
let stepDist = 0;
let stepFoot = false;

function footstep(run = false) {
  hunter.hear(run ? .14 : .055);
  if (!audioCtx || !hissBuffer) return;
  const now = audioCtx.currentTime;
  stepFoot = !stepFoot;
  const vol = run ? 0.12 : 0.055;
  const out = audioCtx.createStereoPanner();
  out.pan.value = stepFoot ? 0.15 : -0.15;
  out.connect(audioCtx.destination);

  const osc = audioCtx.createOscillator();         // the dull thud of a shoe
  osc.type = 'sine';
  osc.frequency.setValueAtTime(95 + Math.random() * 25, now);
  osc.frequency.exponentialRampToValueAtTime(50, now + 0.08);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(vol, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
  osc.connect(g).connect(out);
  osc.start(now);
  osc.stop(now + 0.12);

  const src = audioCtx.createBufferSource();       // the tap on the metal
  src.buffer = hissBuffer;
  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1;
  bp.frequency.value = 900 + Math.random() * 500;
  const ng = audioCtx.createGain();
  ng.gain.setValueAtTime(vol * 0.9, now);
  ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
  src.connect(bp).connect(ng).connect(out);
  src.start(now);
  src.stop(now + 0.08);
}

const kill = { on: false, flash: 0 };

// two screen layers for the death: the edges close in (void), then everything goes black
const killVoidEl = document.createElement('div');
killVoidEl.style.cssText =
  'position:fixed;inset:0;z-index:1480;pointer-events:none;opacity:0;--c:90%;' +
  'background:radial-gradient(ellipse at center, rgba(0,0,0,0) var(--c), #000 calc(var(--c) + 25%))';
const killBlackEl = document.createElement('div');
killBlackEl.style.cssText = 'position:fixed;inset:0;z-index:1490;pointer-events:none;opacity:0;background:#000';
for (const layer of [killEl,killVoidEl,killBlackEl]) layer.classList.add('death-layer');
document.body.append(killVoidEl, killBlackEl);

const kills = createKills({
  darkness,
  getPlayer: () => ({ x: playerX, z: playerZ, yaw, pitch }),
  setView: (y, p) => { yaw = y; pitch = p; },
  hooks: {
    caught,
    finished: finishDeath,
    deathText: (s) => { caughtEl.children[1].textContent = s; },
    slash: swordSlash,
    clang: swordClang,
    scrape: swordScrape,
    thud: thudSound,
    whisper: whisperSound,
    breath: breathSound,
    silence,
    shake: (v) => { shake = Math.max(shake, v); },
    flash: (v) => { kill.flash = Math.max(kill.flash, v); },
    light: (x, z) => { tunnelLight.position.set(x, 2.2, z); huntFlash = 0.4; },
    screen: (close, black) => {
      killVoidEl.style.setProperty('--c', (90 - 115 * close).toFixed(1) + '%');
      killVoidEl.style.opacity = close > 0.001 ? '1' : '0';
      killBlackEl.style.opacity = String(black);
    },
  },
});

// starts a kill. kinds = the list it may choose from: 'lunge', 'loom', 'guillotine', 'impale', 'swallow'
function startKill(kinds) {
  if (playerCaught || journey.state === 'crashed') return;
  warnEl.style.display = 'none';
  ambush.stop();
  darkness.resetPose();
  stalk.active = false;
  darkness.attachTo(compartment);
  const g = darkness.group.position;
  const dx = g.x - playerX;
  const dz = g.z - playerZ;
  const len = Math.hypot(dx, dz) || 1;
  kill.on = true;
  kills.start(kinds, dx / len, dz / len, len);
}

// Freeze the survival clock and input while the attack plays. The train,
// monster and camera still advance together, even on a slow device.
function renderDeath(dt) {
  if (!kills.active) return;
  gameTime += dt;
  trackDt = dt * journey.speed / TRAIN_SPEED;
  trackT += trackDt;
  outside.update(trackDt,dt);
  kills.update(dt);
  kill.on = kills.active;
  killEl.style.opacity = String(Math.max(0,kill.flash));
  kill.flash = Math.max(0,kill.flash-dt*2.7);
  huntFlash = Math.max(0,huntFlash-dt);
  tunnelLight.intensity = 9*huntFlash;
  darkness.update(gameTime);
  camera.position.set(playerX,1.6+kills.cam.dy,playerZ);
  shake = Math.max(0,shake-dt*5);
  const impulse = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : shake*.023;
  camera.rotation.set(pitch+kills.cam.pitch+impulse*Math.sin(gameTime*57),yaw,
    kills.cam.roll+impulse*Math.sin(gameTime*42),'YXZ');
  soundDuck = Math.max(.035,soundDuck-dt*3);
  updateSound(gameTime,trackT);
  renderer.render(scene,camera);
}

// ---------- Ghost sounds: its swords hit the metal poles and scrape along the car ----------
const poleHit = POLES.map(() => false);
let scrapeCool = 0;

function updateGhostSounds(dt) {
  const g = darkness.group;
  if (!g.visible || g.parent !== compartment) { poleHit.fill(false); return; }

  const dist = Math.hypot(g.position.x - playerX, g.position.z - playerZ);
  const vol = Math.max(0.15, Math.min(1, 1.1 - dist / 9));          // louder when it is closer

  // a clang each time it passes a pole
  for (let i = 0; i < POLES.length; i++) {
    const near = Math.abs(g.position.x) < 0.6 && Math.abs(g.position.z - POLES[i]) < 0.5;
    if (near && !poleHit[i]) {
      swordClang(vol * 0.7);
      swordScrape(0.4, vol * 0.2);
    }
    poleHit[i] = near;
  }

  // a thin scrape every second or so while it is coming for you
  scrapeCool -= dt;
  if (chase.on && scrapeCool <= 0) {
    scrapeCool = 1.1 + Math.random() * 0.6;
    swordScrape(0.5, vol * 0.12);
  }
}

// ---------- Ambient scares: silence, whispers, breathing, knocks ----------
function silence(sec) { duckUntil = Math.max(duckUntil, gameTime + sec); }

function pannedOut(pan) {
  const p = audioCtx.createStereoPanner();
  p.pan.value = pan;
  p.connect(audioCtx.destination);
  return p;
}

function whisperSound(pan, vol = 0.12) {
  if (!audioCtx || !hissBuffer) return;
  caption('whispers');
  const now = audioCtx.currentTime;
  const out = pannedOut(pan);

  // a faint echo, so the whisper sounds like it is in a big empty space
  const echo = audioCtx.createDelay();
  echo.delayTime.value = 0.17;
  const fb = audioCtx.createGain();
  fb.gain.value = 0.35;
  const wet = audioCtx.createGain();
  wet.gain.value = 0.5;
  echo.connect(fb).connect(echo);
  echo.connect(wet).connect(out);

  const bus = audioCtx.createGain();
  bus.connect(out);
  bus.connect(echo);

  // two filter pitches per "vowel", like a mouth shape
  const vowels = [[700, 1200], [400, 2000], [300, 800], [550, 1800]];
  const n = 4 + Math.floor(Math.random() * 3);
  let at = 0;
  for (let i = 0; i < n; i++) {
    const len = 0.18 + Math.random() * 0.25;
    const [f1, f2] = vowels[Math.floor(Math.random() * vowels.length)];

    const src = audioCtx.createBufferSource();
    src.buffer = hissBuffer;
    const env = audioCtx.createGain();
    env.gain.setValueAtTime(0.0001, now + at);
    env.gain.exponentialRampToValueAtTime(vol * 4, now + at + len * 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, now + at + len);
    src.connect(env);

    [[f1, 1], [f2, 0.6]].forEach(([f, level]) => {
      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 8;
      bp.frequency.setValueAtTime(f, now + at);
      bp.frequency.linearRampToValueAtTime(f * (0.8 + Math.random() * 0.4), now + at + len); // the mouth moves
      const g = audioCtx.createGain();
      g.gain.value = level;
      env.connect(bp).connect(g).connect(bus);
    });

    src.start(now + at, Math.random() * 0.5, len + 0.05);
    src.stop(now + at + len + 0.05);
    at += len + 0.04 + Math.random() * 0.15;
  }
}

function breathSound(pan, vol = 0.18) {
  if (!audioCtx || !hissBuffer) return;
  caption('heavy breathing', 4);
  const now = audioCtx.currentTime;
  const out = pannedOut(pan);

  // one half of a breath: filtered noise that sweeps from f0 to f1, with a rattle in it
  const phase = (at, len, f0, f1, level) => {
    const src = audioCtx.createBufferSource();
    src.buffer = hissBuffer;
    src.loop = true;

    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(f0, now + at);
    bp.frequency.linearRampToValueAtTime(f1, now + at + len);

    // the rattle: the volume shakes quickly, like phlegm in a throat
    const rasp = audioCtx.createGain();
    rasp.gain.value = 0.7;
    const lfo = audioCtx.createOscillator();
    lfo.frequency.value = 24 + Math.random() * 10;
    const lfoAmt = audioCtx.createGain();
    lfoAmt.gain.value = 0.3;
    lfo.connect(lfoAmt).connect(rasp.gain);
    lfo.start(now + at);
    lfo.stop(now + at + len + 0.1);

    const env = audioCtx.createGain();
    env.gain.setValueAtTime(0.0001, now + at);
    env.gain.exponentialRampToValueAtTime(level, now + at + len * 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, now + at + len);

    src.connect(bp).connect(rasp).connect(env).connect(out);
    src.start(now + at, Math.random() * 0.5);
    src.stop(now + at + len + 0.1);
  };

  let at = 0;
  for (let i = 0; i < 3; i++) {
    const inLen = 0.8 + Math.random() * 0.3;
    const outLen = 1.1 + Math.random() * 0.4;
    phase(at, inLen, 450, 1100, vol * 1.6);               // inhale: gets sharper
    at += inLen + 0.15 + Math.random() * 0.2;             // a short pause
    phase(at, outLen, 800, 300, vol * 1.3);               // exhale: slow and low
    at += outLen + 0.3 + Math.random() * 0.5;             // uneven, so it does not feel like a machine
  }
}

function knockSound(pan, vol = 0.5) {
  if (!audioCtx || !hissBuffer) return;
  caption('slow knocking', 2.5);
  const now = audioCtx.currentTime;
  const out = pannedOut(pan);

  // a little room echo, so the knock sounds like it is inside the empty train
  const echo = audioCtx.createDelay();
  echo.delayTime.value = 0.11;
  const fb = audioCtx.createGain();
  fb.gain.value = 0.3;
  const wet = audioCtx.createGain();
  wet.gain.value = 0.4;
  echo.connect(fb).connect(echo);
  echo.connect(wet).connect(out);
  const bus = audioCtx.createGain();
  bus.connect(out);
  bus.connect(echo);

  const times = [0, 0.42 + Math.random() * 0.12, 1.05 + Math.random() * 0.2]; // slow, deliberate
  times.forEach((at, k) => {
    const level = vol * (k === 2 ? 1.15 : 0.85 + Math.random() * 0.25);       // the last one hits hardest

    // 1. the body of the hit: a short low thump
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now + at);
    osc.frequency.exponentialRampToValueAtTime(60, now + at + 0.1);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(level * 0.8, now + at);
    g.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.15);
    osc.connect(g).connect(bus);
    osc.start(now + at);
    osc.stop(now + at + 0.18);

    // 2. the sharp "tock" of the knuckle
    const src = audioCtx.createBufferSource();
    src.buffer = hissBuffer;
    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.5;
    bp.frequency.value = 1400 + Math.random() * 400;
    const ng = audioCtx.createGain();
    ng.gain.setValueAtTime(level * 0.9, now + at);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.05);
    src.connect(bp).connect(ng).connect(bus);
    src.start(now + at, Math.random() * 0.5);
    src.stop(now + at + 0.07);

    // 3. the metal ring: uneven overtones that fade out slowly
    const base = 210 + Math.random() * 60;
    [1, 2.4, 4.1].forEach((m, i) => {
      const r = audioCtx.createOscillator();
      r.type = 'sine';
      r.frequency.value = base * m;
      const rg = audioCtx.createGain();
      rg.gain.setValueAtTime(level * 0.12 / (i + 1), now + at);
      rg.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.5 / (i + 1) + 0.15);
      r.connect(rg).connect(bus);
      r.start(now + at);
      r.stop(now + at + 0.7);
    });
  });
}
// the Darkness has no mouth: its "laugh" is its swords ringing together in a mocking rhythm, over a hollow breath
function laughSound(pan = 0, vol = 0.2) {
  if (!audioCtx || !hissBuffer) return;
  caption('hollow laughter, swords ringing', 3);
  const now = audioCtx.currentTime;
  const out = pannedOut(pan);
  const n = 6 + Math.floor(Math.random() * 3);
  silence(n * 0.25 + 1.2);                         // the train goes quiet so you hear it

  // a cold echo, so the laugh fills the empty car
  const echo = audioCtx.createDelay();
  echo.delayTime.value = 0.2;
  const fb = audioCtx.createGain();
  fb.gain.value = 0.38;
  const wet = audioCtx.createGain();
  wet.gain.value = 0.5;
  echo.connect(fb).connect(echo);
  echo.connect(wet).connect(out);
  const bus = audioCtx.createGain();
  bus.connect(out);
  bus.connect(echo);

  let at = 0;
  const base = 140 + Math.random() * 30;           // the pitch of the hollow voice
  for (let i = 0; i < n; i++) {
    const len = 0.16 + Math.random() * 0.07;
    const f = base * (1 - i * 0.05);               // each "ha" a little lower, like a sinking laugh
    const t0 = now + at;

    // 1. the hollow voice: a buzzing tone that slides down, shaped like an "ah"
    const env = audioCtx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(vol * 1.2, t0 + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    env.connect(bus);
    [[700, 1], [1100, 0.6]].forEach(([ff, level]) => {
      const bp = audioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 5;
      bp.frequency.value = ff;
      const g = audioCtx.createGain();
      g.gain.value = level;
      bp.connect(g).connect(env);
      [1, 1.01].forEach((d) => {                   // two slightly different tones, so it sounds rough
        const osc = audioCtx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f * 1.15 * d, t0);
        osc.frequency.exponentialRampToValueAtTime(f * 0.8 * d, t0 + len);
        osc.connect(bp);
        osc.start(t0);
        osc.stop(t0 + len + 0.05);
      });
    });

    // 2. the puff of breath at the start of each "ha"
    const br = audioCtx.createBufferSource();
    br.buffer = hissBuffer;
    const bb = audioCtx.createBiquadFilter();
    bb.type = 'bandpass';
    bb.Q.value = 1;
    bb.frequency.value = 1500;
    const bg = audioCtx.createGain();
    bg.gain.setValueAtTime(vol * 0.5, t0);
    bg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
    br.connect(bb).connect(bg).connect(bus);
    br.start(t0, Math.random() * 0.5, 0.12);
    br.stop(t0 + 0.12);

    // 3. a sword ring under it, with uneven metal overtones
    const ring = base * 4 * (1 - i * 0.04);
    [1, 2.76, 5.4].forEach((m, k) => {
      const r = audioCtx.createOscillator();
      r.type = 'sine';
      r.frequency.value = ring * m;
      const rg = audioCtx.createGain();
      rg.gain.setValueAtTime((vol * 0.25) / (k + 1), t0);
      rg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45 / (k + 1) + 0.1);
      r.connect(rg).connect(bus);
      r.start(t0);
      r.stop(t0 + 0.6);
    });

    at += len + 0.05 + Math.random() * 0.1;        // uneven timing, so it feels alive
  }
}

function updateAmbience(dt) {
  const target = gameTime < duckUntil ? 0.04 : 1;
  soundDuck += (target - soundDuck) * Math.min(1, dt * (target < soundDuck ? 8 : 1.5));   // falls fast, returns slowly
  if (!audioCtx || playerCaught || ending.active) return;
  ambTimer -= dt;
  if (ambTimer > 0) return;
  ambTimer = (16 + Math.random() * 24) * (1 - 0.6 * rescueProgress());
  const side = Math.random() < 0.5 ? -1 : 1;
  const r = Math.random();
  if (r < 0.4) whisperSound(side * (0.5 + Math.random() * 0.5));
  else if (r < 0.7) breathSound(side * 0.6);
  else knockSound(side);
}

// ---------- Sound captions: short text for important sounds ----------
let captionsOn = true;
try { if (localStorage.getItem('captions') === 'off') captionsOn = false; } catch (e) { /* storage blocked: captions stay on */ }

const capEl = document.createElement('div');
capEl.style.cssText =
  'position:fixed;bottom:36px;left:0;right:0;text-align:center;color:rgba(255,255,255,.8);pointer-events:none;display:none;' +
  'font:italic 15px system-ui,sans-serif;letter-spacing:.05em;line-height:1.5;text-shadow:0 0 6px #000';
document.body.appendChild(capEl);

const capLines = [];   // { text, left } the lines on screen, at most 2

function caption(text, seconds = 2.2) {
  if (!captionsOn) return;
  const same = capLines.find((l) => l.text === text);
  if (same) { same.left = seconds; return; }   // the same sound again: just keep it longer
  capLines.push({ text, left: seconds });
  if (capLines.length > 2) capLines.shift();   // the oldest line goes first
}

function updateCaptions(dt) {
  if (caughtEl.style.display === 'flex') capLines.length = 0;   // the death screen is showing: no captions
  for (let i = capLines.length - 1; i >= 0; i--) {
    capLines[i].left -= dt;
    if (capLines[i].left <= 0) capLines.splice(i, 1);
  }
  capEl.innerHTML = capLines.map((l) => `[${l.text}]`).join('<br>');
  capEl.style.display = capLines.length ? 'block' : 'none';
  ccBtn.style.display = isMobile ? 'block' : 'none';   // phones only
}

function toggleCaptions() {
  captionsOn = !captionsOn;
  try { localStorage.setItem('captions', captionsOn ? 'on' : 'off'); } catch (e) { /* storage blocked: it only lasts this game */ }
  if (!captionsOn) capLines.length = 0;
  paintCcBtn();
  toast(captionsOn ? 'Captions on' : 'Captions off');
  clickSound();
}

// the "CC" button (phones only): tap to turn captions on or off
const ccBtn = document.createElement('button');
ccBtn.textContent = 'CC';
ccBtn.style.cssText =
  'position:fixed;top:104px;right:12px;z-index:50;width:38px;height:30px;border-radius:8px;display:none;' +
  'border:1.5px solid rgba(255,255,255,.5);background:rgba(0,0,0,.4);color:#fff;' +
  'font:700 12px system-ui,sans-serif;letter-spacing:.04em;cursor:pointer;padding:0;' +
  'touch-action:none;user-select:none;-webkit-tap-highlight-color:transparent';
document.body.appendChild(ccBtn);
ccBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  startTrainSound();
  toggleCaptions();
});

function paintCcBtn() {
  ccBtn.style.opacity = captionsOn ? '1' : '0.4';
}
paintCcBtn();

// ---------- Broken station speaker: announcements while you wait for help ----------
const ANNOUNCEMENTS = [
  'Attention passengers. Emergency services have been informed.',
  'Please remain calm. Stay inside the train.',
  'Please stay away from the doors.',
  'Check both ends of the carriage.',
  'Do not turn off your torch.',
  'Passengers are reminded not to look behind them.',
  'There is someone in your compartment.',
];
let annTimer = 6;
let annUsed = -1;
let annSpoke = false;

const annEl = document.createElement('div');
annEl.style.cssText =
  'position:fixed;bottom:80px;left:0;right:0;text-align:center;color:rgba(255,255,255,.55);pointer-events:none;' +
  'font:italic 15px system-ui,sans-serif;letter-spacing:.06em;display:none;text-shadow:0 0 6px #000';
document.body.appendChild(annEl);

function chimeSound() {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  [[659, 0], [523, 0.45]].forEach(([f, at]) => {          // a two-note station chime
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = f;
    g.gain.setValueAtTime(0.0001, now + at);
    g.gain.exponentialRampToValueAtTime(0.12, now + at + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.9);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(now + at);
    osc.stop(now + at + 1);
  });
}

// bursts of speaker static
function crackleSound(seconds = 3, vol = 0.07) {
  if (!audioCtx || !hissBuffer) return;
  const now = audioCtx.currentTime;
  for (let t = 0; t < seconds; t += 0.12 + Math.random() * 0.25) {
    const len = 0.03 + Math.random() * 0.08;
    const src = audioCtx.createBufferSource();
    src.buffer = hissBuffer;
    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.5;
    bp.frequency.value = 1200 + Math.random() * 2500;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(vol * (0.4 + Math.random() * 0.6), now + t);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t + len);
    src.connect(bp).connect(g).connect(audioCtx.destination);
    src.start(now + t);
    src.stop(now + t + len + 0.02);
  }
}

const annAudio = ANNOUNCEMENTS.map((_, i) => {
  const a = new Audio(`audio/ann${i}.wav`);
  a.preload = 'auto';
  a.volume = 0.9;
  return a;
});

function speakFallback(text) {
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.pitch = 0.1;
  u.rate = 0.6;
  u.volume = 0.8;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

function stopAnnouncementVoice() {
  for (const a of annAudio) { a.pause(); a.currentTime = 0; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

function announce(text) {
  chimeSound();
  crackleSound(3.5);
  annEl.textContent = '\u201C' + text + '\u201D';
  annEl.style.display = 'block';
  setTimeout(() => { annEl.style.display = 'none'; }, 5200);
  setTimeout(() => {
    if (playerCaught) return;
    stopAnnouncementVoice();
    const a = annAudio[ANNOUNCEMENTS.indexOf(text)];
    annSpoke = true;
    if (!a) { speakFallback(text); return; }
    a.play().catch(() => speakFallback(text));   // if the file is missing, the old voice is used
  }, 1100);
}

function updateAnnouncements(dt) {
  const hide = playerCaught || ending.active || ending2.active || ending3.active;
  if (hide) {
    annEl.style.display = 'none';
    if (annSpoke) { stopAnnouncementVoice(); annSpoke = false; }
    return;
  }
  if (!rescueOn || rescueArrived || rescueBraking) return;
  annTimer -= dt;
  if (annTimer > 0) return;
  annTimer = (12 + Math.random() * 9) * (1 - 0.4 * rescueProgress());
  // calm lines first, creepy lines near the end
  let i = Math.floor(rescueProgress() * ANNOUNCEMENTS.length + Math.random() * 1.6);
  i = Math.min(ANNOUNCEMENTS.length - 1, i);
  if (i === annUsed) i = Math.max(0, i - 1);
  annUsed = i;
  announce(ANNOUNCEMENTS[i]);
}

// ---------- Blackout: the lights die, and it is closer when they come back ----------
let blackout = 0;                         // 0 = lights normal, 1 = pitch dark
const dark = { phase: 'idle', t: 0, len: 3, timer: 35, stage: -1 };
const DARK_DIST = [9, 7, 5.5, 4, 3, 2.2]; // how far in front of you it stands, closer each time

function lightsOutSound() {
  if (!audioCtx || !hissBuffer) return;
  caption('power failing', 2);
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();          // a power-down whine
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(140, now);
  osc.frequency.exponentialRampToValueAtTime(28, now + 0.9);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.14, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 400;
  osc.connect(lp).connect(g).connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 1.05);
  setTimeout(() => thudSound(0.6), 850);            // the thunk as it goes dark
}

function lightsOnSound() {
  if (!audioCtx || !hissBuffer) return;
  const now = audioCtx.currentTime;
  const src = audioCtx.createBufferSource();        // an electric zap
  src.buffer = hissBuffer;
  const hp = audioCtx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 2000;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.3, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
  src.connect(hp).connect(g).connect(audioCtx.destination);
  src.start(now);
  src.stop(now + 0.3);
  const osc = audioCtx.createOscillator();          // a short mains buzz
  osc.type = 'square';
  osc.frequency.value = 100;
  const og = audioCtx.createGain();
  og.gain.setValueAtTime(0.08, now);
  og.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
  osc.connect(og).connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.4);
}

function blackoutAbort() {
  if (dark.phase === 'back') endStalker();
  dark.phase = 'idle';
  blackout = 0;
  dark.timer = 20 + Math.random() * 15;
}

function updateBlackout(dt) {
  const interrupted = fa.phase !== 'idle' || playerCaught || chase.on || kill.on || huntActive() ||
    ending.active || ending2.active || ending3.active;

  if (dark.phase === 'idle') {
    blackout = 0;
    if (interrupted || stalk.active) return;
    dark.timer -= dt;
    if (dark.timer > 0) return;
    dark.phase = 'dying';
    dark.t = 0;
    lightsOutSound();
    silence(4.5);
    return;
  }

  if (interrupted) { blackoutAbort(); return; }
  stalk.timer = Math.max(stalk.timer, 3);          // no random appearance during a blackout
  dark.t += dt;

  if (dark.phase === 'dying') {                    // the lights stutter and fail
    const p = Math.min(1, dark.t / 0.8);
    blackout = Math.random() < 0.3 + 0.7 * p ? 1 : 0.1;
    if (dark.t >= 0.8) { dark.phase = 'dark'; dark.t = 0; dark.len = 2.2 + Math.random() * 1.8; }
    return;
  }

  if (dark.phase === 'dark') {                     // pitch dark
    blackout = 1;
    if (dark.t < dark.len) return;
    // the lights come back: it stands in front of you
    const maxStage = 3 + Math.round(2 * rescueProgress());
    dark.stage = Math.min(maxStage, dark.stage + 1);
    let dist = DARK_DIST[dark.stage];
    if (torchOn) dist = Math.max(dist, 7);         // scared of the torch: it stays far away
    let dir = Math.cos(yaw) < 0 ? 1 : -1;
    let z = playerZ + dir * dist;
    if (Math.abs(z) > 11.6) { dir = -dir; z = playerZ + dir * dist; }
    z = Math.max(-11.6, Math.min(11.6, z));
    darkness.attachTo(compartment);
    darkness.group.position.set(0, 0, z);
    darkness.group.rotation.y = Math.atan2(playerX, playerZ - z);
    darkness.setForced(true);
    stalk.active = true;
    stalk.shown = 99;                              // the blackout decides when it vanishes
    tunnelLight.position.set(0, 2.2, z);
    huntFlash = 0.4;
    lightsOnSound();
    thudSound(0.5);
    dark.phase = 'back';
    dark.t = 0;
    return;
  }

  if (dark.phase === 'back') {                     // the lights flicker on, it is standing there
    blackout = dark.t < 0.3 ? (Math.random() < 0.5 ? 0 : 0.8) : 0;
    if (dark.t >= 1.0) {
      endStalker();
      dark.phase = 'idle';
      dark.timer = (30 + Math.random() * 30) * (1 - 0.5 * rescueProgress());
    }
  }
}

function makeWindowFigureTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d');

  // faint cold mist behind it, so the black shape can be read against the dark glass
  const mist = g.createRadialGradient(128, 120, 10, 128, 120, 128);
  mist.addColorStop(0, 'rgba(120,140,160,0.28)');
  mist.addColorStop(0.6, 'rgba(80,95,110,0.10)');
  mist.addColorStop(1, 'rgba(80,95,110,0)');
  g.fillStyle = mist;
  g.fillRect(0, 0, S, S);

  // the silhouette: tall hood, narrow stretched head, drooping shoulders, pure black
  g.shadowColor = 'rgba(150,170,190,0.55)';   // thin pale edge light, like a rim in the fog
  g.shadowBlur = 10;
  g.fillStyle = '#000';
  g.beginPath();
  g.moveTo(128, 6);                                   // peak of the hood
  g.bezierCurveTo(158, 30, 166, 70, 160, 104);        // right side of the head
  g.bezierCurveTo(158, 124, 176, 132, 214, 150);      // right shoulder
  g.bezierCurveTo(236, 170, 244, 220, 250, 256);      // right robe
  g.lineTo(6, 256);
  g.bezierCurveTo(12, 220, 20, 170, 42, 150);         // left robe and shoulder
  g.bezierCurveTo(80, 132, 98, 124, 96, 104);
  g.bezierCurveTo(90, 70, 98, 30, 128, 6);            // left side of the head
  g.closePath();
  g.fill();

  // torn, hanging smoke strands along the edges and the bottom
  g.shadowBlur = 0;
  g.strokeStyle = 'rgba(0,0,0,0.9)';
  g.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = 20 + Math.random() * 216;
    const y = 150 + Math.random() * 90;
    g.lineWidth = 2 + Math.random() * 5;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + (Math.random() - 0.5) * 30, y + 20, x + (Math.random() - 0.5) * 24, y + 40 + Math.random() * 30);
    g.stroke();
  }

  // the face: a deep void, slightly paler hood-edge around it so it looks hollow
  g.fillStyle = 'rgba(70,82,95,0.35)';
  g.beginPath();
  g.ellipse(128, 82, 26, 40, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#000';
  g.beginPath();
  g.ellipse(128, 84, 21, 35, 0, 0, Math.PI * 2);
  g.fill();

  // the bottom dissolves into the dark (no hard cut)
  g.globalCompositeOperation = 'destination-out';
  const fade = g.createLinearGradient(0, 170, 0, 256);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,0.95)');
  g.fillStyle = fade;
  g.fillRect(0, 170, S, 86);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const winMat = new THREE.MeshBasicMaterial({
  map: makeWindowFigureTexture(), transparent: true, opacity: 0, depthWrite: false, fog: false,
});
const winFig = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), winMat);
winFig.visible = false;
winFig.renderOrder = 5;
compartment.add(winFig);

const win = { on: false, t: 0, hold: 1.5, timer: 20, x: 0, y: 1.6, z: 0 };

function updateWindowFigure(dt) {
  const busy = fa.phase !== 'idle' || playerCaught || chase.on || kill.on || huntActive() || dark.phase !== 'idle' ||
    ending.active || ending2.active || ending3.active;
  if (busy) { winFig.visible = false; win.on = false; return; }

  if (!win.on) {
    win.timer -= dt;
    if (win.timer > 0) return;

    // every spot where it can show: windows, end sliding doors, side doors
    const spots = [];
    for (const z of WINDOW_Z) {
      if (Math.abs(z - playerZ) > 1.5 && Math.abs(z - playerZ) < 8 && (z < 0.85 || z > 2.15)) {
        for (const s of SIDES) spots.push({ x: s * 1.97, y: 1.6, z, ry: -s * Math.PI / 2, sx: 0.8, sy: 0.8 });
      }
    }
    for (const e of SIDES) {                                   // end sliding doors (closed only)
      const gone = doorBroken && carIndex === 0 && e === -1;
      if (!gone && doorOpen[e] < 0.05 && Math.abs(e * 12.45 - playerZ) > 3) {
        spots.push({ x: 0, y: 1.15, z: e * 12.45, ry: e > 0 ? Math.PI : 0, sx: 0.8, sy: 1.9 });
      }
    }
    if (sideOpen < 0.05) {                                     // side passenger doors (closed only)
      for (const s of SIDES) {
        const b = brokenGlass[carIndex];
        if (b && b.has(`side:${s}:${SIDE_DOOR_Z}`)) continue;  // a broken door has no glass
        if (Math.abs(SIDE_DOOR_Z - playerZ) > 1.5) {
          spots.push({ x: s * 1.95, y: 1.15, z: SIDE_DOOR_Z, ry: -s * Math.PI / 2, sx: 0.8, sy: 1.9 });
        }
      }
    }
    if (!spots.length) { win.timer = 3; return; }

    const sp = spots[Math.floor(Math.random() * spots.length)];
    win.x = sp.x; win.y = sp.y; win.z = sp.z;
    win.t = 0;
    win.hold = 1.4 + Math.random() * 1.0;
    win.on = true;
    winFig.position.set(sp.x, sp.y, sp.z);
    winFig.rotation.y = sp.ry;                                // it faces into the car
    winFig.scale.set(sp.sx, sp.sy, 1);                        // taller in the doors
    winFig.visible = true;
    knockSound(Math.sign(sp.x || 1) * 0.8, 0.25);             // a faint tap on the glass
  }

  win.t += dt;

  // if you look at it, it is gone. The torch makes it go even faster
  const seen = lookingAt(win.x, win.y, win.z, 0.93);
  if (seen) win.hold = Math.min(win.hold, win.t + 0.3);
  if (seen && torchOn) win.hold = Math.min(win.hold, win.t + 0.05);

  let vis = Math.min(1, win.t / 0.5);                         // fades in slowly...
  if (win.t > win.hold) vis = Math.max(0, 1 - (win.t - win.hold) / 0.12);   // ...and vanishes suddenly
  winMat.opacity = vis * (0.85 + 0.1 * Math.sin(gameTime * 30));

  if (win.t > win.hold + 0.12) {
    win.on = false;
    winFig.visible = false;
    win.timer = (25 + Math.random() * 25) * (1 - 0.5 * rescueProgress());
  }
}

// ---------- Front attack: too long in the dark and it comes straight at you ----------
const fa = { phase: 'idle', t: 0, dark: 0, need: 8, cool: 0, car: 0, everTorch: false, door: false };
const WARN_FRONT = 1.5;       // seconds you have to turn a light on
const RUN_SECONDS = 5;        // seconds you must run when you have no torch
const GHOST_RUN_SPEED = 4.0;  // m/s
const RUN_BOOST = 1.9;        // your speed multiplier while running

const anyLight = () => torchOn || carLightsOn || engineLightOn || (holds('candle') && resources.isLit('candle'));

// a spot in front of you, or null if there is no room
function frontSpot(dist) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const z = playerZ + fz * dist;
  if (Math.abs(z) > 11.6) return null;
  const x = Math.max(-1, Math.min(1, playerX + fx * dist));
  if (Math.hypot(x - playerX, z - playerZ) < dist * 0.6) return null;   // you look sideways: not enough room
  return [x, z];
}

function endFront() {
  fa.phase = 'idle';
  fa.door = false;
  fa.dark = 0;
  fa.cool = 30 + Math.random() * 20;
  fa.need = 6 + Math.random() * 10;
  warnEl.style.display = 'none';
}

function repelFront() {
  tunnelLight.position.set(darkness.group.position.x, 2.2, darkness.group.position.z);
  huntFlash = 0.4;
  thudSound(0.5);
  swordClang(0.6);
  endStalker();
  endFront();
}


function failFront() {
  warnEl.style.display = 'none';
  fa.phase = 'idle';
  startKill(['loom', 'impale', 'guillotine']);
}

function updateFront(dt) {
  if (hasTorch || torchDocked) fa.everTorch = true;

  const over = playerCaught || kill.on || ending.active || ending2.active || ending3.active;
  if (over) {
    if (fa.phase !== 'idle') { fa.phase = 'idle'; warnEl.style.display = 'none'; }
    return;
  }
  if (fa.cool > 0) fa.cool -= dt;

  if (fa.phase === 'idle') {
    if (anyLight()) { fa.dark = 0; return; }
    const busy = chase.on || huntActive() || dark.phase !== 'idle' || stalk.active || win.on ||
      !fa.everTorch || fa.cool > 0;
    if (busy) return;
    fa.dark += dt * (1 + .55*hunter.listen(0));
    if (fa.dark < fa.need) return;

    const usable = hasTorch && batterySeconds > 0;
    const spot = frontSpot(usable ? 5 : 7);
    if (!spot) { fa.dark = fa.need - 1.5; return; }       // no room in front of you: try again soon

    fa.car = carIndex;
    fa.door = false;
    fa.t = 0;
    hunter.begin(playerX, playerZ);
    darkness.attachTo(compartment);
    darkness.group.position.set(spot[0], 0, spot[1]);
    darkness.group.rotation.y = Math.atan2(playerX - spot[0], playerZ - spot[1]);
    darkness.setForced(true);
    tunnelLight.position.set(spot[0], 2.2, spot[1]);
    huntFlash = 0.4;
    thudSound(0.6);
    swordScrape(0.6, 0.15);
    shake = 0.3;
    fa.phase = usable ? 'warn' : 'run';
    warnEl.textContent = usable ? 'Darkness ahead! Light!' : 'RUN!';
    warnEl.style.display = 'block';
    return;
  }

  // the attack is running
  if (carIndex !== fa.car || huntActive()) { endStalker(); endFront(); return; }   // you left the compartment: it gives up
  fa.t += dt;
  if (anyLight()) { repelFront(); return; }                        // a light turned on: it vanishes

  if (fa.phase === 'warn') {
    pursue(dt, fa.door ? 1 : 1.55, 1.3);
    if (fa.t >= WARN_FRONT) {
      fa.phase = 'run';
      fa.t = 0;
      swordClang(.48);
      warnEl.textContent = 'RUN!';
    }
    return;
  }

  // Give the player time to turn when the door opens at arm's length.
  const windingUp = fa.door && fa.t < .75;
  const d = pursue(dt, windingUp ? 1 : GHOST_RUN_SPEED, windingUp ? 1.25 : 0);
  if (!windingUp && d < .9) failFront();
  else if (fa.t >= RUN_SECONDS) repelFront();
}

// ---------- Door ambush: a door slides open and it is standing there ----------
const DOOR_CHANCE = 0.15;   // chance each time a door opens for you (use 1 to test)

function maybeDoorAmbush(s) {
  const busy = fa.phase !== 'idle' || !fa.everTorch || fa.cool > 0 ||
    playerCaught || kill.on || chase.on || huntActive() || dark.phase !== 'idle' || stalk.active || win.on;
  if (busy || Math.random() > DOOR_CHANCE + 0.25 * rescueProgress()) return;

  const usable = hasTorch && batterySeconds > 0;
  const z = s * 11.8;                                     // in the doorway, at the end of your compartment
  fa.car = carIndex;
  fa.t = 0;
  hunter.begin(playerX, playerZ);
  fa.door = true;
  darkness.attachTo(compartment);
  darkness.group.position.set(0, 0, z);
  darkness.group.rotation.y = Math.atan2(playerX, playerZ - z);
  darkness.setForced(true);
  tunnelLight.position.set(0, 2.2, z);
  huntFlash = 0.4;
  thudSound(0.6);
  swordScrape(0.6, 0.15);
  shake = 0.4;
  fa.phase = usable ? 'warn' : 'run';
  warnEl.textContent = usable ? 'Darkness in the doorway! Light!' : 'RUN!';
  warnEl.style.display = 'block';
}

// the sound of something floating past: air, cloth, and sword tips ticking on the floor
function floatSound(vol = 0.5, pan = 0) {
  if (!audioCtx || !hissBuffer) return;
  const now = audioCtx.currentTime;
  const out = audioCtx.createStereoPanner();
  out.pan.value = pan;
  out.connect(audioCtx.destination);

  const src = audioCtx.createBufferSource();      // a rush of air and cloth
  src.buffer = hissBuffer;
  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(300, now);
  lp.frequency.linearRampToValueAtTime(900, now + 0.2);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(vol * 0.35, now + 0.15);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
  src.connect(lp).connect(g).connect(out);
  src.start(now);
  src.stop(now + 0.45);

  const osc = audioCtx.createOscillator();        // a low pressure hum
  osc.type = 'sine';
  osc.frequency.value = 48;
  const og = audioCtx.createGain();
  og.gain.setValueAtTime(0.0001, now);
  og.gain.exponentialRampToValueAtTime(vol * 0.4, now + 0.12);
  og.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
  osc.connect(og).connect(out);
  osc.start(now);
  osc.stop(now + 0.5);

  for (let i = 0; i < 2; i++) {                   // the two sword tips tick on the floor
    const at = i * 0.07 + Math.random() * 0.04;
    const t = audioCtx.createBufferSource();
    t.buffer = hissBuffer;
    const hp = audioCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4000;
    const tg = audioCtx.createGain();
    tg.gain.setValueAtTime(vol * 0.18, now + at);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.03);
    t.connect(hp).connect(tg).connect(out);
    t.start(now + at);
    t.stop(now + at + 0.05);
  }
}

// ---------- Heartbeat: faster and louder when the Darkness is close ----------
const heart = { timer: 1, danger: 0, pulse: 0, since: 99 };   // since = seconds since the last beat started

// how hard the view is kicked right now: a strong "lub", then a softer "dub" 0.24 s later
function heartKick() {
  const s = heart.since;
  const lub = Math.exp(-s * 14);
  const dub = s > 0.24 ? 0.6 * Math.exp(-(s - 0.24) * 14) : 0;
  return (lub + dub) * heart.danger;
}

const heartEl = document.createElement('div');
heartEl.style.cssText =
  'position:fixed;inset:0;z-index:40;pointer-events:none;opacity:0;' +
  'background:radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(110,0,0,.65) 100%)';
document.body.appendChild(heartEl);

function dangerLevel() {
  let d = 0.25 * rescueProgress();                                   // the wait itself makes you nervous
  if (chase.on) d = Math.max(d, 0.4 + 0.2 * chase.stage);            // !, !! and !!! get worse
  if (fa.phase !== 'idle') d = Math.max(d, fa.phase === 'run' ? 1 : 0.9);
  if (dark.phase === 'dying' || dark.phase === 'dark') d = Math.max(d, 0.5);
  if (kill.on) d = 1;
  const g = darkness.group;
  if (g.visible && g.parent === compartment) {                       // you can see it: closer is worse
    const dist = Math.hypot(g.position.x - playerX, g.position.z - playerZ);
    d = Math.max(d, Math.min(1, 1.1 - dist / 8));
  }
  return Math.min(1, d);
}

function beatSynth(vol) {
  if (!audioCtx || !hissBuffer) return;
  caption('heartbeat', 0.9);
  const now = audioCtx.currentTime;

  // [when, strength, start pitch, end pitch]: the "lub" is stronger and lower, the "dub" is softer and higher
  [[0, 1, 120, 48], [0.24, 0.65, 150, 58]].forEach(([at, k, top, low]) => {
    const t0 = now + at;
    const v = vol * k;

    // 1. the body of the thump: a low tone that drops quickly
    const body = audioCtx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime(top, t0);
    body.frequency.exponentialRampToValueAtTime(low, t0 + 0.13);
    const bg = audioCtx.createGain();
    bg.gain.setValueAtTime(0.0001, t0);
    bg.gain.exponentialRampToValueAtTime(v * 1.3, t0 + 0.012);
    bg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
    body.connect(bg).connect(audioCtx.destination);
    body.start(t0);
    body.stop(t0 + 0.27);

    // 2. a higher tone one octave up, so phone and laptop speakers can play it
    const up = audioCtx.createOscillator();
    up.type = 'triangle';
    up.frequency.setValueAtTime(top * 2, t0);
    up.frequency.exponentialRampToValueAtTime(low * 2, t0 + 0.1);
    const ug = audioCtx.createGain();
    ug.gain.setValueAtTime(0.0001, t0);
    ug.gain.exponentialRampToValueAtTime(v * 0.45, t0 + 0.01);
    ug.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
    up.connect(ug).connect(audioCtx.destination);
    up.start(t0);
    up.stop(t0 + 0.16);

    // 3. the muffled knock of the chest: a short burst of low noise
    const src = audioCtx.createBufferSource();
    src.buffer = hissBuffer;
    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    const ng = audioCtx.createGain();
    ng.gain.setValueAtTime(v * 1.1, t0);
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
    src.connect(lp).connect(ng).connect(audioCtx.destination);
    src.start(t0, Math.random() * 0.5, 0.1);
    src.stop(t0 + 0.1);
  });
}

// ---------- Real heartbeat sound (audio/heartbeat.mp3), the code sound is the backup ----------
let heartBuf = null;
let heartLoading = false;

function loadHeartbeat() {
  if (heartBuf || heartLoading || !audioCtx) return;
  heartLoading = true;                       // it tries only once, so a missing file does not spam errors
  fetch('audio/heartbeat.mp3')
    .then((r) => r.arrayBuffer())
    .then((data) => audioCtx.decodeAudioData(data))
    .then((buf) => { heartBuf = buf; })
    .catch(() => { /* file missing: the code sound is used */ });
}

function beat(vol) {
  if (!audioCtx || !hissBuffer) return;
  caption('heartbeat', 0.9);
  loadHeartbeat();
  if (!heartBuf) { beatSynth(vol); return; }
  const src = audioCtx.createBufferSource();
  src.buffer = heartBuf;
  src.playbackRate.value = 1 + 0.5 * heart.danger;   // the faster the pulse, the faster the beat
  const g = audioCtx.createGain();
  g.gain.value = Math.min(1, vol * 2);
  src.connect(g).connect(audioCtx.destination);
  src.start();
}

function updateHeart(dt) {
  heart.since += dt;
  const quiet = playerCaught && !kill.on;
  const target = quiet ? 0 : dangerLevel();
  heart.danger += (target - heart.danger) * Math.min(1, dt * 2);     // it rises and falls slowly

  heart.pulse = Math.max(0, heart.pulse - dt * 4);
  heartEl.style.opacity = String(Math.min(0.85, heart.danger * heart.pulse * 1.2));

  if (heart.danger < 0.15) { heart.timer = 0.5; return; }            // calm: no heartbeat at all
  heart.timer -= dt;
  if (heart.timer > 0) return;
  heart.timer = 60 / (62 + 100 * heart.danger);                      // about 62 to 160 beats per minute
  beat(0.06 + 0.4 * heart.danger);
  heart.pulse = 1;
  heart.since = 0;
}

// ---------- Torch charging port (fixed on a wall, you can't pick it up) ----------
const PORT_RANDOM = false;   // true = a random compartment every time
const PORT_CAR = START_CAR;  // which compartment it is in (used when PORT_RANDOM is false)
const PORT_REACH = 2.2;
const CHARGE_SECONDS_PER_PERCENT = 5;                  // 1% every 5 seconds
const MAX_BATTERY_SECONDS = 100 * SECONDS_PER_PERCENT; // 100%
let portPowered = false; // the electricity button turns it on
let torchDocked = false; // is the torch sitting in the port?

function makePort() {
  // built sticking out of a wall in the +x direction; the group is turned for the other wall
  const g = new THREE.Group();
  const plateMat = new THREE.MeshStandardMaterial({ color: 0x2a2f35, metalness: 0.4, roughness: 0.6 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.9 });

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.2), plateMat);
  plate.position.x = 0.015;
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 16).rotateZ(Math.PI / 2), plateMat);
  ring.position.set(0.045, -0.02, 0);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.036, 16).rotateY(Math.PI / 2), darkMat);
  hole.position.set(0.0605, -0.02, 0);

  // status light: red = no power, green = charging, blue = full
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2222, fog: false });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), ledMat);
  led.position.set(0.035, 0.13, 0);

  // four small bars that show how full the docked torch is
  const segMats = [];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.MeshBasicMaterial({ color: 0x16241a });
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.03, 0.02), m);
    s.position.set(0.034, -0.1 + i * 0.05, 0.075);
    g.add(s);
    segMats.push(m);
  }

  // the torch, shown plugged in (hidden until you put it in)
  const tg = new THREE.Group();
  const torchMat = new THREE.MeshStandardMaterial({ color: 0x222428, metalness: 0.6, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.2, 10).rotateZ(-Math.PI / 2), torchMat);
  body.position.set(0.14, -0.02, 0);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.05, 10).rotateZ(-Math.PI / 2), torchMat);
  head.position.set(0.235, -0.02, 0);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8a7f5a }));
  lens.position.set(0.2605, -0.02, 0);
  tg.add(body, head, lens);
  tg.visible = false;

  g.add(plate, ring, hole, led, tg);
  return { group: g, ledMat, segMats, torch: tg };
}

const portCar = PORT_RANDOM ? Math.floor(Math.random() * TRAIN_CARS) : PORT_CAR;
const portSide = Math.random() < 0.5 ? -1 : 1;
const portUi = makePort();
const portGroup = portUi.group;
portGroup.position.set(portSide * 1.99, 1.0, (Math.random() < 0.5 ? -1 : 1) * 4); // on the wall, under a window
portGroup.rotation.y = portSide > 0 ? Math.PI : 0;
portGroup.visible = false;
compartment.add(portGroup);

function portNearby() {
  return (
    carIndex === portCar &&
    Math.hypot(playerX - portGroup.position.x, playerZ - portGroup.position.z) < PORT_REACH
  );
}

function tryPort() {
if (!portNearby() || !facingPort()) return false;
  if (torchDocked) {
    torchDocked = false;
    portUi.torch.visible = false;
    giveItem('torch'); // if both hands are full, the right-hand item drops
    clickSound();
    return true;
  }
  if (holds('torch')) {
    consume('torch'); // the torch leaves your hand (and switches off)
    torchDocked = true;
    portUi.torch.visible = true;
    clickSound();
    return true;
  }
  return false;
}

function updatePort(t) {
  portGroup.visible = carIndex === portCar;
  if (!portGroup.visible) return;
  portUi.torch.visible = torchDocked;

  const full = batterySeconds >= MAX_BATTERY_SECONDS;
  const charging = torchDocked && portPowered && !full;
  let led = 0xff2222; // no power
  if (portPowered) {
    led = full && torchDocked ? 0x4aa8ff : charging ? (Math.sin(t * 5) > 0 ? 0x33ff66 : 0x0f5a24) : 0x1c6a2c;
  }
  portUi.ledMat.color.setHex(led);

  const lit = torchDocked ? Math.round(batterySeconds / SECONDS_PER_PERCENT / 25) : 0;
  portUi.segMats.forEach((m, i) => m.color.setHex(i < lit ? 0x66ff88 : 0x16241a));
}


// ---------- Wifi signs (fixed on the wall) and emergency phones (carryable) ----------
const SIGNAL_TYPES = {
  good: { color: 0xffffff, seconds: 8 },   // white
  weak: { color: 0x00e5ff, seconds: 14 },  // cyan
  poor: { color: 0xc8ff2e, seconds: 20 },  // lime yellow
};
const PHONE_TYPES = {
  good:   { color: 0xffffff }, // white: works in every signal
  broken: { color: 0xdc143c }, // crimson: never works
  needs:  { color: 0xff8c00 }, // orange: works only in a good signal
};
const WIFI_RANGE = 4;   // metres around the wifi sign where a phone can work
// on the end wall, beside the sliding door between compartments
const WIFI_X = 1.15;  // the sign: right beside the door opening, above the glass
const WIFI_Y = 2.35;
const PHONE_Y = 1.35;  // the phone hangs 1 m from the wifi sign
const LOG_LAYOUT = false; // true = print the layout in the console (F12) so you can check it

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// signal of every compartment (index 0 = compartment 1)
const compSignal = shuffle(['good', 'good', 'weak', 'weak', 'weak', 'poor', 'poor', 'poor']);

// phone of every compartment, following your rules
const compPhone = new Array(TRAIN_CARS);
{
  const goodSig = [];
  compSignal.forEach((s, i) => { if (s === 'good') goodSig.push(i); });
  const nearGood = (i) => goodSig.some((g) => Math.abs(g - i) <= 1); // same or next compartment
  const all = [...Array(TRAIN_CARS).keys()];

  shuffle(all.filter((i) => !nearGood(i))).slice(0, 2).forEach((i) => (compPhone[i] = 'good'));
  goodSig.forEach((i) => (compPhone[i] = 'broken')); // a good signal only gets a dead phone
  shuffle(all.filter((i) => !compPhone[i])).forEach((i, n) => (compPhone[i] = n < 2 ? 'broken' : 'needs'));
}
if (LOG_LAYOUT) {
  console.log(compSignal.map((s, i) => `Compartment ${i + 1}: ${s} signal, ${compPhone[i]} phone`).join('\n'));
}

// which wall side the wifi and phone are on, per compartment
const wifiSide = Array.from({ length: TRAIN_CARS }, () => (Math.random() < 0.5 ? -1 : 1));
// which end wall (-1 = front door, 1 = back door)
const wifiEnd = Array.from({ length: TRAIN_CARS }, () => (Math.random() < 0.5 ? -1 : 1));
// which side wall the phone hangs on, in the middle of the compartment
const phoneSide = Array.from({ length: TRAIN_CARS }, () => (Math.random() < 0.5 ? -1 : 1));

// the wifi symbol: a dot and three arcs
const wifiMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
function makeWifiSign() {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.3), new THREE.MeshBasicMaterial({ color: 0x07090c }));
  plate.position.z = -0.004;
  g.add(plate);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.02, 12), wifiMat);
  dot.position.y = -0.1;
  g.add(dot);
  [0.07, 0.12, 0.17].forEach((r) => {
    const arc = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.02, 20, 1, Math.PI / 4, Math.PI / 2), wifiMat);
    arc.position.y = -0.1;
    g.add(arc);
  });
  return g;
}
const wifiSign = makeWifiSign();
compartment.add(wifiSign);

// moves the sign to the wall side and colour of the compartment you are in
// the small plate the phone hangs on (it stays when the phone is taken)
const phoneHolder = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.22, 0.13),
  new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.8 })
);
compartment.add(phoneHolder);

// moves the sign and holder to the right end wall, side and colour for the compartment you are in
function placeWifi() {
  const s = wifiSide[carIndex];
  const e = wifiEnd[carIndex];
  wifiSign.position.set(s * WIFI_X, WIFI_Y, e * 12.49); // beside the sliding door
  wifiSign.rotation.y = e > 0 ? Math.PI : 0;            // faces into the compartment
  wifiSign.scale.setScalar(1.4);                        // bigger, so it can be seen from far away
  wifiMat.color.setHex(powerOn ? SIGNAL_TYPES[compSignal[carIndex]].color : 0x23272c); // dark with no power
  phoneHolder.position.set(phoneSide[carIndex] * 1.99, PHONE_Y, 0); // middle of the side wall
}
placeWifi(); // also once at the start

// the 8 phones, one hanging in each compartment (the screen colour shows what kind it is)
const phoneItems = [];
for (let i = 0; i < TRAIN_CARS; i++) {
  const type = compPhone[i];
  const it = resources.add(
    phoneDef({ index: i, color: PHONE_TYPES[type].color, side: phoneSide[i], y: PHONE_Y })
  );
  it.phoneType = type;
  phoneItems.push(it);
}

// ----- the emergency call -----
let emergencyConnected = false;
let calling = false;   // true while the call is connecting
let callTimer = 0;
const callEl = document.createElement('div');
callEl.style.cssText =
  'position:fixed;bottom:230px;left:0;right:0;text-align:center;color:rgba(255,255,255,.85);' +
  'font:16px system-ui,sans-serif;pointer-events:none;display:none';
document.body.appendChild(callEl);

const phoneWorks = (type, signal) => type === 'good' || (type === 'needs' && signal === 'good');

function wifiDistance() {
  return Math.hypot(playerX - wifiSide[carIndex] * WIFI_X, playerZ - wifiEnd[carIndex] * 12.49);
}

// what happens when the call goes through (your ending clue goes here later)
// ---------- Second ending: the emergency call brings help ----------
const RESCUE_SECONDS = 103;   // 1 min 43 s
let rescueOn = false;
let rescueTime = 0;           // seconds since the call connected
let rescueArrived = false;

const STOP_SECONDS = 5.5;     // the hard stop takes 5.5 seconds
const ROLL_IN = 150;          // metres the train keeps rolling in the dark before it brakes
let stationStopAt = null;     // the travel distance where the train will stop, with the platform alongside
let rescueBraking = false;

// ---------- Silent difficulty: it starts getting worse once the signal is sent (the player is never told) ----------
let signalPassedAt = null;   // game time when the signal was sent (null = not yet)
const HARD_START = 0.3;      // how bad it is the moment after the signal (0 = normal, 1 = worst)
const HARD_END = 0.6;        // how bad it slowly becomes (the emergency wait can still push it to 1)
const HARD_RAMP = 90;        // seconds to go from HARD_START to HARD_END

const hardness = () => {
  if (signalPassedAt === null) return 0;
  const k = Math.min(1, (gameTime - signalPassedAt) / HARD_RAMP);
  return HARD_START + (HARD_END - HARD_START) * k;
};

const rescueProgress = () => Math.max(hardness(), rescueOn ? Math.min(1, rescueTime / RESCUE_SECONDS) : 0);

// what happens when the call goes through
// what happens when the call goes through
function onEmergencyConnected() {
  rescueOn = true;
  rescueTime = 0;
  toast('Emergency received');
  setTimeout(() => toast('Emergency will arrive in 1 minute 43 seconds'), 3200);
}

function updateRescue(dt) {
  if (!rescueOn || rescueBraking) return;

  if (!rescueArrived) {
    rescueTime += dt;
    // help arrives when the time is up AND the signal has been passed (the train is on the changed track)
    if (rescueTime < RESCUE_SECONDS || journey.state !== 'saved') return;
    rescueArrived = true;
    if (!encounterActive()) darkness.attachTo(cars['-1'][0]);
    toast('Emergency arrived at the station');
    // a station is placed ahead in the dark, where the train will stop
    stationStopAt = outside.planStation(Math.max(230, (journey.speed * STOP_SECONDS) / 2 + ROLL_IN));
  }

  // keep rolling, then brake so that the train stops with the platform alongside
  const brakeDist = (journey.speed * STOP_SECONDS) / 2;
  if (outside.distance() >= stationStopAt - brakeDist) {
    rescueBraking = true;
    journey.brakeToStop(STOP_SECONDS);   // 110 km/h to 0 in 5.5 seconds
    sideDoorsWanted = true;              // every passenger door opens together
    doorSound(true);                     // the hiss and the squeal cover the braking
    squeal();
    shake = 0.4;
  }
}

// what your phone can do right now
function callStatus() {
  const signal = compSignal[carIndex];
  let anyHeld = null;
  let working = null;
  for (const it of phoneItems) {
    if (!holds(it.id)) continue;
    anyHeld = anyHeld || it;
    if (!working && phoneWorks(it.phoneType, signal)) working = it;
  }
  return { signal, anyHeld, working, inRange: powerOn && wifiDistance() <= WIFI_RANGE, powered: powerOn };
}

// press E (or tap) to start the call
function tryCall() {
  if (emergencyConnected || calling) return false;
  const s = callStatus();
  if (!s.anyHeld || !s.inRange || !s.working) return false;
  calling = true;
  callTimer = 0;
  clickSound();
  return true;
}

function updateEmergency(dt) {
  if (emergencyConnected) return;
  const s = callStatus();

  if (!s.anyHeld) {
    if (calling) toast('Call lost');
    calling = false;
    callTimer = 0;
    callEl.style.display = 'none';
    return;
  }

  let msg;
    if (!s.powered) {
    if (calling) toast('Call lost: no power');
    calling = false;
    callTimer = 0;
    msg = 'No power. The phone is dead';
  } else if (!s.inRange) {
    if (calling) toast('Call lost: you left the signal zone');
    calling = false;
    callTimer = 0;
    msg = 'No wifi signal here';
  } else if (!s.working) {
    calling = false;
    callTimer = 0;
    msg = s.anyHeld.phoneType === 'broken' ? 'This phone is dead' : 'This phone needs a good signal';
  } else if (!calling) {
    msg = `${isMobile ? 'Tap' : 'Press E'} to call emergency (${s.signal} signal)`;
  } else {
    callTimer += dt;
    const need = SIGNAL_TYPES[s.signal].seconds;
    if (callTimer >= need) {
      calling = false;
      emergencyConnected = true;
      callEl.style.display = 'none';
      toast('Emergency call connected');
      controlSound('round');
      setTimeout(() => controlSound('round'), 180);
      onEmergencyConnected();
      return;
    }
    msg = `Calling emergency (${s.signal} signal)... ${Math.ceil(need - callTimer)}s`;
  }
  callEl.textContent = msg;
  callEl.style.display = 'block';
}


// a short message in the upper part of the screen
const toastEl = document.createElement('div');
toastEl.style.cssText =
  'position:fixed;top:90px;left:0;right:0;text-align:center;color:rgba(255,255,255,.8);' +
  'font:16px system-ui,sans-serif;pointer-events:none;display:none';
document.body.appendChild(toastEl);
let toastTimer = 0;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastEl.style.display = 'none'), 3000);
}

// ---------- Two hands: right hand and left hand ----------
let handR = null; // 'torch', 'key' or 'hammer'
let handL = null; // the hammer fills both hands
const holds = (id) => handR === id || handL === id;

// keeps the old true/false flags in sync with what is in your hands
function refreshHands() {
  hasTorch = holds('torch');
  hasHammer = holds('hammer');
  if (torchBtn) {
    if (!hasTorch) torchBtn.classList.remove('on');
    torchBtn.style.display = hasTorch ? '' : 'none';
  }
  if (!hasTorch) torchOn = false;

  // the hands display
  slotR.icon.textContent = handR ? ICONS[handR] : '';
  slotL.icon.textContent = handL ? ICONS[handL] : '';
  // when both hands are full, the right slot glows red: that one drops first
  slotR.style.borderColor = handR && handL ? 'rgba(255,130,130,.85)' : 'rgba(255,255,255,.45)';
  invEl.style.display = handR || handL ? 'flex' : 'none';
}

// puts an item on the floor
function placeOnFloor(id, x, z) {
  x = Math.max(-1, Math.min(1, x));
  z = Math.max(-11.5, Math.min(11.5, z));
  resources.putOnFloor(id, carIndex, x, z); // every item, including the torch
}

// a spot on the floor in front of you
function spotAhead(i = 0) {
  return [
    playerX - Math.sin(yaw) * 0.4 + Math.cos(yaw) * 0.25 * i,
    playerZ - Math.cos(yaw) * 0.4 - Math.sin(yaw) * 0.25 * i,
  ];
}

// take something into your hands
function giveItem(id) {
  if (!handR) handR = id;
  else if (!handL) handL = id;
  else {
    const out = handR; // both hands are full: the right hand lets go
    handR = id;
    placeOnFloor(out, ...spotAhead(1));
    toast(`Your hands are full. The ${out} falls from your right hand`);
  }
  refreshHands();
}

// the item is gone from your hands (used up)
function consume(id) {
  if (handR === id) handR = null;
  if (handL === id) handL = null;
  refreshHands();
}

// swap the two hands, so you decide which item falls (the right hand drops first)
// swap the two hands, so you decide which item falls (the right hand drops first)
function swapHands() {
  if (!handR && !handL) return;
  [handR, handL] = [handL, handR];
  refreshHands();
  clickSound();
}

// drop what you hold onto the floor in front of you
// hand: 'L' or 'R'. With no hand given (the G key), the right hand drops first.
function dropItem(hand) {
  const id = hand === 'L' ? handL : hand === 'R' ? handR : (handR || handL);
  if (!id) return;
  consume(id); // clears the hand, switches the torch off, refreshes the display
  placeOnFloor(id, ...spotAhead(0));
  toast(`You drop the ${id.startsWith('mobile') ? 'phone' : id}`);
  clickSound();
}

// tells you what will fall if you pick up something now
function dropWarning() {
  return handR && handL ? ` (your ${handR} drops)` : '';
}

function itemNearby(it) {
  return (
    !it.held &&
    carIndex === it.car &&
    Math.hypot(playerX - it.group.position.x, playerZ - it.group.position.z) < it.reach
  );
}

const aimRay = new THREE.Raycaster();
const aimDir = new THREE.Vector3();
const aimTo = new THREE.Vector3();
const aimNdc = new THREE.Vector2();

const nearTmp = [];   // the items you could pick up from here (reused every frame)

// the items within reach, sorted: the one you look at (or tap) first, then the closest
// is the spot (x, z) in front of you? (left and right only, so floor items count when you look straight ahead)
const faceTmp = new THREE.Vector3();
function facingXZ(x, z, minDot = 0.5) {   // 0.5 = within 60 degrees of straight ahead
  camera.getWorldDirection(faceTmp);
  const fl = Math.hypot(faceTmp.x, faceTmp.z) || 1;
  const dx = x - camera.position.x;
  const dz = z - camera.position.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.35) return true;              // right under you
  return (faceTmp.x * dx + faceTmp.z * dz) / (fl * d) > minDot;
}

function nearbyItems(cx, cy) {
  if (cx === undefined) {
    camera.getWorldDirection(aimDir);                      // the middle of the screen
  } else {
    aimNdc.set((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
    aimRay.setFromCamera(aimNdc, camera);                  // where you tapped
    aimDir.copy(aimRay.ray.direction);
  }
  nearTmp.length = 0;
  for (const it of items) {
    if (!itemNearby(it)) continue;
    if (cx === undefined && !facingXZ(it.group.position.x, it.group.position.z)) continue; // E and the prompt: only what you face
    aimTo.set(
      it.group.position.x - camera.position.x,
      it.group.position.y - camera.position.y,
      it.group.position.z - camera.position.z
    );
    const d = aimTo.length() || 1;
    it.aimScore = aimTo.dot(aimDir) / d - d * 0.05;        // looking at it counts most, then being close
    nearTmp.push(it);
  }
  nearTmp.sort((a, b) => b.aimScore - a.aimScore);
  return nearTmp;
}

let pickedId = null;   // set by "next item": that one stays chosen until you pick it up or walk away

function bestItem(cx, cy) {
  // E passes the middle of the screen, so that counts as "no tap"
  const centre = cx === undefined || (Math.abs(cx - window.innerWidth / 2) < 2 && Math.abs(cy - window.innerHeight / 2) < 2);
  const list = nearbyItems(centre ? undefined : cx, cy);
  if (!list.length) { pickedId = null; return null; }
  if (!centre) return list[0];                             // a tap picks the item you tapped
  if (pickedId) {
    for (const it of list) if (it.id === pickedId) return it;
    pickedId = null;
  }
  return list[0];
}

// switch to the next item within reach
function cycleItem() {
  const cur = bestItem();
  if (nearTmp.length < 2) return;
  pickedId = nearTmp[(nearTmp.indexOf(cur) + 1) % nearTmp.length].id;
  clickSound();
}

// the "Next item" button, only shown when there are two or more items within reach
const nextBtn = document.createElement('button');
nextBtn.style.cssText =
  'position:fixed;left:50%;bottom:24%;transform:translateX(-50%);z-index:50;padding:9px 20px;border-radius:22px;' +
  'border:1.5px solid rgba(255,255,255,.4);background:rgba(0,0,0,.5);color:#ddd;' +
  'font:500 14px system-ui,sans-serif;display:none;cursor:pointer;' +
  'touch-action:none;user-select:none;-webkit-tap-highlight-color:transparent';
document.body.appendChild(nextBtn);
nextBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  startTrainSound();
  cycleItem();
});

function tryPickItems(cx, cy) {
  const it = bestItem(cx, cy);
  if (!it) return false;
  it.held = true;
  it.group.visible = false;
  giveItem(it.id); // goes into a hand, and drops the right-hand item if both hands are full
  clickSound();
  return true;
}

// are you looking at it? (smaller number = more forgiving)
const facingEngineDoor = () => lookingAt(0, 1.2, -12.5, 0.8);
const facingRearDoor = () => lookingAt(0, 1.2, 12.5, 0.8);
const facingRearGlass = () => lookingAt(0, 1.5, CAB_JOINT + CAB_LEN - 0.4, 0.75);
const facingPort = () => lookingAt(portGroup.position.x, portGroup.position.y, portGroup.position.z, 0.7);

// the engine door is at the front end of compartment 1
function nearEngineDoor() {
  return engineLocked && carIndex === 0 && playerZ < -10.2 && Math.abs(playerX) < 1.1;
}

function tryEngineDoor() {
  if (!nearEngineDoor() || !facingEngineDoor()) return false;
    if (hasHammer) {
    hunter.hear(.36);
    doorHits++;
    shake = 0.3;
    thudSound(0.6);
        if (doorHits >= DOOR_HITS) {
      toast('The door breaks');
      engineLocked = false;
      doorBroken = true;
      crashSound();
      applyEngineDoorState();
    }
  } else {
    clickSound(); // the handle rattles
    setTimeout(clickSound, 90);
  }
  return true;
}

// the rear engine door is at the back end of the last compartment
function nearRearDoor() {
  return rearLocked && carIndex === TRAIN_CARS - 1 && playerZ > 10.2 && Math.abs(playerX) < 1.1;
}

function tryRearDoor() {
  if (!nearRearDoor() || !facingRearDoor()) return false;
  clickSound(); // the handle rattles, nothing else happens
  setTimeout(clickSound, 90);
  return true;
}

// ---------- Ending tracker: remembers which endings the player has found ----------
const ENDING_KEY = 'endingsFound';   // saved as a list like [1,3]. The home screen reads the same key

function markEnding(n) {
  try {
    const found = JSON.parse(localStorage.getItem(ENDING_KEY) || '[]');
    if (!found.includes(n)) {
      found.push(n);
      localStorage.setItem(ENDING_KEY, JSON.stringify(found));
    }
  } catch (e) { /* storage blocked: the game still works, it just forgets */ }
}

const CLIMB_MAX_KMH = 25;
const CLIMB_MAX_SPEED = CLIMB_MAX_KMH / 3.6; // journey.speed is in m/s

// the broken rear windshield: climb out (only there, only after the glass is broken)
let hasClimbed = false;

function nearRearGlass() {
  return (
    rearGlassBroken &&
    !hasClimbed &&
    carIndex === TRAIN_CARS - 1 &&
    playerZ > CAB_LIMIT - 1.2 &&
    Math.abs(playerX) < 1.2
  );
}

// what happens when you climb out (the escape goes here in Step 4)
function onClimb() {
  hasClimbed = true;
  markEnding(1);
  if (audioCtx) audioCtx.suspend();
  curveEvents.length = 0;      // a straight track for the ending
  nextCurveStart = Infinity;
  updateCurve(trackT, 0);
  updateTrain(trackT, gameTime);
  outside.lock(); // the ending happens in the scene the train is in right now
  journey.hide();
  ending.start({ musicMuted, v0: journey.speed, playerX, playerZ, yaw, pitch });
}

function tryClimb() {
  if (!nearRearGlass() || !facingRearGlass()) return false;
  clickSound();
  if (journey.speed > CLIMB_MAX_SPEED) {
    toast(`The train is too fast. Slow down below ${CLIMB_MAX_KMH} km/h`);
    return true;
  }
  onClimb();
  return true;
}

// a broken door stays broken: its panels disappear (only on compartment 1)
function applyEngineDoorState() {
  const setHidden = (list, hidden) => {
    for (const o of list) if (o.userData.slide.end === -1) o.visible = !hidden;
  };
  setHidden(ownDoors, doorBroken && carIndex === 0);
  for (const s of SIDES) {
    for (let i = 0; i < CARS_EACH_SIDE; i++) {
      setHidden(cars[s][i].doors, doorBroken && s === -1 && carIndex + s * (i + 1) === 0);
    }
  }
}

// ---------- Breaking glass with the hammer (no counter shown to the player) ----------
const brokenGlass = {}; // car number -> set of broken glass ids
const glassHits = {};   // "car:id" -> { n: hits so far, need: hits to break }

// glass shards: flying ones, and ones lying on the floor (kept per compartment)
const shardGeo = new THREE.ConeGeometry(0.035, 0.09, 3);
const shardMat = new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.75, fog: false });
const flying = []; // { mesh, vel, spin, car }
const lying = [];  // { mesh, car }

function spawnShard(x, y, z, vx, vy, vz, scale = 1) {
  const m = new THREE.Mesh(shardGeo, shardMat);
  m.scale.setScalar(scale);
  m.position.set(x, y, z);
  m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
  scene.add(m);
  flying.push({
    mesh: m,
    vel: new THREE.Vector3(vx, vy, vz),
    spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9),
    car: carIndex,
  });
}

// the whole pane bursts into shards, thrown toward the player's side
function shatter(pane) {
  const bb = new THREE.Box3().setFromObject(pane);
  const c = bb.getCenter(new THREE.Vector3());
  const s = bb.getSize(new THREE.Vector3());
  const toX = playerX - c.x;
  const toZ = playerZ - c.z;
  const len = Math.hypot(toX, toZ) || 1;
  for (let i = 0, n = Math.round(34 * Q.maxShards / 300); i < n; i++) {
    const sp = 0.6 + Math.random() * 1.8;
    spawnShard(
      c.x + (Math.random() - 0.5) * s.x,
      c.y + (Math.random() - 0.5) * s.y,
      c.z + (Math.random() - 0.5) * s.z,
      (toX / len) * sp + (Math.random() - 0.5),
      0.6 + Math.random() * 1.2,
      (toZ / len) * sp + (Math.random() - 0.5)
    );
  }
}

// a hit that does not break it yet: a few small chips fly off
function chip(p) {
  for (let i = 0; i < 6; i++) {
    spawnShard(p.x, p.y, p.z, (Math.random() - 0.5) * 1.2, 0.3 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2, 0.5);
  }
}

function updateShards(dt) {
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i];
    f.vel.y -= 9 * dt;
    f.mesh.position.addScaledVector(f.vel, dt);
    f.mesh.rotation.x += f.spin.x * dt;
    f.mesh.rotation.y += f.spin.y * dt;
    f.mesh.visible = f.car === carIndex;
    if (f.mesh.position.y <= 0.02) {
      f.mesh.position.y = 0.02;
      f.mesh.rotation.set(Math.PI / 2, 0, Math.random() * 6); // lies flat on the floor
      lying.push({ mesh: f.mesh, car: f.car });
      flying.splice(i, 1);
    }
  }
  while (lying.length > Q.maxShards) scene.remove(lying.shift().mesh);
}

// shows or hides glass and floor shards in your car and the cars around you
function applyGlassState() {
  const setCar = (list, idx) => {
    const b = brokenGlass[idx];
    for (const m of list) m.visible = !(b && b.has(m.userData.breakId));
  };
  setCar(ownGlass, carIndex);
  for (const s of SIDES) {
    for (let i = 0; i < CARS_EACH_SIDE; i++) setCar(cars[s][i].glass, carIndex + s * (i + 1));
  }
  for (const l of lying) l.mesh.visible = l.car === carIndex;
}

function tryGlass(cx, cy) {
  if (!hasHammer) return false;
  ndc.set((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);

    // the rear cab windshield: only after the rear engine is unlocked
  if (carIndex === TRAIN_CARS - 1 && !rearLocked && !rearGlassBroken) {
    const ws = rearCab.userData.windshield;
    const wh = raycaster.intersectObject(ws, false)[0];
    if (wh && wh.distance <= 2.4) {
      hunter.hear(.36);
      rearGlassHits++;
      shake = 0.2;
      thudSound(0.45);
      if (rearGlassHits >= REAR_GLASS_HITS) {
        shatter(ws);
        ws.visible = false;
        rearGlassBroken = true;
        crashSound();
        toast('The rear glass breaks. There is a way out');
      } else {
        chip(wh.point);
      }
      return true;
    }
  }

  // the engine door has its own logic (key or hammer)
    const live = ownGlass.filter((m) => m.visible &&
    !(carIndex === 0 && m.userData.breakId === 'door:-1') &&                // the front engine door has its own logic
    !(carIndex === TRAIN_CARS - 1 && m.userData.breakId === 'door:1'));     // the rear engine door can't be broken
  const hit = raycaster.intersectObjects(live, false)[0];
  if (!hit || hit.distance > 2.4) return false;

  const id = hit.object.userData.breakId;
  const key = carIndex + ':' + id;
  const g = glassHits[key] || (glassHits[key] = { n: 0, need: 4 + Math.floor(Math.random() * 2) });
  hunter.hear(.36);
  g.n++;
  shake = 0.2;
  thudSound(0.45);
  if (g.n >= g.need) {
    // every pane with this id (a door has two leaves) bursts, then disappears completely
    ownGlass.filter((m) => m.userData.breakId === id && m.visible).forEach(shatter);
    (brokenGlass[carIndex] || (brokenGlass[carIndex] = new Set())).add(id);
    applyGlassState();
    crashSound();
  if (id.startsWith('side:')) startHunt(carIndex, Number(id.split(':')[1])); // a broken passenger door draws the Darkness
  } else {
    chip(hit.point);
  }
  return true;
}

function crashSound() {
  if (!audioCtx || !hissBuffer) return;
  caption('crash', 1.5);
  const now = audioCtx.currentTime;
  const src = audioCtx.createBufferSource();
  src.buffer = hissBuffer;
  const hp = audioCtx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 2500;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.5, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
  src.connect(hp).connect(g).connect(audioCtx.destination);
  src.start(now);
  src.stop(now + 1);
}

// prompts and the small "what you carry" label
const itemPrompt = document.createElement('div');
itemPrompt.style.cssText =
  'position:fixed;bottom:190px;left:0;right:0;text-align:center;color:rgba(255,255,255,.75);' +
  'font:15px system-ui,sans-serif;pointer-events:none;display:none';
document.body.appendChild(itemPrompt);

// ---------- Hands: ( L ) ⇄ ( R ), tap it to swap ----------
const ICONS = resources.icons; // key, hammer, candle, lighter and phones come from js/resources.js


function makeSlot(tag) {
  const el = document.createElement('div');
  el.style.cssText =
    'position:relative;width:38px;height:38px;border-radius:50%;box-sizing:border-box;' +
    'border:1.5px solid rgba(255,255,255,.45);background:rgba(0,0,0,.35);' +
    'display:flex;align-items:center;justify-content:center;font-size:18px';
  const label = document.createElement('span');
  label.textContent = tag;
  label.style.cssText =
    'position:absolute;top:-7px;left:50%;transform:translateX(-50%);font:9px system-ui,sans-serif;' +
    'color:rgba(255,255,255,.55);background:#000;padding:0 3px;border-radius:4px';
  el.icon = document.createElement('span');
  el.append(label, el.icon);
  return el;
}

const slotL = makeSlot('L');
const slotR = makeSlot('R');
const swapIcon = document.createElement('div');
swapIcon.textContent = '⇄';
swapIcon.style.cssText = 'color:rgba(255,255,255,.7);font:18px system-ui,sans-serif';

const invEl = document.createElement('div');
invEl.title = 'Swap hands (Q) / drop (G)';
invEl.style.cssText =
  'position:fixed;top:40px;right:12px;display:none;align-items:center;gap:6px;padding:8px;' +
  'user-select:none;touch-action:none;cursor:pointer;-webkit-tap-highlight-color:transparent';
invEl.append(slotL, swapIcon, slotR);
document.body.appendChild(invEl);

// tap the symbol (or either slot) to swap your hands
// tap the ⇄ symbol to swap hands; tap the L or R circle to drop what is in that hand
invEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  startTrainSound();
  if (slotL.contains(e.target)) dropItem('L');
  else if (slotR.contains(e.target)) dropItem('R');
  else swapHands();
});

function updateItemPrompt() {
  const press = isMobile ? 'Tap' : 'Press E';
  let msg = '';
  const near = bestItem();
  const showNext = !msg && near && nearTmp.length > 1;
  if (!msg && near) msg = `${press} to pick up the ${near.name}${dropWarning(near.id)}`;
  nextBtn.style.display = showNext ? 'block' : 'none';
  if (showNext) nextBtn.textContent = `Next item (${nearTmp.indexOf(near) + 1} of ${nearTmp.length})${isMobile ? '' : '  [R]'}`;
  if (!msg && nearEngineDoor() && facingEngineDoor()) {
        if (hasHammer) msg = `${press} to hit the door · ${doorHits}/${DOOR_HITS}`;
    else msg = 'The engine door is locked. Find something to break it';
  }
  if (!msg && nearRearDoor() && facingRearDoor()) msg = 'This door is locked. It cannot be opened from here';
    if (!msg && nearRearGlass() && facingRearGlass()) {
    msg = journey.speed > CLIMB_MAX_SPEED
      ? `Too fast to climb out. Slow below ${CLIMB_MAX_KMH} km/h`
      : `${press} to climb out`;
  }
  if (!msg && portNearby() && facingPort()) {
    if (torchDocked) msg = `${press} to take the torch from the port${dropWarning()}`;
    else if (holds('torch')) msg = `${press} to put the torch in the charging port`;
  }
  itemPrompt.textContent = msg;
  itemPrompt.style.display = msg ? 'block' : 'none';
}

// ---------- Balance: hold on, or get thrown around ----------
const LURCH_TIME = 0.9;  // how long you stumble before you fall
const PUSH_ACCEL = 3.2;  // how hard a "slide" curve throws you sideways
let vx = 0;              // your sideways speed (momentum)
let lurch = 0;
let fallSide = 1;        // which way you are thrown (+1 = right)
const FALL_TIME = 2.2;   // old "fall down" code still reads these (nothing starts a fall now)
let fallTimer = 0;
let fallAmount = 0;
const holdHint = document.createElement('div');
holdHint.style.cssText =
  'position:fixed;top:60px;left:0;right:0;text-align:center;color:rgba(255,120,120,.9);' +
  'font:16px system-ui,sans-serif;pointer-events:none;display:none';
holdHint.textContent = 'Deep curve! Get to a pole or a handle and hold on';
document.body.appendChild(holdHint);

function showHoldHint() {
  guide.tip('hold', { title: 'Hold on', text: 'Stand next to a pole or handle.', rows: isMobile ? [['Tap', 'Hold on']] : [['H', 'Hold on']] });
  holdHint.textContent = 'Deep curve! Get to a pole or a handle and hold on';
  holdHint.style.display = 'block';
  setTimeout(() => (holdHint.style.display = 'none'), 4000);
}

// you can grab a handle under the two rails, or a pole in the middle
// you can grab a pole, or the handle hanging right above you
function canGrip() {
  for (let i = 0; i < POLES.length; i++) {
    if (Math.hypot(playerX, playerZ - POLES[i]) < 0.6) return true;
  }
  const i = Math.max(0, Math.min(14, Math.round((playerZ + 11) / 1.5)));
  const handleZ = -11 + i * 1.5;
  return Math.hypot(Math.abs(playerX) - 0.7, playerZ - handleZ) < 0.45;
}

// is the pole or handle you could grab in front of you?
function lookingAtGrip() {
  for (let i = 0; i < POLES.length; i++) {
    if (Math.hypot(playerX, playerZ - POLES[i]) < 0.6 && lookingAt(0, 1.2, POLES[i], 0.7)) return true;
  }
  const i = Math.max(0, Math.min(14, Math.round((playerZ + 11) / 1.5)));
  const handleZ = -11 + i * 1.5;
  return Math.hypot(Math.abs(playerX) - 0.7, playerZ - handleZ) < 0.45 &&
    lookingAt(Math.sign(playerX || 1) * 0.7, HANDLE_Y - 0.3, handleZ, 0.6);
}

function thudSound(vol = 0.5) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(120, now);
  osc.frequency.exponentialRampToValueAtTime(40, now + 0.25);
  g.gain.setValueAtTime(vol, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
  osc.connect(g).connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.4);
}

// sword hits a metal pole: a bright ringing clang
function swordClang(vol = 0.5) {
  if (!audioCtx || !hissBuffer) return;
  const now = audioCtx.currentTime;
  const base = 520 + Math.random() * 180;
  [1, 2.76, 5.4, 8.93].forEach((m, i) => {   // metal rings with uneven overtones
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = base * m;
    g.gain.setValueAtTime((vol * 0.22) / (i + 1), now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.4 / (i + 1) + 0.2);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 1.7);
  });
  const src = audioCtx.createBufferSource();  // the sharp "tink" of the hit
  src.buffer = hissBuffer;
  const hp = audioCtx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 3000;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(vol * 0.4, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
  src.connect(hp).connect(g).connect(audioCtx.destination);
  src.start(now);
  src.stop(now + 0.1);
}

// sword dragged along metal: a thin screeching scrape
function swordScrape(seconds = 0.8, vol = 0.3) {
  if (!audioCtx || !hissBuffer) return;
  caption('metal scraping', 1.5);
  const now = audioCtx.currentTime;
  const src = audioCtx.createBufferSource();
  src.buffer = hissBuffer;
  src.loop = true;
  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 4;
  bp.frequency.setValueAtTime(2800, now);
  bp.frequency.exponentialRampToValueAtTime(1200, now + seconds);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(vol, now + 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  src.connect(bp).connect(g).connect(audioCtx.destination);
  src.start(now);
  src.stop(now + seconds + 0.05);
}

// ---------- Stun: a deep curve throws you against the wall ----------
const STUN_TIME = 1.5;   // seconds you can't move
let stunTimer = 0;
let stunSide = 1;        // which wall you hit (+1 = right)

const stunEl = document.createElement('div');
stunEl.style.cssText =
  'position:fixed;inset:0;z-index:45;pointer-events:none;opacity:0;' +
  'background:radial-gradient(ellipse at center, rgba(0,0,0,0) 25%, rgba(0,0,0,.65) 100%)';
document.body.appendChild(stunEl);

function startStun(out) {
  stunTimer = STUN_TIME;
  stunSide = out;
  lurch = 0;
  vx = out * 5;        // thrown hard toward the wall (the wall clamp plays the thud)
  gripActive = false;
  shake = 0.5;
}


function updateBalance(dt, gripping) {
  const strength = Math.abs(deepRaw);
  const out = -Math.sign(deepRaw) || fallSide; // the direction the curve throws you
  if (strength > 0.05) fallSide = out;

  // lying on the floor
  if (fallTimer > 0) {
    fallTimer -= dt;
    vx *= Math.exp(-dt * 2.5); // you slide a little, then stop
    const p = 1 - Math.max(0, fallTimer) / FALL_TIME;
    const down = Math.min(1, p / 0.12);
    fallAmount = down * down * smoothstep((1 - p) / 0.25); // drops like gravity, gets up slowly
    if (fallTimer <= 0) {
      fallTimer = 0;
      fallAmount = 0;
      lurch = 0;
    }
    return;
  }

  // stunned: thrown against the wall, you slide to a stop
  if (stunTimer > 0) {
    stunTimer -= dt;
    vx *= Math.exp(-dt * 4);
    lurch = 0;
    return;
  }

  // holding a pole or handle: you stay steady
  if (gripping) {
    vx *= Math.exp(-dt * 10);
    lurch = Math.max(0, lurch - dt * 2);
    return;
  }

  if (strength > 0.05 && !deepFallFlag) {
    vx += out * strength * PUSH_ACCEL * dt; // kind 1: thrown into the corner
  } else {
    vx *= Math.exp(-dt * 3);                // friction brings you to rest
  }

  if (strength > 0.5 && deepFallFlag) {
    lurch += dt;                             // kind 2: you lose your footing...
    if (lurch >= LURCH_TIME) startStun(out); // ...and get thrown into the wall
  } else {
    lurch = Math.max(0, lurch - dt * 1.5);
  }
}

// ---------- Input ----------

// phones: the joystick replaces the direction buttons, and the keyboard hint is not needed
{ const h = document.getElementById('hint'); if (h) h.style.display = 'none'; }
if (isMobile) {
  const hintEl = document.getElementById('hint');
  if (hintEl) hintEl.style.display = 'none';
  document.querySelectorAll('#controls button[data-dir]').forEach((b) => (b.style.display = 'none'));
}

// ---------- Phone joystick (bottom-left) ----------
const joy = { x: 0, y: 0 };  // -1 to 1. Pushing up gives a negative y, which means walk forward
const JOY_RADIUS = 55;       // how far the knob can move from the centre, in pixels

const joyEl = document.createElement('div');
joyEl.style.cssText =
  'position:fixed;left:28px;bottom:28px;width:130px;height:130px;border-radius:50%;' +
  'background:rgba(255,255,255,.08);border:1.5px solid rgba(255,255,255,.25);' +
  'touch-action:none;user-select:none;-webkit-tap-highlight-color:transparent;' +
  `display:${isMobile ? 'block' : 'none'}`;
const joyKnob = document.createElement('div');
joyKnob.style.cssText =
  'position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;' +
  'background:rgba(255,255,255,.28);border:1.5px solid rgba(255,255,255,.5);pointer-events:none';
joyEl.appendChild(joyKnob);
document.body.appendChild(joyEl);

let joyId = null;

function joyMove(e) {
  const rect = joyEl.getBoundingClientRect();
  let dx = e.clientX - (rect.left + rect.width / 2);
  let dy = e.clientY - (rect.top + rect.height / 2);
  const len = Math.hypot(dx, dy);
  if (len > JOY_RADIUS) {
    dx = (dx / len) * JOY_RADIUS;
    dy = (dy / len) * JOY_RADIUS;
  }
  joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  joy.x = dx / JOY_RADIUS;
  joy.y = dy / JOY_RADIUS;
}

function joyEnd(e) {
  if (e.pointerId !== joyId) return;
  joyId = null;
  joy.x = 0;
  joy.y = 0;
  joyKnob.style.transform = 'translate(0, 0)';
}

joyEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  startTrainSound();
  if (joyId !== null) return;
  joyId = e.pointerId;
  joyEl.setPointerCapture(e.pointerId);
  joyMove(e);
});
joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
joyEl.addEventListener('pointerup', joyEnd);
joyEl.addEventListener('pointercancel', joyEnd);

document.querySelectorAll('#controls button[data-dir]').forEach((btn) => {
  const dir = btn.dataset.dir;
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    buttons[dir] = true;
    startTrainSound();
  });
  const stop = () => (buttons[dir] = false);
  btn.addEventListener('pointerup', stop);
  btn.addEventListener('pointerleave', stop);
  btn.addEventListener('pointercancel', stop);
});

if (torchBtn) {
  torchBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    startTrainSound();
    toggleTorch();
  });
}

// holding on: press H (or tap on a phone) next to a pole or handle
let gripActive = false;

const holdPrompt = document.createElement('div');
holdPrompt.style.cssText =
  'position:fixed;bottom:150px;left:0;right:0;text-align:center;color:rgba(255,255,255,.75);' +
  'font:15px system-ui,sans-serif;pointer-events:none;display:none';
document.body.appendChild(holdPrompt);

function toggleGrip() {
  if (fallTimer > 0 || stunTimer > 0) return false;
  if (!gripActive && !canGrip()) return false;
    if (!gripActive && handR && handL) {
    // both hands are full: the right hand lets go to grab the pole
    const out = handR;
    handR = null;
    placeOnFloor(out, ...spotAhead(1));
    refreshHands();
    toast(`You let go of the ${out} to hold on`);
  }
  gripActive = !gripActive;
  clickSound();
  return true;
}

window.addEventListener('keydown', (e) => {
  if (playerCaught || !gameStarted || opening.active || ending.active || ending2.active || ending3.active) return;
  keys[e.code] = true;
  startTrainSound(); // browsers only allow sound after a key press or click
  if (e.code === 'KeyM' && !e.repeat) toggleMusic();
  if (e.code === 'KeyF' && !e.repeat) toggleTorch();
  if (e.code === 'KeyH' && !e.repeat) toggleGrip();
  if (e.code === 'KeyE' && !e.repeat) pressAt(window.innerWidth / 2, window.innerHeight / 2);
  if (e.code === 'KeyQ' && !e.repeat) swapHands();
  if (e.code === 'KeyG' && !e.repeat) dropItem();
  if (e.code === 'KeyR' && !e.repeat) cycleItem();
  if (e.code === 'KeyC' && !e.repeat) toggleCaptions();
});
window.addEventListener('keyup', (e) => (keys[e.code] = false));
window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
  for (const k in buttons) buttons[k] = false;
});

// look around: only the first finger/pointer drags, so a second touch can't make the view jump
const SENSITIVITY = 0.004;
let dragId = null;
let lastX = 0;
let lastY = 0;
let tapX = 0;
let tapY = 0;
let tapTime = 0;

canvas.addEventListener('pointerdown', (e) => {
  startTrainSound();
  if (dragId !== null) return;
  dragId = e.pointerId;
  lastX = e.clientX;
  lastY = e.clientY;
  tapX = e.clientX; // where the tap started
  tapY = e.clientY;
  tapTime = performance.now();
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== dragId) return;
  yaw -= (e.clientX - lastX) * SENSITIVITY;
  pitch -= (e.clientY - lastY) * SENSITIVITY;
  lastX = e.clientX;
  lastY = e.clientY;
});
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerId !== dragId) return;
  dragId = null;
  // a short tap with almost no movement presses whatever you tapped
  if (Math.hypot(e.clientX - tapX, e.clientY - tapY) < 12 && performance.now() - tapTime < 500) {
    pressAt(e.clientX, e.clientY);
  }
});
canvas.addEventListener('pointercancel', (e) => { if (e.pointerId === dragId) dragId = null; });

// ---------- Resize + automatic quality ----------
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// if the frame rate stays low, render at a lower resolution

let stableWindows = 0;
let fpsFrames = 0;
let fpsTime = 0;
let fpsWarm = 0;   // seconds since the game started drawing
function adaptQuality(rawDt) {
  if (document.hidden || rawDt <= 0 || rawDt > 1) return;
  fpsWarm += rawDt;
  if (fpsWarm < 2) return;
  fpsFrames++;
  fpsTime += rawDt;
  if (fpsTime < 2) return;
  const fps = fpsFrames / fpsTime;
  fpsFrames = 0;
  fpsTime = 0;
  const previous = pixelRatio;
  // Require three stable windows before restoring detail. This avoids rapid cycling.
  if (fps < (Q.fps30 ? 23 : 32)) {
    stableWindows = 0;
    if (pixelRatio > MIN_PIXEL_RATIO) pixelRatio = Math.max(MIN_PIXEL_RATIO, pixelRatio - .2);
    else lagMode = true;
  } else if (fps >= (Q.fps30 ? 28 : 51)) {
    if (++stableWindows >= 3) {
      stableWindows = 0;
      if (lagMode) lagMode = false;
      else pixelRatio = Math.min(MAX_PIXEL_RATIO, pixelRatio + .1);
    }
  } else stableWindows = 0;
  if (previous !== pixelRatio) resize();
}

// ---------- Sound (made with code, no audio files) ----------
let audioCtx = null;
let score, interiorFX;
let musicMuted = false;
try { musicMuted = localStorage.getItem('efd.music') === 'off'; } catch {}
const musicBtn = document.createElement('button');
musicBtn.style.cssText = 'position:fixed;left:12px;top:12px;z-index:50;border:1px solid #97565b;background:#09080bc9;color:#f6e5dc;border-radius:5px;padding:7px 10px;font:600 12px system-ui;touch-action:manipulation';
musicBtn.hidden = true;
function paintMusic() {
  musicBtn.textContent = musicMuted ? '♫ Off' : '♫ On';
  musicBtn.title = 'Music (M)';
  musicBtn.setAttribute('aria-label','Music');
  musicBtn.setAttribute('aria-pressed', String(!musicMuted));
}
function toggleMusic() {
  musicMuted = !musicMuted;
  paintMusic();
  try { localStorage.setItem('efd.music', musicMuted ? 'off' : 'on'); } catch {}
}
paintMusic();
musicBtn.addEventListener('click', () => {
  startTrainSound();
  toggleMusic();
});
document.body.appendChild(musicBtn);
let hissBuffer = null;
let nextClack = 0;
let nextHorn = 0;
let engineGain = null;
let engineLp = null;
let whine = null;
let whineGain = null;
const engineOscs = [];
let engineRevs = 0.35;
let engineLevel = 0;
let rumbleGain = null;
let soundDuck = 1;     // 1 = normal, near 0 = the train falls silent
let duckUntil = 0;
let ambTimer = 20;

const HORN_EVERY_SECONDS = 10;
const TRAIN_VOL = 0.3;   // 1 = old loudness, 0 = silent. Lower = a quieter train

function clack(delay) {
  const start = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'square';
  osc.frequency.value = 70;
  g.gain.setValueAtTime(0.12 * TRAIN_VOL, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + 0.08);
  osc.connect(g).connect(audioCtx.destination);
  osc.start(start);
  osc.stop(start + 0.09);
}

function horn(vol = 1) {
  caption('train horn', 2);
  const now = audioCtx.currentTime;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.18 * vol, now + 0.08);
  g.gain.setValueAtTime(0.18 * vol, now + 1.0);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);

  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 900;

  [311, 392].forEach((f) => {
    const osc = audioCtx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = f;
    osc.connect(lp);
    osc.start(now);
    osc.stop(now + 1.7);
  });
  lp.connect(g).connect(audioCtx.destination);
}

function clickSound() {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'square';
  osc.frequency.value = 1800;
  g.gain.setValueAtTime(0.06, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
  osc.connect(g).connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.05);
}

function controlSound(kind) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = kind === 'round' ? 'sine' : 'square';
  osc.frequency.value = kind === 'round' ? 1200 : kind === 'switch' ? 900 : 160;
  g.gain.setValueAtTime(0.08, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + (kind === 'lever' ? 0.12 : 0.05));
  osc.connect(g).connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.13);
}

// the engine hums everywhere, and gets louder and clearer the closer you are to it
function updateEngineSound(dt) {
  if (!audioCtx || !engineGain) return;
  const fromFront = carIndex * COMP_LENGTH + playerZ + COMP_LENGTH / 2; // negative = inside the engine
  const close = 1 - Math.min(1, Math.max(0, fromFront / 70));
  let level = 0.04 + 0.26 * close * close;
  if (carIndex === 0) level *= 0.65 + 0.35 * doorOpen[-1]; // closed door = muffled
  level *= soundDuck * TRAIN_VOL;
  engineLevel += (level - engineLevel) * Math.min(1, dt * 2);
  engineGain.gain.value = engineLevel;
  engineLp.frequency.value = 260 + 520 * close;
  const r = 0.9 + 0.5 * engineRevs; // the throttle lever makes it rev up
  for (const e of engineOscs) e.osc.frequency.value = e.f * r;
  whine.frequency.value = 520 * (0.8 + 0.9 * engineRevs);
  whineGain.gain.value = 0.012 * TRAIN_VOL * close * close * (0.4 + engineRevs);
}

function doorSound(opening) {
  if (!audioCtx || !hissBuffer) return;
  caption(opening ? 'door hissing open' : 'door sliding shut', 1.5);
  const now = audioCtx.currentTime;

  const src = audioCtx.createBufferSource();
  src.buffer = hissBuffer;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.7;
  filter.frequency.setValueAtTime(opening ? 3800 : 3000, now);
  filter.frequency.exponentialRampToValueAtTime(opening ? 2200 : 1800, now + 0.7);

  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.22, now + 0.1);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);

  src.connect(filter).connect(g).connect(audioCtx.destination);
  src.start(now);
  src.stop(now + 0.8);

  if (!opening) {
    const osc = audioCtx.createOscillator();
    const tg = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now + 0.5);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.65);
    tg.gain.setValueAtTime(0.0001, now + 0.5);
    tg.gain.exponentialRampToValueAtTime(0.25, now + 0.52);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    osc.connect(tg).connect(audioCtx.destination);
    osc.start(now + 0.5);
    osc.stop(now + 0.75);
  }
}

function startTrainSound() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  score = createScore(audioCtx);

  // door hiss noise, made once
  const hissLen = audioCtx.sampleRate;
  hissBuffer = audioCtx.createBuffer(1, hissLen, audioCtx.sampleRate);
  const hd = hissBuffer.getChannelData(0);
  for (let i = 0; i < hissLen; i++) hd[i] = Math.random() * 2 - 1;

  interiorFX = carriageSound(audioCtx, hissBuffer);

  // low rumble
  const len = audioCtx.sampleRate * 2;
  const buffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  const noise = audioCtx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 180;
  const gain = audioCtx.createGain();
  gain.gain.value = 0.6;
  noise.connect(filter).connect(gain).connect(audioCtx.destination);
  noise.start();
  rumbleGain = gain;     // so the rumble can be ducked and follows the speed

  // engine: a deep hum, a slow wobble, and a thin motor whine
engineGain = audioCtx.createGain();
engineGain.gain.value = 0;
engineLp = audioCtx.createBiquadFilter();
engineLp.type = 'lowpass';
engineLp.frequency.value = 300;
engineLp.connect(engineGain).connect(audioCtx.destination);

const wobble = audioCtx.createOscillator();
wobble.frequency.value = 0.4;
const wobbleAmt = audioCtx.createGain();
wobbleAmt.gain.value = 2;
wobble.connect(wobbleAmt);
wobble.start();

[[48, 'sawtooth', 0.45], [96.5, 'triangle', 0.35], [145, 'sine', 0.2]].forEach(([f, type, vol]) => {
  const osc = audioCtx.createOscillator();
  osc.type = type;
  osc.frequency.value = f;
  const g = audioCtx.createGain();
  g.gain.value = vol;
  osc.connect(g).connect(engineLp);
  wobbleAmt.connect(osc.frequency);
  osc.start();
  engineOscs.push({ osc, f });
});

whine = audioCtx.createOscillator();
whine.type = 'sine';
whine.frequency.value = 520;
whineGain = audioCtx.createGain();
whineGain.gain.value = 0;
whine.connect(whineGain).connect(audioCtx.destination);
whine.start();

  // clacks and horn are scheduled from game time (no setInterval)
  nextClack = trackT + 0.9;
  nextHorn = gameTime + HORN_EVERY_SECONDS;
}

function updateSound(t, tt) { // t = real time (horn), tt = the train's own clock (clacks stop when it stops)
  if (!audioCtx) return;
  const mix = {
    muted: musicMuted, over: playerCaught || kill.on || journey.state === 'crashed',
    attack: chase.on || fa.phase !== 'idle' || huntActive(),
    blackout: dark.phase === 'dying' || dark.phase === 'dark',
    tunnel: inTunnel, danger: dangerLevel(),
    seconds: journey.state === 'running' ? journey.eta : Infinity,
    saved: journey.state === 'saved', rescue: rescueOn, arrived: rescueArrived,
    speech: annEl.style.display === 'block' || annAudio.some(a => !a.paused),
    hush: gameTime < duckUntil,
  };
  score.update(mix);
  const dz = failing*5-7.5-playerZ;
  const distance = Math.hypot(playerX,dz,1);
  interiorFX(t, {
    quiet: mix.speech || mix.attack || mix.over || mix.hush || mix.arrived,
    tunnel: inTunnel, moving: journey.speed > 1, duck: soundDuck,
    dark: mix.blackout, fault: t < flickerEnd && carMix < .2 && !blackout,
    pan: (-playerX*Math.cos(yaw)-dz*Math.sin(yaw))/distance, distance,
  });
  if (rumbleGain) rumbleGain.gain.value = 0.6 * TRAIN_VOL * Math.min(1.3, journey.speed / TRAIN_SPEED) * soundDuck;
  if (tt >= nextClack) {
    if (soundDuck > 0.5) { clack(0); clack(0.14); }
    nextClack = tt + 0.9;
  }
  if (t >= nextHorn) {
    if (soundDuck > 0.5) horn(TRAIN_VOL);
    nextHorn = t + HORN_EVERY_SECONDS;
  }
}

// stop the sound when the tab is hidden
document.addEventListener('visibilitychange', () => {
    if (!audioCtx) return;
  if (document.hidden) audioCtx.suspend();
  else if (!ending.active && !ending2.active && !ending3.active) audioCtx.resume();
});

// ---------- Game loop ----------
const clock = new THREE.Clock();
const PLAYER_R = 0.25;
const POLE_R = 0.05;

// ---------- The laugh: only in some games, only at scary moments ----------
const LAUGH_THIS_GAME = Math.random() < 0.5;   // decided once: half of the games never have it
const LAUGH_MAX = 4;                           // at most this many in one game
const laugh = { timer: rand(35, 70), count: 0 };

function updateLaugh(dt) {
  if (!LAUGH_THIS_GAME || !audioCtx || laugh.count >= LAUGH_MAX) return;
  if (playerCaught || kill.on || ending.active || ending2.active || ending3.active) return;
  laugh.timer -= dt;
  if (laugh.timer > 0) return;
  laugh.timer = 0.25;                          // keep checking until the moment is right

  const dim = !anyLight();
  let chance = 0;
  if (dark.phase === 'dark') chance = 0.9;                              // pitch dark blackout
  else if (inTunnel && dim) chance = 0.45;                              // in a tunnel with no light
  else if (huntActive()) chance = 0.4;                                  // near the broken door
  else if (journey.state === 'running' && journey.eta < 45) chance = 0.3; // the crash is close
  else if (rescueOn && !rescueArrived && dim) chance = 0.25;            // waiting for help in the dark
  if (Math.random() > chance) return;

  const side = Math.random() < 0.5 ? -1 : 1;
  laughSound(side * (0.6 + Math.random() * 0.4), 0.16 + 0.12 * rescueProgress());
  laugh.count++;
  laugh.timer = rand(45, 90) * (1 - 0.4 * rescueProgress());
}

const MIN_FRAME_MS = Q.fps30 ? 1000 / 30 : 0;
let lastFrameAt = 0;

function updateGuide(dt) {
  const act = isMobile ? 'Tap' : 'E';

  // the first minute: how to move
  guide.tip('move', isMobile
    ? { title: 'Moving', rows: [['Stick', 'Walk'], ['Drag', 'Look around']] }
    : { title: 'Moving', rows: [['W A S D', 'Walk'], ['Drag / arrows', 'Look around']] });

  // something you can pick up
  const near = bestItem();
  if (near) guide.tip('pickup', {
    title: 'Items',
    text: `${act} to pick it up. You have two hands, so carry two things at most.`,
    rows: isMobile ? [['L / R', 'Tap a circle to drop']] : [['Q', 'Swap hands'], ['G', 'Drop']],
  });

  if (hasTorch) guide.tip('torch', {
    title: 'Torch',
    text: 'It runs on a battery. Save it for when you really need it.',
    rows: isMobile ? [['Button', 'Torch on / off']] : [['F', 'Torch on / off']],
  });

  if (phoneItems.some((it) => holds(it.id))) guide.tip('phone', {
    title: 'Phone',
    text: 'Some phones do not work. Try a different one, and look for a signal sign on the wall.',
  });

  if (carIndex === 0 && playerZ < -11) guide.tip('cab', {
    title: 'Controls',
    text: 'Buttons and levers can be pressed. Their colours change every game.',
  });

  if (journey.state === 'saved') guide.tip('later', {
    title: 'Stay alert',
    text: 'If you hear a warning, turn around and look at it.',
  });

  // Follow actual positions so a dropped tool can be recovered after a fall.
  function findTool(id, label) {
    const { car, group } = resources.get(id);
    const dx = group.position.x - playerX;
    const dz = group.position.z - playerZ;
    const here = car === carIndex;
    return {
      text: here ? label : `${label} · Car ${car + 1}`,
      dir: here ? Math.sign(dz) : Math.sign(car - carIndex),
      bearing: here ? Math.atan2(dx, -dz) : undefined,
    };
  }

  let goal = null;
  if (journey.state === 'running') {
    if (!fa.everTorch && !hasHammer && engineLocked) goal = findTool('torch', 'Pick up the torch');
    else if (engineLocked && !hasHammer) goal = findTool('hammer', 'Find the hammer');
    else if (engineLocked) goal = { text: carIndex ? 'Reach the cab · Car 1' : 'Break the cab door', dir: -1 };
    else goal = { text: 'Send the signal · Front cab', dir: playerZ < -13 && carIndex === 0 ? null : -1 };
  } else if (journey.state === 'saved') {
    if (rescueOn) goal = { text: 'Survive until help arrives', dir: null };
    else if (!rearLocked) goal = { text: 'Explore the rear cab', dir: carIndex === TRAIN_CARS-1 ? null : 1 };
    else if (powerOn) goal = { text: 'Find a phone and call for help', dir: null };
    else goal = { text: 'Restore power or unlock the rear cab', dir: null };
  }
  guide.setObjective(goal);

  guide.update(dt, { yaw });
}

function animate() {
  requestAnimationFrame(animate);

  const nowMs = performance.now();
  if (MIN_FRAME_MS && nowMs - lastFrameAt < MIN_FRAME_MS - 2) return;
  lastFrameAt = nowMs;

  const rawDt = clock.getDelta();
  if (isPortraitPhone()) return; // upright phone: the "turn sideways" screen is showing, game paused
  if (!gameStarted) return;      // the home screen is showing: the game has not started yet
  musicBtn.hidden = opening.active || ending.active || ending2.active || ending3.active ||
    playerCaught || kill.on || journey.state === 'crashed';
  joyEl.style.display = isMobile && !opening.active && !ending.active && !ending2.active && !ending3.active ? 'block' : 'none';
    if (opening.active || ending.active || ending2.active || ending3.active) {
    ccBtn.style.display = 'none';
    candleBtn.style.display = 'none';
    nextBtn.style.display = 'none';
    jumpBtn.style.display = 'none';
  }
  if (opening.active) { opening.update(rawDt); return; }
  if (playerCaught) { renderDeath(Math.min(rawDt,.07)); return; }

  if (ending.active) {
    const edt = Math.min(rawDt, 0.05);
    gameTime += edt;
    trackDt = (edt * ending.trainSpeed) / TRAIN_SPEED;   // the train slows down, the outside slows with it
    trackT += trackDt;
    outside.update(trackDt, edt);
    updateShards(edt);
    updateCabView(trackT, trackDt, gameTime, edt);       // the rear track keeps sliding
    ending.update(edt);
    renderer.render(scene, camera);
    return;
  }

    if (ending2.active) {
    const edt = Math.min(rawDt, 0.05);
    gameTime += edt;
    ending2.update(edt);
    renderer.render(scene, camera);
    return;
  }

   if (ending3.active) {
    const edt = Math.min(rawDt, 0.05);
    gameTime += edt;
    trackDt = (edt * ending3.trainSpeed) / TRAIN_SPEED;  // the outside moves at the train's slow speed
    trackT += trackDt;
    outside.update(trackDt, edt);
    ending3.update(edt);
    darkness.update(gameTime);
    renderer.render(scene, camera);
    return;
  }

  const dt = Math.min(rawDt, 0.05);
  gameTime += dt;
  const t = gameTime;
  const tt = trackT;
  journey.update(dt);                              // speed, levers, countdown
  trackDt = (dt * journey.speed) / TRAIN_SPEED;    // the train's own clock moves with its speed
  trackT += trackDt;
  updateLights(dt);

  // arrow keys look around (speed uses dt, so it's the same on every screen)
  if (keys.ArrowLeft) yaw += 1.8 * dt;
  if (keys.ArrowRight) yaw -= 1.8 * dt;
  if (keys.ArrowUp) pitch += 1.8 * dt;
  if (keys.ArrowDown) pitch -= 1.8 * dt;
  pitch = Math.max(-1.2, Math.min(1.2, pitch));

  updateTunnelLights(trackT);
    outside.update(trackDt, dt);
    updateShards(dt);
    darkness.setThreat(rescueProgress());   // hidden: the Darkness gets worse while you wait for help
    resources.update(t, carIndex);
  updateItemPrompt();
  updatePort(t);
  updateEmergency(dt);
  updateRescue(dt);
  updateCurve(trackT, dt);
  updateDeepWarning(trackT);
       // you let go if you walk away, start walking, or fall
    const wantsToMove =
    buttons.forward || buttons.back || buttons.left || buttons.right ||
    keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD ||
    Math.hypot(joy.x, joy.y) > 0.15;
  if (gripActive && (!canGrip() || fallTimer > 0 || wantsToMove)) gripActive = false;
  const gripping = gripActive;
  updateBalance(dt, gripping);

    // stun look: blurred, dark edges, fades out over the last 0.5 s
  const stunP = stunTimer > 0 ? Math.min(1, stunTimer / 0.5) : 0;
  stunEl.style.opacity = String(stunP);
  canvas.style.filter = stunP > 0.01 && !lagMode && gfx !== 'low' ? `blur(${(stunP * 6).toFixed(1)}px)` : '';

  // the prompt only appears next to a pole or handle
    if (fallTimer <= 0 && (gripActive || (canGrip() && lookingAtGrip()))) {
    holdPrompt.textContent = gripActive
  ? 'Holding on. Walk to let go'
  : `${isMobile ? 'Tap' : 'Press H'} to hold on${handR && handL ? ` (your ${handR} drops)` : ''}`;
    holdPrompt.style.display = 'block';
  } else {
    holdPrompt.style.display = 'none';
  }
  updateTrain(trackT, t);
  updateCabView(trackT, trackDt, t, dt);
  updateEngineSound(dt);
  updateDoors(dt);
  updateSideDoors(dt);
  updateExitBlock(dt);
  updateFlicker(t, dt);
  updateTorch(dt, t);
  updateCandle(dt, t);
  updateCandleButton();
  updateJumpButton();
  updateHunt(dt);
  updateStalker(dt);
  updateGripWatch(dt);
  updateGhostSounds(dt);
  updateAmbience(dt);
  updateLaugh(dt);
  updateAnnouncements(dt);
  updateBlackout(dt);
  updateWindowFigure(dt);
  updateFront(dt);
  darkness.update(t);
  updateHeart(dt);
  updateGuide(dt);
  updateCaptions(dt);
  swingHandles(ownHandles, curveAmount, t);

  // walking, relative to where you look
    const jm = Math.hypot(joy.x, joy.y);
  const jx = jm > 0.15 ? joy.x : 0; // a small dead zone, so a resting thumb doesn't drift
  const jy = jm > 0.15 ? joy.y : 0;
  const f = (buttons.forward || keys.KeyW ? 1 : 0) - (buttons.back || keys.KeyS ? 1 : 0) - jy;
  const r = (buttons.right || keys.KeyD ? 1 : 0) - (buttons.left || keys.KeyA ? 1 : 0) + jx;
    if ((f || r) && !gripping && fallTimer <= 0 && stunTimer <= 0 && !playerCaught) {
    const mag = Math.min(1, Math.hypot(f, r)); // a gentle push walks slower, a full push is full speed
    const sp = (3 * (fa.phase === 'run' ? RUN_BOOST : 1) * dt * mag) / Math.hypot(f, r);
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    playerX += (fx * f + rx * r) * sp;
    playerZ += (fz * f + rz * r) * sp;
    stepDist += 3 * (fa.phase === 'run' ? RUN_BOOST : 1) * dt * mag;   // how far you walked
    const stride = fa.phase === 'run' ? 0.9 : 0.75;
    if (stepDist >= stride) { stepDist -= stride; footstep(fa.phase === 'run'); }
  }
    // deep curve: you are pushed to the outside of the turn
      playerX += vx * dt;

  // stay in the aisle (seat edge is at 1.3 m)
  // walls: you can only leave through an open door, and the door gap is narrower than the aisle
// walls: you can only leave through an open door
const zMin = canGo(-1) ? -Infinity : canEnterCab(-1) ? -CAB_LIMIT : -12;
const zMax = canGo(1) ? Infinity : canEnterCab(1) ? CAB_LIMIT : 12;
const edge = Math.abs(playerZ);
let xLimit = 1.05;
if (edge > 10.8) xLimit = Math.max(0.45, 1.05 - (edge - 10.8) * 0.75); // the door gap
if (edge > 12.7) xLimit = Math.min(cabHalfW(edge - CAB_JOINT) - 0.25, 0.45 + (edge - 12.7) * 2); // the cab widens
playerX = Math.max(-xLimit, Math.min(xLimit, playerX));
  // thrown against the seats or the wall
  if (Math.abs(playerX) >= xLimit - 0.001 && Math.abs(vx) > 0.01 && Math.sign(vx) === Math.sign(playerX)) {
    if (Math.abs(vx) > 2) thudSound(0.3);
    vx = 0;
  }
playerZ = Math.max(zMin, Math.min(zMax, playerZ));

  // poles push you around them
  for (let i = 0; i < POLES.length; i++) {
    const dx = playerX || 0.0001;
    const dz = playerZ - POLES[i];
    const dist = Math.hypot(dx, dz);
    const minDist = PLAYER_R + POLE_R;
    if (dist < minDist) {
      const k = minDist / dist;
      playerX = dx * k;
      playerZ = POLES[i] + dz * k;
    }
  }

  // the two driver seats are solid
if (edge > 13.5) {
  const sz = Math.sign(playerZ) * SEAT_Z;
  for (const sx of [-0.6, 0.6]) {
    const dx = playerX - sx;
    const dz = playerZ - sz;
    const dist = Math.hypot(dx, dz);
    const minD = PLAYER_R + 0.28;
    if (dist < minD && dist > 0.0001) {
      playerX = sx + (dx / dist) * minD;
      playerZ = sz + (dz / dist) * minD;
    }
  }
}

  if (playerZ > 12.5 && canGo(1)) switchCar(1);
else if (playerZ < -12.5 && canGo(-1)) switchCar(-1);

  // train sway and rumble
  camera.position.x = playerX + Math.sin(t * 1.3) * 0.015;
  camera.position.y = 1.6 + Math.sin(t * 9) * 0.006 + Math.sin(t * 2.1) * 0.01;
  camera.position.z = playerZ;
  camera.rotation.z = Math.sin(t * 1.1) * 0.006 + curveAmount * 0.025;
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;

    // stumble, then fall
    // stumble, then fall
  const stumble = fallTimer > 0 ? 0 : Math.min(1, lurch / LURCH_TIME);
  camera.position.x += fallSide * 0.45 * fallAmount;
  camera.position.y -= 1.25 * fallAmount;
  camera.rotation.z += -fallSide * (0.14 * stumble + 1.1 * fallAmount) + Math.sin(t * 17) * 0.015 * stumble - vx * 0.012;
  camera.rotation.x -= 0.3 * fallAmount;

    // stun: head knocked toward the wall, then it wobbles and settles
  if (stunTimer > 0) {
    const p = stunTimer / STUN_TIME;                 // 1 at the hit, 0 at the end
    const hit = Math.min(1, (1 - p) / 0.1);          // quick snap in the first 0.15 s
    camera.rotation.z += -stunSide * 0.18 * hit * p;
    camera.position.x += stunSide * 0.08 * hit * p;
    camera.rotation.x += Math.sin(t * 14) * 0.03 * p;
  }

    // screen shake when you hit the door
  if (shake > 0) {
    shake -= dt;
    camera.position.y += Math.sin(t * 70) * 0.03 * shake;
    camera.rotation.z += Math.sin(t * 90) * 0.04 * shake;
  }

  const hk = heartKick();                 // the view thumps with your heart
  camera.position.y -= 0.018 * hk;
  camera.rotation.x += 0.01 * hk;

  if (playerCaught) { renderDeath(0); return; }
  camera.rotation.z += ambush.recoil.roll;
  camera.rotation.x += ambush.recoil.pitch;

  updateSound(t, trackT);
  renderer.render(scene, camera);
  adaptQuality(rawDt);
}

// true = Play goes straight into the game. false = Play starts the intro first.
const FAST_START = true;
const skipParam = new URLSearchParams(location.search).has('skip');
let gameStarted = skipParam;   // while false, the game waits behind the home screen

// the intro is built only when the player asks for it, so it never covers the game
let opening = { get active() { return false; }, update() {}, start() {} };

function startGame() {
  startTrainSound();           // the Play tap lets the browser start the sound
  try { renderer.compile(scene, camera); } catch (e) { /* compiled on the first frame instead */ }
  gameStarted = true;
}

function startIntro() {
  gameStarted = true;          // the game itself stays paused while the opening runs
  opening = createOpening({
    musicMuted,
    onDone: startGame,
    renderer,
    mergeGeometries,
    hud,                                          // hides the "Compartment 5 / 8" label during the intro
    warm: () => renderer.compile(scene, camera),  // compiles the game's shaders while the screen is black
  });
  opening.start();
}

// home screen (not shown when ?skip is in the URL)
if (!skipParam) {
  import('./home.js?v=3').then(({ createHome }) =>
    createHome({ quality: gfx, onPlay: () => (FAST_START ? startGame() : startIntro()), onIntro: startIntro })
  );
}

const ending = createEnding({
  scene,
  camera,
  host: compartment,
  darkness,
  zRear: CAB_JOINT + CAB_LEN,
  hideEls: [hud, toastEl, itemPrompt, holdPrompt, holdHint, callEl, capEl, batteryEl, invEl, document.getElementById('controls')],
});

const ending2 = createEnding2({
  scene,
  camera,
  darkness,
  outside,
  hideEls: [hud, toastEl, itemPrompt, holdPrompt, holdHint, callEl, capEl, batteryEl, invEl, joyEl, document.getElementById('controls')],
});

const ending3 = createEnding3({
  scene,
  camera,
  darkness,
  outside,
  hideEls: [hud, toastEl, itemPrompt, holdPrompt, holdHint, callEl, capEl, batteryEl, invEl, joyEl, document.getElementById('controls')],
});

skinHud({
  isMobile,
  hud,
  toast: toastEl,
  battery: batteryEl,
  hands: invEl,
  joy: joyEl,
  itemPrompt,
  holdPrompt,
  callEl,
  annEl,
  warnEl,
  holdHint,
  candleBtn,
  nextBtn,
  jumpBtn,
});

// start last, so everything above (including the sound variables) already exists
animate();