// Run with node tests/pursuit.mjs
import assert from 'node:assert/strict';
import { createHunter } from '../js/pursuit.js';

const poles = [-10,-5,0,5,10];
const hunter = createHunter(poles, () => .25);
hunter.hear(.8);
hunter.hear(.5);
assert.equal(hunter.listen(0),1);
assert.equal(hunter.listen(7),0);

for (const dt of [1/20,1/30,1/60,1/120]) {
  for (const roll of [.05,.48,.95]) {
    const ai = createHunter(poles, () => roll);
    const g = {x:0,z:7};
    const plan = ai.begin(0,-7);
    let passed = false;
    for (let t=0;t<5;t+=dt) {
      const old = {...g};
      ai.move(g,0,-7,dt,4,1.3);
      assert.ok(Math.hypot(g.x-old.x,g.z-old.z) <= 4*1.34*dt+1e-8);
      assert.ok(Math.abs(g.x)<=1 && Math.hypot(g.x,g.z+7)>=1.3-1e-8);
      if (old.z>0 && g.z<=0) {
        passed = true;
        assert.ok(Math.abs(g.x)>.25);
      }
    }
    assert.ok(passed);
    for (let t=0;t<1;t+=dt) ai.move(g,0,-7,dt,4);
    assert.ok(Math.hypot(g.x,g.z+7)<.9);
    assert.notEqual(ai.begin(0,-7),plan);
  }
}

// A strafe is anticipated. A sudden reversal should initially throw off the lead.
const ai = createHunter([], () => .95);
assert.equal(ai.begin(0,0),'intercept');
const g = {x:0,z:6};
for (let n=1;n<=10;n++) ai.move(g,n*.03,0,1/60,4);
assert.ok(g.x>.03);
const before = g.x;
ai.move(g,.27,0,1/60,4);
assert.ok(g.x>before);
console.log('Pursuit checks passed');
