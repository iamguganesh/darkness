import { cinematicSound, endingFrame } from './cinema.js';
import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const div = (css) => { const d = document.createElement('div'); d.style.cssText = css; return d; };

// Per-location settings. The keys are the names outside.js uses.
const PLACES = {
  tunnel: { run: 7.5 },
  forest: { run: 7.0 },
  bridge: { run: 8.0 },
};
const DEFAULT_PLACE = { run: 7.5 };

const GROUND_Y = -1.1;    // the ground outside the train
const GROUND_EYE = 0.5;   // eye height when standing on the ground
const TILT = 0.5;         // lean while squeezing through the door gap (radians)

// timeline (seconds)
const T_GHOST1 = 3.7, T_GHOST1_END = 5.4;   // the Darkness stands behind him (he looks back 3.4 to 5.8)
const T_FAR = 6.0;                           // the far Darkness appears ahead of him, facing him
const T_SLOW = 6.4, T_SLOW_LEN = 4.2;        // his running slowly reduces
const SLOW_END = 1.2;                        // his final speed over the ground (m/s)
const FAR_DIST = 29;                         // how far ahead the Darkness stands (m)
const T_TEXT = 8.6;                          // the text starts to show
const T_BLACK = 12.0;                        // the screen fades to black
const T_CARD = 14.0;                         // the Ending 3 card

