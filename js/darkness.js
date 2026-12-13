// js/darkness.js
// The Darkness: a living shadow with two swords.
// This file knows nothing about the train. The train code only calls the
// functions you get from createDarkness(): attachTo, nextLight, setSweep, setThreat, setForced, update.
//
// Built from the reference sheet:
//  - faceless hood with an empty void inside
//  - no body: pure smoke. A soft robe of shadow that fades into a long flowing tail
//  - no joints: each arm is one long ragged smoke sleeve that tapers into the sword handle
//  - two old steel swords, the handles are swallowed by the smoke (the sword is part of the arm)
//  - no walking: it floats
import * as THREE from 'three';

const SIDES = [-1, 1];
const STOPS = [-10, -6.5, -3, 0, 3, 6.5, 9.5]; // where it stands in the car, creeping closer each time
const CHANCE = 0.45;                            // chance it shows at each tunnel light
const TEST_Z = -4;                              // in test mode it floats this far ahead

// one shared clock for the smoke waving (all Darkness copies use the same time)
const timeU = { value: 0 };

// one unit cone, reused by every smoke tendril (cheap: one geometry for all of them)
const WISP_GEO = new THREE.ConeGeometry(1, 1, 5, 1, true);

// ---------- textures ----------

// worn steel for the blades, with a highlight that slides along them
function makeBladeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d');

  // across the blade: dark edges, bright bevels, a dark groove in the middle
  const across = g.createLinearGradient(0, 0, 64, 0);
  across.addColorStop(0.0, '#4a4e54');
  across.addColorStop(0.18, '#9aa0a7');
  across.addColorStop(0.32, '#d9dee3');
  across.addColorStop(0.46, '#5b6067');
  across.addColorStop(0.54, '#5b6067');
  across.addColorStop(0.68, '#bfc5ca');
  across.addColorStop(0.82, '#868c93');
  across.addColorStop(1.0, '#3f4348');
  g.fillStyle = across;
  g.fillRect(0, 0, 64, 256);

  // along the blade: one soft shine band (this is the part that slides)
  const along = g.createLinearGradient(0, 0, 0, 256);
  along.addColorStop(0.0, 'rgba(255,255,255,0)');
  along.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  along.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = along;
  g.fillRect(0, 0, 64, 256);

  // old steel: dark pitting and scratches
  g.globalAlpha = 0.18;
  for (let i = 0; i < 60; i++) {
    g.fillStyle = Math.random() < 0.7 ? '#000000' : '#ffffff';
    g.fillRect(Math.random() * 64, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 5);
  }
  g.globalAlpha = 0.12;
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = Math.random() < 0.5 ? '#ffffff' : '#000000';
    const x = Math.random() * 64;
    g.beginPath();
    g.moveTo(x, Math.random() * 256);
    g.lineTo(x + (Math.random() - 0.5) * 6, Math.random() * 256);
    g.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// dark smoke: black with long wavy streaks of dark grey (the "dark smoke" colour of the palette)
function makeSmokeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#060607';
  g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 80; i++) {
    const x = Math.random() * 128;
    const a = 8 + Math.random() * 14;
    g.strokeStyle = `rgba(${a},${a},${a + 2},${0.1 + Math.random() * 0.2})`;
    g.lineWidth = 1.5 + Math.random() * 9;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 32) g.lineTo(x + Math.sin(y * 0.05 + i) * 9, y);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------- helpers ----------

