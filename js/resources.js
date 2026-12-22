// js/resources.js
// Every item you can pick up lives here: its look, name, icon, where it starts, how far you can reach it.
//
// HOW TO ADD A NEW ITEM
//   1. write a make function that returns a THREE.Group (the model), like makeKey below
//   2. add one entry to buildDefs() at the bottom: id, name, icon, make, place
//   3. in main.js decide what it DOES (for example: if (holds('medkit')) ...)
//
// This file knows nothing about hands, doors, the torch battery or the phone call.
import * as THREE from 'three';

// ---------- Test switches ----------
const ITEM_TEST = false;     // true = the key lies on the floor near your start
const CLUE_TEST = false;     // true = candle and lighter lie near your start
const HAMMER_CAR = 3;        // compartment 4 (the first compartment is number 0)
const HAMMER_RANDOM = false; // true = the hammer is in a random compartment

// Reserve the first seat ahead for the torch.
const SEAT_SPOTS = [-10, -8.5, -7, 5.5, 7, 8.5, 10];
const randomCar = (n) => Math.floor(Math.random() * n);
const randomTurn = () => Math.random() * 6.28;

// a random spot: on a seat, or on the floor of the aisle
function randomSpot({ seatChance = 0.5, seatX = 1.6, seatY = 0.5 } = {}) {
  if (Math.random() < seatChance) {
    return {
      x: (Math.random() < 0.5 ? -1 : 1) * seatX,
      y: seatY,
      z: SEAT_SPOTS[Math.floor(Math.random() * SEAT_SPOTS.length)],
    };
  }
  return { x: (Math.random() - 0.5) * 1.6, y: 0.02, z: (Math.random() - 0.5) * 18 };
}

// ---------- Models (each one returns a THREE.Group) ----------
// marker(g, x, y, color) adds the small pulsing dot, so you can spot the item in the dark

function makeKey(marker) {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9b24a, metalness: 0.8, roughness: 0.3 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 14), gold);
  ring.rotation.x = Math.PI / 2; // lies flat
  ring.position.x = -0.07;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.012), gold);
  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.03), gold);
  tooth1.position.set(0.04, 0, 0.012);
  const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.022), gold);
  tooth2.position.set(0.02, 0, 0.009);
  g.add(ring, shaft, tooth1, tooth2);
  marker(g, 0, 0.06);
  return g;
}

// built to stick out of a wall in the +x direction; the group is turned for the other wall
function makeHammer(marker) {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xaa1e1e, roughness: 0.6 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, metalness: 0.7, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.7 });
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.36, 0.16), red);
  bracket.position.x = 0.015;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.3, 8), dark);
  handle.position.set(0.045, -0.02, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.06), steel);
  head.position.set(0.045, 0.15, 0);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 6), steel);
  tip.position.set(0.045, 0.2, 0);
  g.add(bracket, handle, head, tip);
  marker(g, 0.07, 0.24, 0xff6655);
  g.userData.bracket = bracket; // so the red bracket can be hidden once the hammer is loose
  return g;
}

function makeCandle(marker) {
  const g = new THREE.Group();
  const wax = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.8 });
  const dish = new THREE.MeshStandardMaterial({ color: 0x8a8f95, metalness: 0.6, roughness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1d1f22 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.01, 12), dish);
  plate.position.y = 0.005;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.14, 10), wax);
  body.position.y = 0.08;
  const wick = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.02, 0.004), dark);
  wick.position.y = 0.16;
  
    g.add(plate, body, wick);

  // the flame (hidden until the candle is lit)
  const flame = new THREE.Group();
  flame.position.y = 0.17;                       // the top of the wick
  const outer = new THREE.Mesh(
    new THREE.ConeGeometry(0.016, 0.06, 8),
    new THREE.MeshBasicMaterial({ color: 0xffb347, fog: false })
  );
  outer.position.y = 0.03;
  const core = new THREE.Mesh(
    new THREE.ConeGeometry(0.008, 0.035, 6),
    new THREE.MeshBasicMaterial({ color: 0xfff2c0, fog: false })
  );
  core.position.y = 0.02;
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 6),
    new THREE.MeshBasicMaterial({
      color: 0xff9a3a, transparent: true, opacity: 0.24,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    })
  );
  glow.position.y = 0.03;
  flame.add(glow, outer, core);
  flame.visible = false;
  g.add(flame);
  g.userData.flame = flame;
  return g;
}

function makeLighter(marker) {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.5 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb8bec4, metalness: 0.8, roughness: 0.3 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.014, 0.03), red);
  body.position.y = 0.007;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.016, 0.032), steel);
  cap.position.set(0.045, 0.008, 0);
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 8), steel);
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(0.04, 0.02, 0);
  g.add(body, cap, wheel);
  marker(g, 0, 0.1, 0xff9a55);
  return g;
}

function makeTorch(marker) {
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.03, 0.2, 10).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x222428, metalness: 0.6, roughness: 0.4 })
    )
  );
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(0.03, 12),
    new THREE.MeshBasicMaterial({ color: 0x8a7f5a }) // a small glint in the dark
  );
  lens.position.z = 0.101;
  g.add(lens);
  marker(g, 0, 0.05, 0xffe9b0, 1.4); // a bigger pulsing dot, so you can spot it from far away
  return g;
}

const phoneBodyMat = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.5 });
function makePhone(color, marker) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.07), phoneBodyMat));
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.125, 0.058).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color })
  );
  screen.position.y = 0.0065;
  g.add(screen);
  marker(g, 0, 0.09, color); // a pulsing dot in the phone's colour
  return g;
}