export function createEnding3({ scene, camera, darkness, outside, hideEls = [] }) {
  let active = false, started = false, t = 0, info = null;
  let place = DEFAULT_PLACE;
  let trainSpeed = 0;
  let runZ = 0;
  let bobPh = 0;
  let phase = 0;       // 0 none, 1 behind him, 2 hidden, 3 far ahead, facing him
  let gapZ = 1.175;
  const from = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0, roll: 0 };

  const root = div('position:fixed;inset:0;z-index:1000;touch-action:none;user-select:none;-webkit-user-select:none;font-family:system-ui,sans-serif;display:none');
  const fadeEl = div('position:absolute;inset:0;background:#000;opacity:0');
  const textEl = div(
    'position:absolute;left:0;right:0;bottom:16%;text-align:center;padding:0 24px;color:#d8d8d8;' +
    'font-style:italic;font-weight:300;letter-spacing:.12em;line-height:1.7;font-size:clamp(16px,3.2vw,28px);' +
    'text-shadow:0 0 12px #000,0 0 4px #000;opacity:0'
  );
  textEl.innerHTML = 'You left the train.<br>I left with you.';
  const cardEl = div(
    'position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;' +
    'background:#000;color:#cfcfcf;letter-spacing:.35em;text-transform:uppercase'
  );
  cardEl.innerHTML =
    '<div style="font-size:clamp(16px,3vw,26px);font-weight:300">Ending 3</div>' +
    '<button style="margin-top:28px;padding:9px 22px;border-radius:18px;border:1px solid rgba(255,255,255,.4);' +
    'background:rgba(255,255,255,.06);color:#ddd;font-size:14px;letter-spacing:.2em;cursor:pointer">Play again</button>';
  let music;
  endingFrame(root,cardEl,'Still Following');
  cardEl.querySelector('button').addEventListener('click', () => location.reload());
  root.append(fadeEl, textEl, cardEl);
  document.body.appendChild(root);

  function start(o = {}) {
    if (started) return;
    started = true; active = true; info = o; t = 0; runZ = 0;
    hideEls.forEach((el) => { if (el) el.style.visibility = 'hidden'; });
    outside.lock();                                   // the scenery stays the scene the train is in
    place = PLACES[outside.zone()] || DEFAULT_PLACE;  // 'tunnel', 'forest' or 'bridge'
    trainSpeed = o.v0 || 0;
    music = cinematicSound('door',null,o.musicMuted);
    darkness.resetPose();
    scene.fog.far=31;
    root.classList.add('door-film');
    camera.rotation.order = 'YXZ';
    from.x = camera.position.x;
    from.y = camera.position.y;
    from.z = camera.position.z;
    from.yaw = camera.rotation.y;
    from.pitch = camera.rotation.x;
    from.roll = camera.rotation.z;
    gapZ = from.z < 1.5 ? 1.175 : 1.825;              // the door leaf opening nearest to you
    root.style.display = 'block';
  }

  function putGhost(x, z, rotY) {
    darkness.attachTo(scene);
    darkness.group.position.set(x, GROUND_Y, z);
    darkness.group.rotation.y = rotY;
    darkness.setForced(true);
  }

  function shot(dt) {
    const s = info.side || 1;
    const kA = smooth(t / 1.0);            // walk to the door
    const kB = smooth((t - 1.0) / 1.4);    // slip through, face the train's direction
    const kC = clamp((t-2.08)/.47)**2;    // drop to the ground
    const ramp = smooth((t - 2.5) / 1.0);  // running builds up
    const slow = smooth((t - T_SLOW) / T_SLOW_LEN);

    // speed over the ground: builds up to a run, then slowly reduces.
    // in the train's frame the ground slides backwards at the train's speed.
    const g = lerp(lerp(trainSpeed, place.run, ramp), SLOW_END, slow);
    runZ += (g - trainSpeed) * dt;
    const effort = clamp(g / place.run);
    bobPh += dt * 11.6 * effort * ramp;

    let x = lerp(from.x, s * 1.75, kA);
    x = lerp(x, s * 2.9, kB);
    const z = lerp(from.z, gapZ, kA) - runZ;
    let y = lerp(from.y, 1.6, kA);
    y = lerp(y, GROUND_EYE, kC);
    const impact = clamp((t-2.55)/.4);
    y -= .34*Math.sin(Math.PI*Math.sqrt(impact))*(1-impact*.45);
    x += s*.055*Math.sin(bobPh*.5)*ramp*effort;
    y += -Math.cos(bobPh*2) * 0.04 * ramp * effort;
    camera.position.set(x, y, z);

    // look at the door, turn to face the train's direction, look back once, then front again
    const faceDoor = -s * Math.PI / 2;
    const yawA = from.yaw + wrap(faceDoor - from.yaw) * kA;
    const back = smooth((t - 3.4) / 0.7) * (1 - smooth((t - 5.2) / 0.6));
    camera.rotation.y = yawA + wrap(0 - yawA) * kB + s * 3.0 * back;
    camera.rotation.x = lerp(from.pitch, 0, kA) - 0.06 * kC;
    camera.rotation.z = lerp(from.roll, 0, kA) + s * TILT * Math.sin(clamp((t - 0.8) / 1.8) * Math.PI);

    camera.rotation.x -= .22*Math.sin(impact*Math.PI);
    camera.rotation.z += .026*Math.sin(bobPh*.5)*effort;
    camera.fov = 70 + 6*ramp - 8*back - 27*slow;
    camera.updateProjectionMatrix();

    // ----- the Darkness (the front of the figure is +z when its rotation is 0) -----
    if (phase === 0 && t >= T_GHOST1) {
      phase = 1;
      putGhost(s * 2.4, z + 4.5, Math.PI);                  // behind him, facing him
    }
    if (phase === 1 && t >= T_GHOST1_END) {
      phase = 2;
      darkness.setForced(false);
    }
    if (phase === 2 && t >= T_FAR) {
      phase = 3;
      putGhost(s * 2.9, z - FAR_DIST, 0);                   // straight ahead of him, facing him
    }
    if (phase === 1 || phase === 3) {
      const approach = phase===3 ? smooth((t-9.8)/1.7) : 0;
      darkness.group.position.z += trainSpeed * dt;
      darkness.group.rotation.y = Math.atan2(x-darkness.group.position.x,z-darkness.group.position.z);
      darkness.setPose({lean:.16*approach,flare:1+approach*1.4,armX:[-.1-.65*approach,-.12-.8*approach]});         // it stands on the ground, which slides with the train
    }
  }

  function update(rawDt) {
    if (!active || t>T_CARD) return;
    const dt = Math.min(rawDt, 0.05);
    t += dt;
    trainSpeed = (info.v0 || 0) * lerp(1, 0.6, smooth(t / 8)); // the train keeps going, slowly
    shot(dt);
    music.tick(t,bobPh);
    // the text shows slowly, stays, then goes away as the screen fades to black
    textEl.style.opacity = (smooth((t - T_TEXT) / 1.2) * (1 - smooth((t - T_BLACK) / 1.0))).toFixed(3);
    fadeEl.style.opacity = smooth((t - T_BLACK) / 1.5).toFixed(3);
    if (t > T_CARD) { music.stop(); cardEl.style.display = 'flex'; }
  }

  return {
    get active() { return active; },
    get trainSpeed() { return trainSpeed; },
    start,
    update,
  };
}