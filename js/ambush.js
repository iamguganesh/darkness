// The apparition commits to its original approach. Turning away can evade the close-up.
export function createAmbush(darkness, cues) {
  let elapsed = -1, side = 1, struck = false;
  let origin, forward, distance, delay;
  const recoil = { pitch: 0, roll: 0 };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ramp = (t,a,b) => {
    const u = Math.max(0,Math.min(1,(t-a)/(b-a)));
    return u*u*(3-2*u);
  };
  function stop() {
    if (elapsed < 0) return;
    elapsed = -1;
    darkness.resetPose();
    recoil.pitch = recoil.roll = 0;
    cues.veil(0);
  }
  function start(x,z,dx,dz,d) {
    elapsed = 0;
    struck = false;
    side *= -1;
    origin = {x,z};
    forward = {x:dx/d,z:dz/d};
    distance = d;
    delay = side > 0 ? .24 : .47;
    cues.inhale(side);
    return delay + .68;
  }
  function update(dt,x,z) {
    if (elapsed < 0) return;
    elapsed += dt;
    const t = elapsed-delay;
    const rush = ramp(t,0,.23);
    const retreat = ramp(t,.35,.66);
    const reach = rush*(1-retreat);
    const lift = ramp(elapsed,0,delay);
    const d = distance + .12*lift - (distance-1.08)*reach;
    const arc = side*(.22*Math.sin(rush*Math.PI)+.09*lift);
    const pos = darkness.group.position;
    pos.set(origin.x+forward.x*d-forward.z*arc,-.12*lift-.26*reach,
            origin.z+forward.z*d+forward.x*arc);
    // Leave space for the face even when the player keeps walking.
    const gap = (pos.x-x)*forward.x+(pos.z-z)*forward.z;
    if (gap < 1.12) {
      pos.x += (1.12-gap)*forward.x;
      pos.z += (1.12-gap)*forward.z;
    }
    darkness.group.rotation.y = Math.atan2(x-pos.x,z-pos.z);
    darkness.setPose({
      lean: -.04*lift+.27*reach, flare: 1+2*reach, shake:.008*reach,
      armX:[-.18-.85*reach,-.18-1.21*reach],
      armZ:[.25*lift+.36*reach,.32*lift+.21*reach]
    });
    if (!struck && t >= .16) {
      struck = true;
      cues.strike(pos.x,pos.z);
    }
    const impact = Math.max(0,t-.16);
    const kick = Math.sin(impact*21)*Math.exp(-impact*8);
    recoil.pitch = reduce ? 0 : .11*kick;
    recoil.roll = reduce ? 0 : side*.075*kick;
    cues.veil(.48*reach);
  }
  return {start,update,stop,recoil};
}