// makes the lower part of a material wave like smoke (runs on the GPU, costs almost nothing)
// top = height where the waving starts (nothing moves above it), span = how far down it grows to full
// fade = true: the bottom of the mesh turns see-through (a tail of smoke instead of a solid shape)
function addSway(mat, top, span, amp, fade = false) {
  const u = {
    uTop: { value: top }, uSpan: { value: span }, uAmp: { value: amp }, uFade: { value: fade ? 1 : 0 },
  };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeU;
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>',
        '#include <common>\nuniform float uTime;\nuniform float uTop;\nuniform float uSpan;\nuniform float uAmp;\nvarying float vY;')
      .replace('#include <begin_vertex>',
        `#include <begin_vertex>
        vY = position.y;
        float sk = clamp((uTop - position.y) / uSpan, 0.0, 1.0);
        sk *= sk;
        transformed.x += sin(position.y * 3.2 + uTime * 1.5 + position.z * 3.0) * uAmp * sk;
        transformed.z += cos(position.y * 2.6 + uTime * 1.2 + position.x * 3.0) * uAmp * 0.7 * sk;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFade;\nvarying float vY;')
      .replace('#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.a *= mix(1.0, 0.25 + 0.75 * smoothstep(0.0, 0.9, vY), uFade);`);
  };
}

// the blade starts in shadow: it is black where it leaves the sleeve and turns to steel further down
// (so there is no grey "hand" where the sword meets the smoke)
function addBaseShadow(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vBY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBY = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBY;')
      .replace('#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.rgb *= mix(1.0, 0.06, smoothstep(0.05, 0.7, vBY));');
  };
}

// torn, uneven edges: the lower the vertex, the more ragged it gets
function fray(geo, amount, seed) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const low = 1 - Math.min(1, Math.max(0, y / 1.6));
    const f = 1 + amount * low * (Math.sin(a * 7 + y * 9 + seed) * 0.6 + Math.sin(a * 13 - y * 5 + seed * 2) * 0.4);
    p.setXYZ(i, x * f, y, z * f);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
}

// a hanging smoke tendril (a cone that points down), registered so it can sway
function addWisp(parent, wisps, mat, x, y, z, len, r) {
  const w = new THREE.Group();
  w.position.set(x, y, z);
  const m = new THREE.Mesh(WISP_GEO, mat);
  m.scale.set(r, len, r);
  m.rotation.x = Math.PI;
  m.position.y = -len / 2;
  w.add(m);
  w.userData.phase = Math.random() * 6.28;
  parent.add(w);
  wisps.push(w);
  return w;
}

// a thin curling strand of smoke (the little curls that float off the body in the drawings)
function addCurl(parent, wisps, mat, x, y, z, side) {
  const pts = [];
  const ph = Math.random() * 6.28;
  for (let i = 0; i < 7; i++) {
    pts.push(new THREE.Vector3(
      side * i * 0.05 + Math.sin(i * 1.7 + ph) * 0.07,
      -i * 0.09,
      Math.cos(i * 1.5 + ph) * 0.05,
    ));
  }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.011, 4, false);
  const m = new THREE.Mesh(geo, mat);
  const w = new THREE.Group();
  w.position.set(x, y, z);
  w.add(m);
  w.userData.phase = Math.random() * 6.28;
  parent.add(w);
  wisps.push(w);
}

// ---------- the sword (part of the arm: the handle is hidden inside the sleeve) ----------
function buildSword(mats) {
  const { bladeMat, guardMat, gripMat, glowMat } = mats;
  const sword = new THREE.Group(); // origin = the cross guard, the blade points down (-y)

  // double-edged diamond blade, wide at the guard and tapering to a point
  const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.006, 1.4, 4, 1), bladeMat);
  blade.scale.z = 0.22;
  blade.position.y = -0.7;

  // cross guard, tips bent slightly down like the swords in the sheet
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.032, 0.036), guardMat);
  const capL = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5), guardMat);
  const capR = capL.clone();
  capL.position.set(-0.15, -0.012, 0);
  capR.position.set(0.15, -0.012, 0);

  // grip + pommel (the sleeve smoke covers these, so it looks like the sword grows out of the arm)
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.22, 6), gripMat);
  grip.position.y = 0.12;
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), guardMat);
  pommel.position.y = 0.25;

  // faint cold glow around the blade
  const shine = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.0, 0.05), glowMat);
  shine.position.y = -0.9;

  sword.add(blade, guard, capL, capR, grip, pommel, shine);
  return sword;
}

