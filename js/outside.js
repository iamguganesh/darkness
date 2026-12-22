import { horizon, makeRain } from './night.js?v=5';
// js/outside.js
// The world outside the train. It is cut into 96 m segments that slide past on a conveyor.
// Each segment shows one SCENE (subway, forest, bridge...). A scene brings its own ground, tracks and scenery.
// Every scene is built ONCE; only 3 segments exist at a time and they are recycled behind the train.
// It knows nothing about the train. main.js calls update() every frame with how far the train's clock moved.
import * as THREE from 'three';

const SIDES = [-1, 1];
const GROUND_Y = -1.1;      // the ground outside (the rails sit just above it)
const RAIL_Y = -1.0;
const SLEEPER_Y = -1.04;
const SLEEPER_STEP = 1.5;   // metres between two sleepers (wide, so they don't strobe at high speed)
const GROUND_TILE = 3;      // metres covered by one tile of the gravel texture
const BIG_PERIOD = 48;      // subway lamps repeat every 48 m
const TRACK_X = [4.3, 7.6]; // the subway's parallel tracks on each side
const PILLAR_X = 10.5;

// ---- the conveyor ----
const SEG_LEN = 96;         // length of one segment (metres)
const SLOTS = 3;            // segments alive at once
const SEG_REACH = 60;       // how far behind the train a segment is kept before it jumps to the front
const SEG_SHOW = 75;        // a segment is drawn only if some of it is within this distance (the fog hides the rest)

// how many segments in a row one scene lasts (min, max). At 110 km/h one segment is about 3 seconds.
const RUN = { tunnel: [6, 10], forest: [6, 10], bridge: [4, 6] };
const FORCE_ZONE = null;    // test only: 'tunnel', 'forest' or 'bridge' shows that scene all the time (null = normal)

// ---------- small helpers ----------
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

// dark gravel with small light speckles
function groundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#1b2127';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 500; i++) {
    const v = 28 + Math.random() * 40;
    g.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    const s = 1 + Math.random() * 3;
    g.fillRect(Math.random() * 128, Math.random() * 128, s, s);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// gives a shape one colour, so many shapes can be merged into one mesh
function paint(geo, color) {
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

const box = (list, w, h, d, color, x, y, z) =>
  list.push(paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color));
const flat = (list, w, d, color, x, y, z) =>
  list.push(paint(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z), color));

// one track: gravel bed, two rails, sleepers. Everything stays inside z = -48 .. 48, so segments never overlap.
function addTrack(list, x) {
  flat(list, 3.4, SEG_LEN, 0x161b20, x, GROUND_Y + 0.01, 0);
  [-0.72, 0.72].forEach((o) => box(list, 0.1, 0.1, SEG_LEN, 0x5a6671, x + o, RAIL_Y, 0));
  for (let k = -32; k < 32; k++) box(list, 2.7, 0.12, 0.24, 0x242a30, x, SLEEPER_Y, k * SLEEPER_STEP);
}

const groundPlane = (width) =>
  new THREE.PlaneGeometry(width, SEG_LEN).rotateX(-Math.PI / 2).translate(0, GROUND_Y, 0);

const mergeSolid = (ctx, list) => new THREE.Mesh(ctx.mergeGeometries(list), ctx.solidMat);

// ---------- scene 1: the dark subway (one segment, centred on z = 0) ----------
function buildTunnel(ctx) {
  const g = new THREE.Group();
  const half = SEG_LEN / 2;
  g.add(new THREE.Mesh(groundPlane(60), ctx.groundMat));

  const solid = [];
  const pools = [];
  TRACK_X.forEach((tx) => SIDES.forEach((s) => addTrack(solid, s * tx)));

  horizon(g,true);
  for (const side of SIDES) {
    for(const y of [.35,.55,3.8,4.15]) box(solid,.12,.13,SEG_LEN,0x465560,side*10,y,0);
    for(let z=-48; z<48; z+=12){
      box(solid,.85,8.1,.8,0x303e48,side*PILLAR_X,2.95,z);
      box(solid,1.2,.85,1.15,0x192025,side*PILLAR_X,-.68,z);
      for(let i=0;i<3;i++) box(solid,.86,.12,.81,0xb88a42,side*PILLAR_X,.52+i*.27,z);
      box(solid,1.9,.64,1.2,0x28343d,side*PILLAR_X,5.95,z);
    }
    for(let z=-40; z<48; z+=48){
      box(solid,.15,3.6,.14,0x485461,side*5.95,.65,z);
      box(solid,.44,1.04,.6,0x13181b,side*5.95,1.97,z);
      box(solid,.1,.22,.24,0xff321a,side*5.72,2.2,z);
      const lamp=new THREE.Sprite(ctx.signal);
      lamp.position.set(side*5.61,2.2,z);
      lamp.scale.setScalar(3.5);
      g.add(lamp);
    }
  }

  // lamps: each one touches its pillar
  for (let z = -half; z < half; z += BIG_PERIOD) {
    SIDES.forEach((s) => {
      const lx = s * (PILLAR_X - 0.525);
      box(solid, 0.25, 0.25, 1.6, 0xffd9a0, lx, 5.4, z);
      pools.push(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2).translate(s * (PILLAR_X - 1), GROUND_Y + 0.02, z));
      const halo = new THREE.Sprite(ctx.haloMat);
      halo.position.set(lx, 5.4, z);
      halo.scale.set(6, 6, 1);
      g.add(halo);
    });
  }

  g.add(mergeSolid(ctx, solid), new THREE.Mesh(ctx.mergeGeometries(pools), ctx.poolMat));
  return g;
}

