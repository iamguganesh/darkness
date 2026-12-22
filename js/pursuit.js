// A plan lasts for a whole encounter. Random choices happen at commitment,
// never per frame, so the player's reaction window survives a slow device.
const clamp = (x, limit) => Math.max(-limit, Math.min(limit, x));

export function createHunter(poles, random = Math.random) {
  const tactics = ['rush', 'feint', 'intercept'];
  let previous, tactic, side, pauseAt, elapsed, speed, x, z, vx, vz;
  let noise = 0;
  return {
    hear(amount) { noise = Math.min(1, noise + amount); },
    listen(dt) {
      noise = Math.max(0, noise - dt * .16);
      return noise;
    },
    begin(px, pz) {
      const choices = tactics.filter(t => t !== previous);
      tactic = choices[Math.floor(random() * choices.length)];
      previous = tactic;
      side = random() < .5 ? -1 : 1;
      pauseAt = .55 + random() * .65;
      x = px;
      z = pz;
      elapsed = speed = vx = vz = noise = 0;
      return tactic;
    },
    move(g, px, pz, dt, pace, standOff = 0) {
      if (dt <= 0) return 0;
      elapsed += dt;
      // Smooth observed movement. A last-second reversal can fool the lead.
      const blend = 1 - Math.exp(-dt * 6);
      vx += (clamp((px-x)/dt, 6) - vx) * blend;
      vz += (clamp((pz-z)/dt, 6) - vz) * blend;
      x = px;
      z = pz;
      const distance = Math.hypot(px-g.x, pz-g.z);
      const lead = Math.min(.48, Math.max(0, distance-1.5)*.12);
      const predict = tactic === 'intercept' ? lead : lead*.26;
      let tx = clamp(px + vx*predict, 1);
      let tz = clamp(pz + vz*predict, 11.8);
      let rate = 1;
      if (tactic === 'feint') {
        const age = elapsed - pauseAt;
        if (age < 0) tx = clamp(tx + side*lead, 1);
        else if (age < .36) rate = .04;
        else if (age < 1.05) rate = 1.34;
      } else if (tactic === 'rush') {
        rate = elapsed < .65 ? .77 : elapsed < 1.55 ? 1.22 : 1;
      }
      // Choose a stable lane around the next centre pole, then merge back.
      for (const pole of poles) {
        const dz = pole-g.z;
        if (Math.abs(dz)>1.35 || dz*(tz-g.z)<0 || Math.abs(tz-g.z)<Math.abs(dz)) continue;
        const lane = Math.abs(g.x)>.19 ? Math.sign(g.x) : side;
        tx = lane*.57;
        tz = pole + Math.sign(tz-g.z)*.32;
        break;
      }
      speed += (pace*rate-speed)*(1-Math.exp(-dt*10));
      const dx = tx-g.x, dz = tz-g.z;
      const length = Math.hypot(dx,dz);
      const step = Math.min(length,speed*dt,Math.max(0,distance-standOff));
      if (step > 0) {
        g.x += dx * step/length;
        g.z += dz * step/length;
      }
      return step/dt;
    }
  };
}
