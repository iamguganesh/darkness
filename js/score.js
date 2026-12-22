// Original score in D minor. The audio clock keeps the pulse steady between frames.
export function createScore(ctx) {
  function gain(to, level = 0) {
    const node = ctx.createGain();
    node.gain.value = level;
    node.connect(to);
    return node;
  }
  const master = gain(ctx.destination);
  const bed = gain(master);
  const tension = gain(master);
  const notes = gain(master, 1);
  const delay = ctx.createDelay();
  delay.delayTime.value = .39;
  notes.connect(delay);
  const echo = gain(master, .27);
  delay.connect(echo);
  echo.connect(delay);

  // Slightly detuned bowed notes beat against one another like vibrating rails.
  const harmonics = new Float32Array([0,1,.54,.32,.09,.16,.08,.05,.03,.016]);
  const bow = ctx.createPeriodicWave(new Float32Array(harmonics.length), harmonics);
  function voice(to, hz, pan, start, level, wave = bow) {
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(wave);
    osc.frequency.value = hz;
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = pan;
    stereo.connect(to);
    const amp = gain(stereo, level);
    osc.connect(amp);
    osc.start(start);
    return {osc, volume:amp.gain};
  }
  const start = ctx.currentTime;
  for (const [hz, pan, level] of [[73.42,-.22,.047],[73.73,.25,.035],[110,.48,.018],[146.56,-.53,.015]]) {
    voice(bed,hz,pan,start,level);
  }
  for (const [hz, pan] of [[155.56,-.5],[220.5,.32],[311.8,.58],[329.63,-.32]]) {
    const {osc} = voice(tension,hz,pan,start,.015);
    const vibrato = ctx.createOscillator();
    vibrato.frequency.value = 3.2 + pan;
    vibrato.connect(gain(osc.detune, 9));
    vibrato.start();
  }

  const sine = ctx.createPeriodicWave(new Float32Array(2),new Float32Array([0,1]));
  function note(at, hz, end, peak, attack, length, pan, wave = bow) {
    const {osc,volume} = voice(notes,hz,pan,at,0,wave);
    osc.frequency.setValueAtTime(hz,at);
    osc.frequency.exponentialRampToValueAtTime(end,at+length);
    volume.setValueAtTime(0,at);
    volume.linearRampToValueAtTime(peak,at+attack);
    volume.exponentialRampToValueAtTime(.00001,at+length);
    osc.stop(at+length+.01);
  }
  function bell(at, hz, pan) {
    for (const [ratio, level, length] of [[1,.034,5],[2.013,.012,3],[2.72,.006,1.8],[4.16,.003,.8]]) {
      note(at,hz*ratio,hz*ratio*.994,level,.012,length,pan,sine);
    }
  }

  const motif = [293.66,440,311.13,220,293.66,349.23,277.18,146.83];
  let phrase = 0, beat = 0, nextBell = start+.25, nextBeat = start;
  let last = -1, previous = '', saved = false, arrived = false;
  function update(s) {
    const now = ctx.currentTime;
    if (now-last < .04) return;
    last = now;
    const mode = s.over ? 'over' : s.attack ? 'attack' : s.blackout ? 'dark'
      : s.arrived ? 'arrival' : s.tunnel ? 'tunnel' : 'explore';
    const urgency = Math.max(0,1-s.seconds/45);
    const pressure = Math.max(s.danger, urgency, s.rescue ? .36 : 0, s.tunnel ? .25 : 0);
    const quiet = s.speech || s.hush;
    master.gain.setTargetAtTime(s.muted || s.over ? 0 : quiet ? .18 : 1, now, quiet || s.muted ? .035 : .18);
    if (s.over) return;

    const dark = mode === 'dark';
    bed.gain.setTargetAtTime(dark ? .06 : s.arrived ? .27 : .78, now, dark ? .065 : .52);
    tension.gain.setTargetAtTime(dark || s.arrived ? 0 : pressure, now, .19);
    if (mode !== previous) {
      if (dark) note(now,146,37,.086,.035,1.8,0);
      if (mode === 'tunnel') note(now,220,207,.032,.95,4.6,-.55);
      if (mode === 'attack') {
        note(now,311,466,.043,.12,1.22,.43);
        note(now,294,415,.043,.14,1.3,-.43);
        beat = 0;
        nextBeat = now;
      }
      if (previous === 'dark' && mode === 'explore') bell(now,155.56,-.4);
      previous = mode;
    }
    if ((!saved && s.saved) || (!arrived && s.arrived)) {
      const chord = s.arrived ? [293.66,440,587.33] : [220,293.66,349.23];
      chord.forEach((hz,i)=>bell(now+i*.45,hz,(i-1)*.36));
      nextBell = now+7;
    }
    saved = s.saved;
    arrived = s.arrived;
    if (dark || quiet || s.arrived) return;
    if (pressure < .5 && !s.attack && now >= nextBell) {
      bell(now,motif[phrase],phrase%2 ? .37 : -.37);
      nextBell = now + [1.25,2.5,1.25,8.75,2.5,1.25,2.5,11.25][phrase];
      phrase = (phrase+1)%motif.length;
    }
    if (pressure >= .32 || s.attack) {
      nextBeat = Math.max(now,nextBeat);
      while (nextBeat < now+.11) {
        const hz = [73.42,146.83,110,73.42,77.78,146.83,110,69.3][beat%8];
        if (beat%2 === 0 || s.attack || urgency>.66) {
          note(nextBeat,hz*1.04,hz,.041+.047*pressure,.017,.48,beat%2 ? .25 : -.15);
        }
        nextBeat += 30/(69+pressure*64);
        beat++;
      }
    }
  }
  return {update};
}