// ---------- scene 2: a living night forest (one segment, centred on z = 0) ----------
// Single track (the train's own, drawn by the cab), trees on both sides, black all around.
const TREE_MIN_X = 4.2;      // closest a trunk may be to the centre line
function addTree(list,x,z,size) {
  const h=size*6.8;
  const bark=Math.random()>.5?0x1a2024:0x11181c;
  list.push(paint(new THREE.CylinderGeometry(.024,.21*size,h,6,1,true)
    .translate(x,GROUND_Y+h/2,z),bark));
  for(let j=0;j<9;j++) {
    const angle=(j%2?1:-1)*(.64+Math.random()*.8);
    const len=(1.8-j*.13)*size;
    const y=GROUND_Y+h*(.31+j*.072);
    const branch=new THREE.CylinderGeometry(.007,.064,len,4,1,true)
      .translate(0,len/2,0).rotateX(angle).translate(x,y,z);
    list.push(paint(branch,bark));
    if(j%2) list.push(paint(new THREE.CylinderGeometry(.002,.03,len*.58,4,1,true)
      .translate(0,len*.29,0).rotateX(angle*.36)
      .translate(x,y+len*.48*Math.cos(angle),z+len*.48*Math.sin(angle)),bark));
  }
}

function buildForest(ctx) {
  const g = new THREE.Group();
  const half = SEG_LEN / 2;

  horizon(g);
  // a dark forest floor (the same gravel picture, tinted dark green)
  g.add(new THREE.Mesh(
    groundPlane(60),
    new THREE.MeshBasicMaterial({ map: ctx.groundMat.map, color: 0x3c4a3e })
  ));

  const solid = [];
  flat(solid, 3.4, SEG_LEN, 0x161b20, 0, GROUND_Y + 0.01, 0); // the gravel bed under the train's own track

    // trees on both sides: more of them close to the track, fewer far away
  SIDES.forEach((s) => {
    for (let i = 0; i < 53; i++) {
      const dx = TREE_MIN_X + Math.random() * 11; // distance from the centre line
      const z = -half + Math.random() * SEG_LEN;
      const size = 0.8 + Math.random() * 0.9;
      addTree(solid, s * dx, z, size);
    }
  });
  g.add(mergeSolid(ctx, solid));
  return g;
}

// ---------- scene 3: a bridge (one segment, centred on z = 0) ----------
// Two lanes (the train's own and one more), a girder on each side, pole lights, and only darkness below.
const DECK_HALF = 9;   // the deck is 18 m wide
const LANE2_X = 4.6;   // the second lane, on the right

