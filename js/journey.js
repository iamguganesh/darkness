// js/journey.js
// The train's journey: its speed, the three levers, the dead-end countdown,
// the signal that changes the track, and the crash (the lose moment).
// It knows nothing about 3D. main.js tells it which lever is pulled and reads the speed back;
// it tells main.js when something happens through the callbacks.

const KMH = 3.6;
const WARN_AT = [60, 30, 10];  // seconds left when onWarning is called
const CRASH_SCREEN_DELAY = 2.4; // seconds between the crash and the black "you died" screen

const pad = (n) => String(n).padStart(2, '0');
const clock = (s) => {
  const t = Math.ceil(s);
  return `${Math.floor(t / 60)}:${pad(t % 60)}`;
};

export function createJourney({
  startSpeed = 15,        // m/s at the start (54 km/h)
  maxSpeed = 130/KMH,          // top speed (throttle lever)
  slowSpeed = 6,          // the slow-down lever brings the train down to this, not lower
  accel = 2,            // m/s gained every second: throttle lever
  slowDecel = 1.8/KMH,          // m/s lost every second: slow-down lever        // m/s lost every second: brake lever (it can stop the train)
  deadEndSeconds = 143,
  byDistance = true,      // true: faster = less time, slower = more time, stopped = paused. false: a plain countdown
  onCrash = () => {},     // the train hits the dead end
  onSaved = () => {},     // the signal was passed in time
  onWarning = () => {},   // called with 60, 30 and 10 (seconds left)
} = {}) {
  let speed = startSpeed;
  let distance = 0;            // metres the train has travelled
  let lever = null;            // 'throttle' | 'slow' | 'brake' | null
  let stopping = false;        // help has arrived: the train brakes to a full stop on its own
  let stopRate = 0;            // m/s lost every second while it does
  let state = 'running';       // 'running' | 'saved' | 'crashed'
  let remainingDist = deadEndSeconds * startSpeed; // metres to the dead end
  let remainingTime = deadEndSeconds;              // used when byDistance is false
  let eta = deadEndSeconds;    // seconds until the dead end
  let sinceEnd = 0;            // seconds since the signal was passed, or since the crash
  let overShown = false;
  const warned = {};

  // ---------- the timer and speed on screen (top left) ----------
  const el = document.createElement('div');
  el.style.cssText =
  'position:fixed;top:38px;left:50%;transform:translateX(-50%);text-align:center;' +
  'font:14px system-ui,sans-serif;line-height:1.5;pointer-events:none;display:none;white-space:nowrap';
  const timerEl = document.createElement('div');
  const speedEl = document.createElement('div');
  speedEl.style.cssText = 'font-size:13px;color:rgba(255,255,255,.45)';
  el.append(timerEl, speedEl);
  document.body.appendChild(el);

  // ---------- the lose screen ----------
  const over = document.createElement('div');
  over.style.cssText =
    'position:fixed;inset:0;z-index:2000;background:#000;opacity:0;pointer-events:none;display:none;' +
    'flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 24px;' +
    'color:#ddd;font-family:system-ui,sans-serif;transition:opacity 1.2s ease';
  over.innerHTML =
    '<div style="font-size:clamp(20px,5vw,40px);letter-spacing:.3em;text-transform:uppercase;color:#d33">The train hit the dead end</div>' +
    '<div style="margin-top:14px;font-size:clamp(13px,2.6vw,18px);opacity:.7">You did not pass the signal in time.</div>' +
    '<button style="margin-top:34px;padding:10px 26px;border-radius:22px;border:1px solid rgba(255,255,255,.5);' +
    'background:transparent;color:#fff;font-size:15px;cursor:pointer">Try again</button>';
  over.querySelector('button').addEventListener('click', () => location.reload());
  document.body.appendChild(over);

  function showOver() {
    overShown = true;
    over.style.display = 'flex';
    over.style.pointerEvents = 'auto';
    requestAnimationFrame(() => { over.style.opacity = '1'; });
  }

  function draw() {
      if (state === 'saved') {
      timerEl.textContent = sinceEnd < 3.5 ? 'Signal sent to the points...' : 'Track changed';
      timerEl.style.color = 'rgba(120,255,160,.9)';
      // it stays for 3 seconds, then fades out over 1.5 seconds
      timerEl.style.opacity = sinceEnd < 6.5 ? '1' : String(Math.max(0, 1 - (sinceEnd - 6.5) / 1.5));
    } else if (state === 'crashed') {
      timerEl.textContent = 'Dead end';
      timerEl.style.color = 'rgba(255,90,90,.95)';
    } else {
      timerEl.textContent = `Dead end in ${eta === Infinity ? '--:--' : clock(eta)}`;
      timerEl.style.color = eta <= 60 ? 'rgba(255,90,90,.95)' : 'rgba(255,255,255,.6)';
    }
    const arrow = lever === 'throttle' ? ' \u25B2' : lever === 'slow' ? ' \u25BC' : '';
    speedEl.textContent = `Speed ${Math.round(speed * KMH)} km/h${arrow}`;
  }

  function crash() {
    state = 'crashed';
    speed = 0;
    lever = null;
    eta = 0;
    sinceEnd = 0;
    draw();
    onCrash();
  }

  // call every frame while the game runs
  function update(dt) {
    el.style.display = 'block'; // it only appears once the game has started (not during the opening)

    if (state === 'crashed') {
      sinceEnd += dt;
      if (!overShown && sinceEnd >= CRASH_SCREEN_DELAY) showOver();
      return;
    }

    // the levers change the speed (with no lever pulled the train keeps its speed)
    if (stopping) speed = Math.max(0, speed - stopRate * dt);
    else if (lever === 'slow' && speed > slowSpeed) speed = Math.max(slowSpeed, speed - slowDecel * dt);
    else if (lever === 'throttle' && speed < maxSpeed) speed = Math.min(maxSpeed, speed + accel * dt);
    distance += speed * dt;

    if (state === 'saved') {
      sinceEnd += dt;
      draw();
      return;
    }

    // running: count down to the dead end
    if (byDistance) {
      remainingDist -= speed * dt;
      eta = speed > 0.3 ? remainingDist / speed : Infinity;
      if (remainingDist <= 0) { crash(); return; }
    } else {
      remainingTime -= dt;
      eta = remainingTime;
      if (remainingTime <= 0) { crash(); return; }
    }

    for (const th of WARN_AT) {
      if (eta <= th && !warned[th]) { warned[th] = true; onWarning(th); }
      else if (eta > th + 5) warned[th] = false;
    }
    draw();
  }

  return {
    get speed() { return speed; },         // m/s
    get maxSpeed() { return maxSpeed; },
    get distance() { return distance; },   // metres travelled
    get state() { return state; },         // 'running' | 'saved' | 'crashed'
    get lever() { return lever; },
    get eta() { return eta; },             // seconds to the dead end
    get sinceEnd() { return sinceEnd; },   // seconds since the crash / since the signal

    // a lever was pushed (on = true) or put back (on = false); id: 'throttle' | 'slow' | 'brake'
    // hides the timer and speed text (the endings use this)
    hide() { el.style.display = 'none'; },
    setLever(id, on) {
      if (state === 'crashed') return;
      if (on) lever = id;
      else if (lever === id) lever = null;
    },

        // the train brakes to a full stop in this many seconds, whatever the levers do
    brakeToStop(seconds) {
      if (state === 'crashed') return;
      stopping = true;
      stopRate = speed / seconds;
      lever = null;
    },

    // the signal-pass button. Returns 'sent', 'already' or 'late'
    passSignal() {
      if (state === 'crashed') return 'late';
      if (state === 'saved') return 'already';
      state = 'saved';
      sinceEnd = 0;
      draw();
      onSaved();
      return 'sent';
    },

    update,
  };
}