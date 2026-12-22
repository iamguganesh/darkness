// Scene time in seconds, bass note (MIDI), phrase, seconds per note.
// Rests leave room for dialogue, impacts and the station chime.
const themes = {
  intro: [
    [0,38,[62,69,65,63],1.55], [6.5,34,[58,57,53],1.7],
    [17,38,[62,69,65,63],1.35], [23,33,[57,64,61],1.15],
    [27,38,[50,57,53,51],1.2], [32.4,39,[63,62,58,57,51,50],1.04],
    [39.6,33,[57,58,57,51,50,45],.86], [46.6,26,[62,63,74],.7],
    [50,38,[50,51,38],1.18]
  ],
  rear: [
    [0,38,[62,69],1.2], [3.4,34,[50,53,57,58,57,53],.62],
    [7.9,33,[61,60],.85], [9.7,26,[62,63,69,70],.92],
    [13.6,27,[63,62,50],1.36]
  ],
  platform: [
    [0,38,[62,65,69],1.83], [5.4,41,[72,69],1.28],
    [9,34,[58,65,69,68],1.1], [14.5,33,[57,58,65,64,63],.83],
    [19,27,[51,58,63,62,51,50],.62], [23,26,[74,75,62],1.12]
  ],
  door: [
    [0,38,[62,63],1.1], [2.55,33,[45,52,57,58],.42],
    [4.4,27,[51,50,45],.48], [6,38,[62,69,65,63],.77],
    [9.3,39,[63,62,51,50],.72], [12,26,[38,39],.55]
  ]
};

export function cinematicSound(scene, existing, muted) {
  let ctx = existing;
  const silent = {tick(){}, stop(){}};
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch { return silent; }
  }
  if (typeof ctx.createGain !== 'function') return silent;
  const bus=ctx.createGain();
  bus.gain.value=.78;
  bus.connect(ctx.destination);
  const echo=ctx.createDelay();
  echo.delayTime.value=.43;
  const tail=ctx.createGain();
  tail.gain.value=.24;
  echo.connect(tail).connect(bus);
  tail.connect(echo);
  const wave=ctx.createPeriodicWave(new Float32Array(8),new Float32Array([0,1,.47,.21,.06,.13,.045,.024]));
  const hz=n=>440*2**((n-69)/12);
  function voice(freq,to,level,attack,len,pan,bowed=false) {
    const t=ctx.currentTime, osc=ctx.createOscillator(), amp=ctx.createGain();
    const p=ctx.createStereoPanner();
    p.pan.value=pan;
    if (bowed) osc.setPeriodicWave(wave);
    osc.frequency.setValueAtTime(freq,t);
    osc.frequency.exponentialRampToValueAtTime(to,t+len);
    amp.gain.setValueAtTime(0,t);
    amp.gain.linearRampToValueAtTime(level,t+attack);
    amp.gain.exponentialRampToValueAtTime(.00001,t+len);
    osc.connect(amp).connect(p).connect(bus);
    if (!bowed) p.connect(echo);
    osc.start(t);
    osc.stop(t+len+.01);
  }
  let last=-1, step=-1, stopped=false;
  const cues=[];
  for(const [at,bass,notes,beat] of themes[scene]){
    const duration=notes.length*beat+1.6;
    cues.push([at,()=>{
      voice(hz(bass),hz(bass)*.99,.074,.48,duration,-.23,true);
      voice(hz(bass)*1.503,hz(bass)*1.47,.043,.72,duration,.28,true);
    }]);
    notes.forEach((n,i)=>cues.push([at+i*beat,()=>{
      const f=hz(n), pan=i%2?.32:-.32;
      voice(f,f*.997,.047,.012,3.15,pan);
      voice(f*2.012,f*2,.012,.008,1.55,-pan);
      voice(f*2.71,f*2.69,.006,.004,.91,pan);
    }]));
  }
  cues.sort((a,b)=>a[0]-b[0]);
  let next=0, gliss=false;
  const visibility=()=>document.hidden ? ctx.suspend() : ctx.resume();
  if(scene!=='intro') document.addEventListener('visibilitychange',visibility);
  return {
    tick(t, stride=0){
      if(stopped || t<=last) return;
      last=t;
      while(next<cues.length && cues[next][0]<=t){
        const [at,play]=cues[next++];
        if(!muted && t-at<.2) play();
      }
      if(scene!=='door') return;
      // Landing, steps and the passing blade remain audible with music off.
      if(step<0 && t>=2.55){
        voice(117,29,.29,.015,.53,0,true);
        step=0;
      }
      if(t>2.8 && Math.floor(stride/Math.PI)>step){
        step=Math.floor(stride/Math.PI);
        voice(108,44,.105,.009,.15,step%2?.24:-.24,true);
      }
      if(!muted && t>=4.18 && t<4.25 && !gliss){
        gliss=true;
        voice(234,58,.07,.045,1.5,-.52,true);
      }
    },
    stop(){
      if(stopped) return;
      stopped=true;
      document.removeEventListener('visibilitychange',visibility);
      bus.gain.setTargetAtTime(0,ctx.currentTime,.13);
      if(!existing) setTimeout(()=>ctx.close(),900);
    }
  };
}

export function endingFrame(root,card,title) {
  root.classList.add('film');
  card.classList.add('film-card');
  const name=document.createElement('div');
  name.className='film-name';
  name.textContent=title;
  card.firstElementChild.after(name);
}