function buildBridge(ctx) {
  const g = new THREE.Group();
  const half = SEG_LEN / 2;
  const solid = [];
  const pools = [];

  horizon(g,false,true);
  for(const side of SIDES) for(let z=-48;z<48;z+=6){
    const angle=(z/6)%2 !== 0 ? .96 : -.96;
    solid.push(paint(new THREE.BoxGeometry(.19,7.28,.23).rotateX(angle)
      .translate(side*DECK_HALF,1.5,z+3),0x40505c));
  }
  // the deck: a slab whose top is the ground level, with a gravel bed under the train's own track
  box(solid, DECK_HALF * 2, 0.6, SEG_LEN, 0x1b2127, 0, GROUND_Y - 0.3, 0);
  flat(solid, 3.4, SEG_LEN, 0x161b20, 0, GROUND_Y + 0.01, 0);
  addTrack(solid, LANE2_X);

  // a girder on each side: a low wall, a top beam and a post every 6 m
  SIDES.forEach((s) => {
    box(solid, 0.5, 0.8, SEG_LEN, 0x232b33, s * DECK_HALF, GROUND_Y + 0.4, 0);
    box(solid, 0.4, 0.4, SEG_LEN, 0x2a3440, s * DECK_HALF, GROUND_Y + 5, 0);
    for (let z = -half; z < half; z += 6) box(solid, 0.3, 5, 0.3, 0x2a3440, s * DECK_HALF, GROUND_Y + 2.5, z);
  });

  // pole lights: one every 24 m, switching sides, so each side has one every 48 m
  for (let z = -half, i = 0; z < half; z += 24, i++) {
    const s = i % 2 ? 1 : -1;
    const lx = s * 7.925;                                         // the lamp touches its pole
    box(solid, 0.25, 7.5, 0.25, 0x2a3440, s * 8.2, GROUND_Y + 3.75, z);
    box(solid, 0.3, 0.25, 1.6, 0xffd9a0, lx, GROUND_Y + 7.3, z);
    pools.push(new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI / 2).translate(s * 5.5, GROUND_Y + 0.02, z));
    const halo = new THREE.Sprite(ctx.haloMat);
    halo.position.set(lx, GROUND_Y + 7.3, z);
    halo.scale.set(6, 6, 1);
    g.add(halo);
  }

  g.add(mergeSolid(ctx, solid), new THREE.Mesh(ctx.mergeGeometries(pools), ctx.poolMat));
  return g;
}

// ---------- scene 4: a station (only for the second ending, it never appears by chance) ----------
// A platform on both sides of the train. The platform top is at the train's floor level, so the doors open straight onto it.
const PLAT_EDGE = 2.3;    // the platform edge is this far from the centre line (the train is 2.1 m wide)
const PLAT_WIDTH = 8.7;   // the platform reaches out to x = 11

function buildStation(ctx) {
  const g = new THREE.Group();
  const half = SEG_LEN / 2;
  const solid = [];
  const pools = [];

  g.add(new THREE.Mesh(groundPlane(60), ctx.groundMat));
  flat(solid, 3.4, SEG_LEN, 0x161b20, 0, GROUND_Y + 0.01, 0); // the gravel bed under the train

  SIDES.forEach((s) => {
    const cx = s * (PLAT_EDGE + PLAT_WIDTH / 2);
    box(solid, PLAT_WIDTH, 1.1, SEG_LEN, 0x2b3138, cx, -0.55, 0);                // the platform
    box(solid, 0.45, 0.03, SEG_LEN, 0x8a7424, s * (PLAT_EDGE + 0.25), 0.015, 0);  // the yellow safety strip
    box(solid, 0.5, 9, SEG_LEN, 0x10161c, s * 11.25, 3.4, 0);                    // the station wall at the back
    box(solid, PLAT_WIDTH, 0.3, SEG_LEN, 0x1d242c, cx, 4.8, 0);                  // the roof over the platform
    for (let z = -half; z < half; z += 12) {
      // Empty benches and a framed, shuttered service entrance.
      box(solid,.55,.1,3,0x6f5141,s*7,.51,z+4);
      box(solid,.09,.55,3,0x735847,s*7.24,.84,z+4);
      for(const off of [-1,1]) box(solid,.43,.48,.08,0x36444d,s*7,.24,z+4+off);
      box(solid,.18,2.85,2.7,0x42505a,s*10.86,1.43,z+8);
      box(solid,.15,2.65,2.45,0x181f26,s*10.74,1.33,z+8);
      box(solid,.16,.11,.69,0xb43422,s*10.7,3,z+8);
      box(solid, 0.4, 4.65, 0.4, 0x2a3440, s * 9.6, 2.325, z);                   // a column
      box(solid, 0.3, 0.12, 2.2, 0xfff0d0, s * 5.5, 4.59, z + 6);                // a light tube under the roof
    }
    for (let z = -half; z < half; z += 24) {
      pools.push(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2).translate(s * 6, 0.02, z + 6)); // light on the platform
    }
    for (let z = -half; z < half; z += 48) {
      const halo = new THREE.Sprite(ctx.haloMat);                                // a soft glow, only a few of them
      halo.position.set(s * 5.5, 4.4, z + 6);
      halo.scale.set(7, 7, 1);
      g.add(halo);
    }
  });

  g.add(mergeSolid(ctx, solid), new THREE.Mesh(ctx.mergeGeometries(pools), ctx.poolMat));
  return g;
}

