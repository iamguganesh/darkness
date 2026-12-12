// js/darkness.js
// The Darkness: a living shadow with two swords.
// This file knows nothing about the train. The train code only calls the
// four functions you get from createDarkness(): attachTo, nextLight, setSweep, update.
import * as THREE from 'three';

const SIDES = [-1, 1];
const STOPS = [-10, -6.5, -3, 0, 3, 6.5, 9.5]; // where it stands in the car, creeping closer each time
const CHANCE = 0.45;                            // chance it shows at each tunnel light
const TEST_Z = -4;                              // in test mode it floats this far ahead

// a painted steel pattern for the blades, with a highlight that slides along them
function makeBladeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d');

  // across the blade: dark edges, bright bevels, a dark groove in the middle
  const across = g.createLinearGradient(0, 0, 64, 0);
  across.addColorStop(0.0, '#5d6268');
  across.addColorStop(0.18, '#aeb4ba');
  across.addColorStop(0.32, '#f2f5f8');
  across.addColorStop(0.46, '#6c7178');
  across.addColorStop(0.54, '#6c7178');
  across.addColorStop(0.68, '#d3d8dd');
  across.addColorStop(0.82, '#9aa0a7');
  across.addColorStop(1.0, '#4f545a');
  g.fillStyle = across;
  g.fillRect(0, 0, 64, 256);

  // along the blade: one soft shine band (this is the part that slides)
  const along = g.createLinearGradient(0, 0, 0, 256);
  along.addColorStop(0.0, 'rgba(255,255,255,0)');
  along.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  along.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = along;
  g.fillRect(0, 0, 64, 256);

  // small scratches, so it looks old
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

// the body of the shadow: void body, hood, two arms with swords, smoke wisps
function buildFigure(bladeTex) {
  const root = new THREE.Group();
  const body = new THREE.Group(); // floats above the floor
  body.position.y = 0.25;
  root.add(body);

  const voidMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0x050507, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide,
  });
  const bladeMat = new THREE.MeshBasicMaterial({ map: bladeTex, fog: false });
  const tipMat = new THREE.MeshBasicMaterial({ color: 0xdfe3e8, fog: false });
  const guardMat = new THREE.MeshBasicMaterial({ color: 0x8a8f95, fog: false });
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0x9fb4c8, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending,
    depthWrite: false, fog: false,
  });

  // body: wide at the shoulders, narrowing into a smoky tail
  const profile = [[0.01, 0.1], [0.07, 0.45], [0.15, 0.85], [0.25, 1.25], [0.36, 1.55], [0.4, 1.68], [0.28, 1.82]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const torso = new THREE.Mesh(new THREE.LatheGeometry(profile, 14), voidMat);
  torso.scale.z = 0.65;
  body.add(torso);

  // a soft peaked hood that drapes into the shoulders (no face, only empty void)
  // each pair is [width, height]: the shape is drawn from the neck up to the peak
  const hoodProfile = [
    [0.3, 1.62], [0.24, 1.72], [0.2, 1.84], [0.19, 1.96],
    [0.15, 2.08], [0.09, 2.17], [0.035, 2.23], [0.0, 2.25],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const hood = new THREE.Mesh(new THREE.LatheGeometry(hoodProfile, 14).translate(0, -1.62, 0), voidMat);
  hood.position.y = 1.62;
  hood.scale.z = 0.8;     // flatter from front to back
  hood.rotation.x = 0.1;  // leans forward a little
  body.add(hood);

  // two arms, each ending in a sword that points down and a little forward
  SIDES.forEach((s) => {
    const arm = new THREE.Group();
    arm.position.set(s * 0.4, 1.62, 0.02);
    arm.rotation.set(-0.2, 0, s * 0.3);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.04, 0.95, 8), voidMat);
    sleeve.position.y = -0.475;

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.15, 0.012), bladeMat);
    blade.position.y = -0.95 - 0.575;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 4), tipMat);
    tip.rotation.x = Math.PI;
    tip.scale.z = 0.18;
    tip.position.y = -0.95 - 1.15 - 0.06;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.035), guardMat);
    guard.position.y = -0.95;
    const shine = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.3, 0.05), glowMat);
    shine.position.y = -0.95 - 0.62;

    arm.add(sleeve, blade, tip, guard, shine);
    body.add(arm);
  });

  // smoke wisps hanging from the body (they sway)
  const wisps = [];
  for (let i = 0; i < 20; i++) {
    const yTop = 0.6 + Math.random() * 1.1;
    const ang = Math.random() * Math.PI * 2;
    const rad = 0.06 + 0.3 * (yTop / 1.7);
    const len = 0.35 + Math.random() * 0.6;
    const w = new THREE.Group();
    w.position.set(Math.cos(ang) * rad, yTop, Math.sin(ang) * rad * 0.65);
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.03 + Math.random() * 0.05, len, 5), smokeMat);
    m.rotation.x = Math.PI;
    m.position.y = -len / 2;
    w.add(m);
    w.userData.phase = Math.random() * 6.28;
    body.add(w);
    wisps.push(w);
  }

  root.userData = { body, wisps };
  return root;
}

// ---------- The only thing the train code needs ----------
// options: test (true = it floats in front of you), chance (0..1), stops (z positions)
export function createDarkness({ test = false, chance = CHANCE, stops = STOPS } = {}) {
  const bladeTex = makeBladeTexture();
  const root = buildFigure(bladeTex);
  root.position.set(0.35, 0, stops[0]);
  root.visible = false;

  let show = false; // does it appear at the current tunnel light?
  let stage = 0;    // which stop it stands at (creeps closer each time)
  let sweep = -1;   // 0..1 while a tunnel light sweeps past, -1 when none
  let threat = 0;   // 0..1, set by the game: the player never sees it, the Darkness just gets worse
  let forced = false;

  const darkness = {
    group: root,
    test,                                    // you can change this any time: darkness.test = false
    get stage() { return stage; },
    get shown() { return show; },            // is it showing at the current tunnel light?           // read-only, for the attack code later
    attachTo(parent) { parent.add(root); },  // put it inside a car (it moves and bends with that car)

    // a tunnel light starts: maybe show it, one step closer than last time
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

      bladeTex.offset.y = (t * 0.3) % 1; // the shine slides along the blades
      const { body, wisps } = root.userData;
      body.position.y = 0.25 + Math.sin(t * 1.1) * 0.05; // it floats
      body.rotation.z = Math.sin(t * 0.8) * 0.03;
      for (const w of wisps) {
        w.rotation.z = Math.sin(t * 1.6 + w.userData.phase) * 0.25;
        w.rotation.x = Math.cos(t * 1.3 + w.userData.phase) * 0.2;
      }
    },
  };

 return darkness;
}