// ---------- the figure ----------
function buildFigure(bladeTex, smokeTex) {
  const root = new THREE.Group();
  const body = new THREE.Group(); // floats above the floor
  body.position.y = 0.25;
  root.add(body);

  // materials
  const smokeBodyMat = new THREE.MeshBasicMaterial({ color: 0xffffff, map: smokeTex, side: THREE.DoubleSide });
  const sleeveMat = new THREE.MeshBasicMaterial({ color: 0xffffff, map: smokeTex, side: THREE.DoubleSide });
  const voidMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
  const cloakMat = new THREE.MeshBasicMaterial({
    color: 0x0a0a0c, map: smokeTex, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide,
  });
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x050507, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide,
  });
  const rimMat = new THREE.MeshBasicMaterial({ color: 0x1b1b1f, side: THREE.DoubleSide });
  const swordMats = {
    bladeMat: new THREE.MeshBasicMaterial({ map: bladeTex, fog: false }),
    guardMat: new THREE.MeshBasicMaterial({ color: 0x0c0d0f }),   // black iron, part of the shadow
    gripMat: new THREE.MeshBasicMaterial({ color: 0x030304 }),
    glowMat: new THREE.MeshBasicMaterial({
      color: 0x9fb4c8, transparent: true, opacity: 0.03, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false,
    }),
  };
  addBaseShadow(swordMats.bladeMat);

  // the robe is its own material: it waves, and it fades out toward the tail (the hood does not wave)
  const torsoMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, map: smokeTex, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  addSway(torsoMat, 1.3, 1.3, 0.13, true);
  addSway(cloakMat, 1.4, 1.4, 0.2);
  addSway(sleeveMat, 0.4, 1.0, 0.05); // the sleeves flutter a little toward the hand

  // robe of shadow: sloped, narrowing into a long smoky tail that fades away
  const profile = [
    [0.012, 0.0], [0.04, 0.22], [0.08, 0.5], [0.14, 0.85], [0.2, 1.15],
    [0.28, 1.42], [0.4, 1.58], [0.43, 1.66], [0.3, 1.8],
  ].map(([r, y]) => new THREE.Vector2(r, y));

  const torsoGeo = new THREE.LatheGeometry(profile, 22);
  fray(torsoGeo, 0.16, 1.0);
  const torso = new THREE.Mesh(torsoGeo, torsoMat);
  torso.scale.z = 0.62;
  body.add(torso);

  // a second, see-through layer of cloth that billows around the first one
  const cloakGeo = new THREE.LatheGeometry(profile, 22);
  fray(cloakGeo, 0.3, 4.0);
  const cloak = new THREE.Mesh(cloakGeo, cloakMat);
  cloak.scale.set(1.22, 1.0, 0.85);
  cloak.rotation.y = 0.5;
  body.add(cloak);

  // peaked hood that drapes into the shoulders
  // each pair is [width, height]: the shape is drawn from the neck up to the peak
  const hoodProfile = [
    [0.3, 1.62], [0.25, 1.72], [0.205, 1.84], [0.195, 1.96],
    [0.15, 2.08], [0.09, 2.17], [0.035, 2.23], [0.0, 2.25],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const hoodGeo = new THREE.LatheGeometry(hoodProfile, 18).translate(0, -1.62, 0);
  const hood = new THREE.Mesh(hoodGeo, smokeBodyMat);
  hood.position.y = 1.62;
  hood.scale.z = 0.8;     // flatter from front to back
  hood.rotation.x = 0.1;  // leans forward a little
  body.add(hood);

  // the face: no eyes, no mouth, only an empty void inside the hood
  // a flat black egg pushed into the front of the hood: the hood cuts its edges, so it reads as an opening
    // the face: no edge at all. A soft black void that fades into the hood, like the reference sheet
  const voidTex = (() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 192;
    const g = c.getContext('2d');
    g.translate(64, 96);
    g.scale(1, 1.5);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 60);
    gr.addColorStop(0, 'rgba(0,0,0,1)');
    gr.addColorStop(0.55, 'rgba(0,0,0,1)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(-64, -128, 128, 256);
    return new THREE.CanvasTexture(c);
  })();
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.46),
    new THREE.MeshBasicMaterial({ map: voidTex, transparent: true, depthWrite: false })
  );
  face.position.set(0, 1.93, 0.165);
  face.rotation.x = 0.1;
  body.add(face);

  // arms: no joints and no hands. One long smoke sleeve hangs from the shoulder and tapers into the sword.
  // The sword is part of the sleeve: the grip is inside the smoke, only the guard and the blade come out.
  const SLEEVE = 1.25; // from the shoulder down to the sword guard
  const arms = [];
  const wisps = [];
  SIDES.forEach((s) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(s * 0.38, 1.58, 0.0);
    const baseZ = s * 0.22;
    shoulder.rotation.set(-0.12, 0, baseZ);

    // wide and soft at the shoulder, thin at the hand, with torn, billowing edges
    const len = SLEEVE + 0.06;
    const sleeveGeo = new THREE.CylinderGeometry(0.13, 0.05, len, 14, 10, true);
    const sp = sleeveGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
      const low = (len / 2 - y) / len;                  // 0 at the shoulder, 1 at the hand
      const ang = Math.atan2(z, x);
      const f = 1 + low * (0.3 * Math.sin(ang * 5 + y * 7 + s) + 0.22 * Math.sin(y * 11 + ang * 3));
      sp.setXYZ(i, x * f, y, z * f * 0.85);
    }
    sleeveGeo.computeVertexNormals();
    const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeve.position.y = (0.1 - SLEEVE) / 2;             // from just above the shoulder to just above the guard

    // the sword grows out of the end of the sleeve
    const sword = buildSword(swordMats);
    sword.position.y = -SLEEVE;
    sword.rotation.set(0.05, 0, s * 0.12);

    shoulder.add(sleeve, sword);
    body.add(shoulder);
    arms.push({ g: shoulder, baseZ, phase: Math.random() * 6.28, s, i: s < 0 ? 0 : 1 });

    // torn strips of smoke hanging from the end of the sleeve (the sword comes out of them)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addWisp(shoulder, wisps, smokeMat, Math.cos(a) * 0.07, -SLEEVE + 0.08, Math.sin(a) * 0.06,
        0.25 + Math.random() * 0.4, 0.015 + Math.random() * 0.025);
    }
    // and along the sleeve itself
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const y = -0.25 - Math.random() * 0.8;
      const r = 0.12 - 0.06 * (-y / SLEEVE);
      addWisp(shoulder, wisps, smokeMat, Math.cos(a) * r, y, Math.sin(a) * r * 0.85,
        0.2 + Math.random() * 0.35, 0.02 + Math.random() * 0.025);
    }
  });

  // smoke tendrils all over the body (the tail is made of them in the drawings)
  for (let i = 0; i < 40; i++) {
    const yTop = 0.2 + Math.random() * 1.4;
    const ang = Math.random() * Math.PI * 2;
    const rad = (0.05 + 0.32 * (yTop / 1.7)) * (0.85 + Math.random() * 0.3);
    const len = Math.min(0.3 + Math.random() * 0.75, yTop + 0.2);
    addWisp(body, wisps, smokeMat, Math.cos(ang) * rad, yTop, Math.sin(ang) * rad * 0.62,
      len, 0.025 + Math.random() * 0.05);
  }

  // thin curls floating off the edges
  for (let i = 0; i < 14; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const yTop = 0.4 + Math.random() * 1.2;
    const rad = 0.1 + 0.3 * (yTop / 1.7);
    addCurl(body, wisps, smokeMat, side * rad, yTop, (Math.random() - 0.5) * 0.15, side);
  }

  root.userData = { body, wisps, arms };
  return root;
}