export function createOutside({ scene, mergeGeometries, refSpeed = 15, low = false }) {
  const group = new THREE.Group();
  scene.add(group);
  const glowTex = glowTexture();

  // shared materials
  const groundTex = groundTexture();
  groundTex.repeat.set(60 / GROUND_TILE, SEG_LEN / GROUND_TILE);
  const ctx = {
    mergeGeometries,
    glowTex,
    signal: new THREE.SpriteMaterial({map:glowTex,color:0xff1c09,transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false}),
    groundMat: new THREE.MeshBasicMaterial({ map: groundTex, color: 0xb0bcc8 }),
    solidMat: new THREE.MeshBasicMaterial({ vertexColors: true }),
    haloMat: new THREE.SpriteMaterial({
      map: glowTex, color: 0xffc27a, opacity: 0.55, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
    poolMat: new THREE.MeshBasicMaterial({
      map: glowTex, color: 0xff9a3a, transparent: true, opacity: 0.12,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  };

  // ---- the scenes, each built once (later steps add the forest and the bridge here) ----
    const protos = {
    tunnel: buildTunnel(ctx),
    forest: buildForest(ctx),
    bridge: buildBridge(ctx),
    station: buildStation(ctx),
  };

  // ---- which scene each segment shows: runs of several segments, a random scene each time ----
  const zoneList = [];
  let lastZone = null;
    function zoneFor(n) {
    if (FORCE_ZONE) return FORCE_ZONE;
    if (n < 0) return 'tunnel';
    while (zoneList.length <= n) {
      let name = 'tunnel';
      let len = 10; // the game always starts in the subway
      if (lastZone) {
        const others = Object.keys(protos).filter((k) => k !== lastZone && RUN[k]); // the station has no RUN entry, so it never comes up by chance
        name = others.length ? others[Math.floor(Math.random() * others.length)] : lastZone;
        const [a, b] = RUN[name];
        len = a + Math.floor(Math.random() * (b - a + 1));
      }
      for (let i = 0; i < len; i++) zoneList.push(name);
      lastZone = name;
    }
    return zoneList[n];
  }

  // ---- the conveyor: SLOTS segments, each holding a copy of every scene (only one is visible) ----
  const slots = [];
  for (let i = 0; i < SLOTS; i++) {
    const slotGroup = new THREE.Group();
    const zones = {};
    for (const name in protos) {
      const copy = protos[name].clone(); // shares geometry and materials, so it costs almost nothing
      copy.visible = false;
      slotGroup.add(copy);
      zones[name] = copy;
    }
    slotGroup.visible = false;
    group.add(slotGroup);
    slots.push({ group: slotGroup, zones, n: null });
  }

  const setZone = (slot, name) => {
    for (const k in slot.zones) slot.zones[k].visible = k === name;
  };

  let locked = null; // the ending freezes the scenery to one scene
  let dist = 0;      // metres the train has travelled

  const rain = makeRain(group,low);
  const api = {
    group,

    // trackDt = how much of the train's own clock passed this frame (it is 0 when the train is stopped)
    update(trackDt, elapsed=trackDt) {
      dist += refSpeed * trackDt;
      rain(api.zone(),dist,elapsed,elapsed>0 ? refSpeed*trackDt/elapsed : 0);

      // segment n sits at z = dist - n * SEG_LEN: n = 0 starts under the train, bigger n is further ahead
      const first = Math.floor((dist - SEG_REACH) / SEG_LEN);
      for (let n = first; n < first + SLOTS; n++) {
        const slot = slots[((n % SLOTS) + SLOTS) % SLOTS];
        if (slot.n !== n) {
          slot.n = n;
          setZone(slot, locked || zoneFor(n)); // this slot just got a new segment
        }
        const z = dist - n * SEG_LEN;
        slot.group.position.z = z;
        slot.group.visible = Math.abs(z) < SEG_LEN / 2 + SEG_SHOW;
      }
    },

    // the scene your own compartment is passing right now: 'tunnel', 'forest' or 'bridge'
    zone() {
      return locked || zoneFor(Math.floor((dist + SEG_LEN / 2) / SEG_LEN));
    },

    // the ending: every segment becomes the scene just behind the rear of the train, and stays that way
    lock() {
      locked = zoneFor(Math.floor((dist + 23) / SEG_LEN));
      for (const slot of slots) setZone(slot, locked);
    },

        // metres of travel so far (main.js uses it to time the braking)
    distance() { return dist; },

    // the second ending: puts a station (3 segments, 288 m) where the train will stop.
    // minAhead = the least number of metres of travel before the stop.
    // Returns the travel distance at which the player's compartment sits in the middle of the platform.
    planStation(minAhead) {
      const nS = Math.ceil((dist + minAhead) / SEG_LEN);
      zoneFor(nS + 1); // makes sure the list reaches that far
      for (let n = nS - 1; n <= nS + 1; n++) zoneList[n] = 'station';
      for (const slot of slots) {
        if (slot.n !== null && slot.n >= nS - 1 && slot.n <= nS + 1) setZone(slot, 'station');
      }
      return nS * SEG_LEN;
    },
  };

  api.update(0); // set up the first frame
  return api;
}