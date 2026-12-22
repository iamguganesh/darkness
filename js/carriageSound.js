// Short local sounds share the gameplay context so endings and pauses silence them.
export function carriageSound(ctx, noise) {
  const bus = ctx.createGain();
  bus.connect(ctx.destination);
  const echo = ctx.createDelay();
  echo.delayTime.value = .087;
  const wall = ctx.createBiquadFilter();
  wall.frequency.value = 1750;
  const tail = ctx.createGain();
  tail.gain.value = .24;
  bus.connect(echo).connect(wall).connect(tail).connect(ctx.destination);
  tail.connect(echo);

  function note(type, hz, end, volume, attack, duration, pan, delay = 0) {
    const at = ctx.currentTime + delay;
    const env = ctx.createGain(), stereo = ctx.createStereoPanner();
    stereo.pan.value = pan;
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(volume,at+attack);
    env.gain.exponentialRampToValueAtTime(.00001,at+duration);
    env.connect(stereo).connect(bus);
    const hiss = type === 'noise';
    const src = hiss ? ctx.createBufferSource() : ctx.createOscillator();
    const pitch = hiss ? ctx.createBiquadFilter() : src;
    if (hiss) {
      src.buffer = noise;
      src.loop = true;
      pitch.type = 'bandpass';
      pitch.Q.value = 3;
      src.connect(pitch);
    } else src.type = type;
    pitch.frequency.setValueAtTime(hz,at);
    pitch.frequency.exponentialRampToValueAtTime(end,at+duration);
    pitch.connect(env);
    src.start(at);
    src.stop(at+duration+.01);
  }

  function knock(pan, at, force) {
    note('noise',1850,460,.24*force,.003,.135,pan,at);
    note('sine',158,71,.13*force,.006,.39,pan,at);
    note('sine',418,406,.027*force,.004,.6,pan,at);
  }

  let next = 10, lastTube = -1, wasDark = false, inTunnel = false;
  let side = -.8;
  return (t, state) => {
    const { tunnel, dark, quiet, duck, moving, fault, pan, distance } = state;
    bus.gain.setTargetAtTime(quiet ? .015 : duck,ctx.currentTime,.055);
    if (dark && !wasDark && !quiet) {
      knock(.12,0,1);
      note('triangle',105,32,.065,.018,.88,0);
    }
    if (tunnel && !inTunnel && moving) next = Math.min(next,t+1.6);
    wasDark = dark;
    inTunnel = tunnel;
    if (quiet || dark || duck < .4) return;
    if (fault && t-lastTube > 1.65) {
      lastTube = t;
      const gain = 1/(1+.24*distance);
      note('noise',3500,1240,.145*gain,.003,.19,pan);
      note('sawtooth',101,94,.029*gain,.008,.36,pan);
      note('noise',2240,750,.08*gain,.005,.23,pan,.11);
    }
    if (t < next || !moving) return;
    next = t + 13 + Math.random()*14;
    side *= -1;
    if (tunnel || side < 0) {
      // Steel under strain, with two resonances sliding out of tune.
      const f = 295 + Math.random()*90;
      note('noise',940,380,.093,.49,1.97,side);
      note('sine',f,f*.63,.026,.43,2.1,side);
      note('sine',f*1.52,f*.87,.012,.57,1.76,side);
    } else {
      knock(side,0,.79);
      knock(side,.29,.53);
      knock(side*.74,1.04,.36);
    }
  };
}