// ---------- The phones are added by main.js, because their type depends on the wifi rules ----------
export function phoneDef({ index, color, side, y }) {
  return {
    id: 'mobile' + index,
    name: 'emergency phone',
    icon: '📱',
    reach: 2.2,
    make: ({ marker }) => makePhone(color, marker),
    place: () => ({ car: index, x: side * 1.975, y, z: 0, rz: side * Math.PI / 2 }), // on the side wall
  };
}

// ---------- THE LIST: one entry per item ----------
// id          unique name (main.js uses it: holds('key'))
// name        shown in "Press E to pick up the ..."
// icon        shown in the hands display
// reach       how close you must be (default 1.6)
// dropChance  chance it leaves your hands when you fall (default 0.4)
// make        returns the model
// place       returns where it starts: { car, x, y, z, rx, ry, rz }
// floorY      height when it lies on the floor (default 0.02)
// onDrop      optional: extra things to do when it lands on the floor
function buildDefs({ trainCars, startCar }) {
  const hammerSide = Math.random() < 0.5 ? -1 : 1; // which wall the hammer hangs on

  return [

    {
      id: 'torch',
      name: 'torch',
      icon: '🔦',
      dropChance: 0.5,
      floorY: 0.04,
      make: ({ marker }) => makeTorch(marker),
      place: () => ({ car: startCar, x: 1.55, y: 0.53, z: -5.5, ry: 0.4 }), // on a seat, in your starting compartment
    },


    {
      id: 'hammer',
      name: 'emergency hammer',
      icon: '🔨',
      reach: 2.1,
      dropChance: 0.7,
      floorY: -0.03,
      make: ({ marker }) => makeHammer(marker),
      place: () => ({
        car: HAMMER_RANDOM ? randomCar(trainCars) : HAMMER_CAR,
        x: hammerSide * 1.99,
        y: 1.35,
        z: Math.random() < 0.5 ? -11.5 : 11.5,
        ry: hammerSide > 0 ? Math.PI : 0,
      }),
      onDrop: (it) => {
        it.reach = 1.6;                           // easier to reach once it is loose
        it.group.userData.bracket.visible = false; // the wall bracket stays empty
        it.group.rotation.z = Math.PI / 2;         // lies on its side
      },
    },
    {
      id: 'candle',
      name: 'candle',
      icon: '🕯️',
      make: ({ marker }) => makeCandle(marker),
      place: () => (CLUE_TEST
        ? { car: startCar, x: 0.4, y: 0.02, z: 0.8, ry: randomTurn() }
        : { car: randomCar(trainCars), ...randomSpot(), ry: randomTurn() }),
    },
    {
      id: 'lighter',
      name: 'lighter',
      icon: '🔥',
      make: ({ marker }) => makeLighter(marker),
      place: () => (CLUE_TEST
        ? { car: startCar, x: -0.4, y: 0.02, z: 0.5, ry: randomTurn() }
        : { car: randomCar(trainCars), ...randomSpot(), ry: randomTurn() }),
    },
  ];
}

// ---------- The only thing main.js needs ----------
export function createResources({ compartment, trainCars, startCar }) {
  const list = [];   // every item: { id, name, group, car, reach, held, def }
  const icons = {};  // id -> emoji
  const halos = [];  // the pulsing glow of every marker

  function marker(g, x, y, color = 0xffe9b0, size = 1) {
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.02 * size, 8, 6),
      new THREE.MeshBasicMaterial({ color, fog: false })
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.06 * size, 8, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.15, depthWrite: false, fog: false })
    );
    dot.position.set(x, y, 0);
    halo.position.set(x, y, 0);
    g.add(dot, halo);
    halos.push(halo);
  }

  const get = (id) => list.find((it) => it.id === id);

  // builds the item, puts it in the train, and returns it
  function add(def) {
    const group = def.make({ marker });
    const p = def.place();
    group.position.set(p.x, p.y, p.z);
    group.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0);
    group.visible = false; // update() shows it when you are in its compartment
    compartment.add(group);
    const it = { id: def.id, name: def.name, group, car: p.car, reach: def.reach ?? 1.6, held: false, def };
    list.push(it);
    icons[def.id] = def.icon;
    return it;
  }

  buildDefs({ trainCars, startCar }).forEach(add);

  return {
    list,
    icons,
    add,
    get,

    dropChance: (id) => get(id)?.def.dropChance ?? 0.4,

    // the item you could pick up from where you stand (or null)
    nearby(car, x, z) {
      return (
        list.find(
          (it) =>
            !it.held &&
            it.car === car &&
            Math.hypot(x - it.group.position.x, z - it.group.position.z) < it.reach
        ) || null
      );
    },

    // an item lands on the floor of a compartment
    putOnFloor(id, car, x, z) {
      const it = get(id);
      if (!it) return;
      it.held = false;
      it.car = car;
      it.group.position.set(x, it.def.floorY ?? 0.02, z);
      it.group.rotation.set(0, randomTurn(), 0);
      if (it.def.onDrop) it.def.onDrop(it);
    },

        // an item with a flame (the candle) is lit or put out
    setLit(id, on) {
      const it = get(id);
      if (!it) return;
      it.lit = on;
      const f = it.group.userData.flame;
      if (f) f.visible = on;
    },
    isLit: (id) => !!get(id)?.lit,

    // call every frame: show the items of your compartment, pulse the markers, flicker the flames
    update(t, car) {
      const s = 1 + 0.35 * Math.sin(t * 4);
      for (const h of halos) h.scale.setScalar(s);
      for (const it of list) {
        it.group.visible = !it.held && it.car === car;
        const f = it.group.userData.flame;
        if (f && it.lit) f.scale.set(1 + 0.1 * Math.sin(t * 13), 1 + 0.22 * Math.sin(t * 17 + 1), 1);
      }
    },
  };
}