// ---------- The only thing the train code needs ----------
// options: test (true = it floats in front of you), chance (0..1), stops (z positions)
export function createDarkness({ test = false, chance = CHANCE, stops = STOPS } = {}) {
  const bladeTex = makeBladeTexture();
  const smokeTex = makeSmokeTexture();
  const root = buildFigure(bladeTex, smokeTex);
  root.position.set(0.35, 0, stops[0]);
  root.visible = false;

  let show = false; // does it appear at the current tunnel light?
  let stage = 0;    // which stop it stands at (creeps closer each time)
  let sweep = -1;   // 0..1 while a tunnel light sweeps past, -1 when none
  let threat = 0;   // 0..1, set by the game: the player never sees it, the Darkness just gets worse
  let forced = false;

  // pose: the game (js/kills.js) bends the body for attacks. The default pose is the normal idle look,
  // so nothing changes unless something calls setPose().
  //   lean  = tilt forward (+) or back (-), scale = loom bigger, flare = how wildly the smoke tendrils move,
  //   shake = trembling, armX/armZ = [left, right] arm swing (armX -0.12 = hanging, -1.5 = pointing forward, -2.3 = raised)
  const pose = { lean: 0, scale: 1, flare: 1, shake: 0, armX: [-0.12, -0.12], armZ: [0, 0] };

  const darkness = {
    group: root,
    test,                                    // you can change this any time: darkness.test = false
    get stage() { return stage; },           // read-only, for the attack code later
    get shown() { return show; },            // is it showing at the current tunnel light?
    attachTo(parent) { parent.add(root); },  // put it inside a car (it moves and bends with that car)

    // a tunnel light starts: maybe show it, one step closer than last time
    nextLight() {
      show = Math.random() < chance + (1 - chance) * threat;   // 45% at first, every light at the highest threat
      if (show) {
        if (threat > 0) {
          const jump = Math.random() < threat * 0.7 ? 2 : 1;   // later it can skip a stop
          stage = Math.min(stops.length - 1, stage + jump);    // and it does not go back to the far end any more
        } else {
          stage = (stage + 1) % stops.length;                  // as before
        }
        root.position.z = stops[stage];
      }
    },

    // 0 = normal, 1 = at its worst
    setThreat(v) { threat = Math.max(0, Math.min(1, v)); },

    // true = the game keeps it visible and puts it where it wants
    setForced(v) { forced = v; if (!v) root.visible = false; },

    // bend the body for an attack (only the fields you pass change)
    setPose(p) { Object.assign(pose, p); },
    resetPose() {
      Object.assign(pose, { lean: 0, scale: 1, flare: 1, shake: 0, armX: [-0.12, -0.12], armZ: [0, 0] });
    },

    // p = how far the light has swept (0..1), or -1 when no light is sweeping
    setSweep(p) { sweep = p; },

    // call every frame
    update(t) {
      if (darkness.test) {
        root.visible = true;
        root.position.set(0, 0, TEST_Z);
      } else {
        root.visible = forced || (show && sweep > 0.05 && sweep < 0.95); // only visible during the flash, or when the game holds it in view
      }
      if (!root.visible) return;

      timeU.value = t;                    // the smoke waves
      bladeTex.offset.y = (t * 0.3) % 1;  // the shine slides along the blades

      const { body, wisps, arms } = root.userData;
      const tremble = pose.shake;
      body.position.x = tremble ? (Math.random() - 0.5) * tremble : 0;
      body.position.y = 0.25 + Math.sin(t * 1.1) * 0.05 + (tremble ? (Math.random() - 0.5) * tremble : 0); // it floats, it never walks
      body.rotation.x = pose.lean;
      body.rotation.z = Math.sin(t * 0.8) * 0.03;
      body.rotation.y = Math.sin(t * 0.5) * 0.05;
      root.scale.setScalar(pose.scale);

      // the arms drift a little, the swords move with them (the pose can swing them)
      for (const a of arms) {
        a.g.rotation.z = a.baseZ + a.s * pose.armZ[a.i] + Math.sin(t * 0.9 + a.phase) * 0.035;
        a.g.rotation.x = pose.armX[a.i] + Math.cos(t * 0.7 + a.phase) * 0.03;
      }

      for (const w of wisps) {
        w.rotation.z = Math.sin(t * 1.6 + w.userData.phase) * 0.25 * pose.flare;
        w.rotation.x = Math.cos(t * 1.3 + w.userData.phase) * 0.2 * pose.flare;
      }
    },
  };

  return darkness;
}
