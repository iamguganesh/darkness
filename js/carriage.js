import * as THREE from 'three';

// A single repeating wear map, sampled in metres instead of per-box UVs.
function wearTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#eee';
  g.fillRect(0,0,512,512);
  for (let i=0; i<18000; i++) {
    g.fillStyle = i%3 ? '#100c0a32' : '#fff9';
    g.fillRect(Math.random()*512,Math.random()*512,1,Math.random()*5);
  }
  for (let i=0; i<300; i++) {
    g.fillStyle = '#26170920';
    g.fillRect(Math.random()*512,Math.random()*512,Math.random()*4,Math.random()*95);
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}
const wear = wearTexture();

// Local coordinates keep the light pools attached to each cloned carriage on bends.
export function lightCarriage(material, level, brightness) {
  material.onBeforeCompile = shader => {
    shader.uniforms.lampLevel = level;
    shader.uniforms.wear = {value: wear};
    shader.uniforms.fullPower = brightness;
    shader.vertexShader = 'varying vec3 carPos;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\ncarPos = position;');
    shader.fragmentShader = `
      varying vec3 carPos;
      uniform float lampLevel, fullPower;
      uniform sampler2D wear;
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 surface = vec2(carPos.z + carPos.x, carPos.y + carPos.x);
      diffuseColor.rgb *= texture2D(wear, surface * .5).rgb;
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      vec3 p = abs(carPos);
      float dist = abs(mod(p.z, 5.) - 2.5);
      float pool = exp(-0.68 * dist * dist) * (1. - smoothstep(9.,11.,p.z));
      float edge = smoothstep(1.05,1.85,p.x);
      float floorMask = 1. - smoothstep(.01,.2,p.y);
      float lamp = .18 + pool * (1.5 + 2.6 * smoothstep(1.8,2.6,p.y));
      vec3 light = vec3(.39,.78,1.) * lamp;
      // Emergency markers over both vestibules and reflected on the deck.
      float end = smoothstep(8.7,12.5,p.z);
      light += vec3(5.,.14,.05) * end * (.25 + .75*smoothstep(1.3,2.5,p.y));
      light *= 1. - .86 * floorMask * edge;
      float reflection = exp(-5. * p.x*p.x) * pool;
      light += floorMask * (reflection * vec3(1.4,2.,2.6) + end * vec3(2.,.1,.04));
      totalEmissiveRadiance += diffuseColor.rgb * (lampLevel * light + fullPower);
    `);
  };
}

// Merge fittings with the existing shell to keep draw calls independent of detail.
export function fitCarriage(box, windows, poles) {
  for (const side of [-1, 1]) {
    box(.04,.005,24.8,0xac8548,side*1.11,.003,0);
    box(.08,.075,24.8,0x424950,side*1.51,2.55,0);
    box(.045,.04,24.8,0x596469,side*1.38,2.575,0);
    for (const [a,b] of [[-12.4,.84],[2.16,12.4]]) {
      box(.04,.095,b-a,0x8a3027,side*1.985,1.09,(a+b)/2);
      box(.06,.024,b-a,0xb39c72,side*1.97,1.16,(a+b)/2);
      box(.06,.15,b-a,0x121619,side*1.975,.08,(a+b)/2);
    }
    for (const z of windows) {
      for (const s of [-1,1]) {
        box(.06,.86,.045,0x505762,side*1.98,1.6,z+s*.52);
        box(.08,.045,1.08,0x505762,side*1.97,1.6+s*.42,z);
      }
      if (Math.abs(z)>5) {
        box(.055,.14,1.16,0x655d50,side*1.82,1.05,z);
        box(.045,.055,1.18,0x69757d,side*1.3,.405,z);
      }
    }
    for (const z of [-7.5,-2.5,2.5,7.5]) {
      box(.045,.06,1.54,0x505965,side*.18,2.57,z);
      for(let i=0;i<12;i++) box(.27,.018,.038,0x0e1115,side*1.14,2.596,z+i*.085-.47);
    }
  }
  for (const z of poles) {
    box(.12,.045,.12,0x464e54,0,.023,z);
    for (const h of [1.05,1.11,1.91,1.97]) box(.064,.04,.064,0xe6a644,0,h,z);
  }
  for(let i=-12;i<=12;i++) box(3.94,.002,.012,0x0c1014,0,.001,i);
}

export function addHaze(host, low) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,'white');
  grad.addColorStop(.26,'rgba(255,255,255,.35)');
  grad.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0,0,128,128);
  const map = new THREE.CanvasTexture(c);
  const glow = color => new THREE.SpriteMaterial({map,color,blending:THREE.AdditiveBlending,depthWrite:false});
  const ice = glow(0xaedfff), red = glow(0xff2515);
  for (const z of [-12.3,-7.5,-2.5,2.5,7.5,12.3]) {
    const end = Math.abs(z)>10;
    const sprite = new THREE.Sprite(end ? red : ice);
    sprite.position.set(0,end ? 2.32 : 2.51,z);
    sprite.scale.set(2.4,1.15,1);
    host.add(sprite);
    if (end) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(.58,.075,.05),
        new THREE.MeshBasicMaterial({color:0xff3825}));
      lamp.position.copy(sprite.position);
      host.add(lamp);
    }
  }
  const dust = new THREE.BufferGeometry();
  const points = [];
  for(let i=0;i<(low ? 0 : 340);i++)
    points.push(Math.random()*3.6-1.8,.2+Math.random()*2.1,Math.random()*24-12);
  dust.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  const motes = new THREE.Points(dust,new THREE.PointsMaterial({
    map,size:.032,color:0xc3e7ff,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
  }));
  if (!low) host.add(motes);
  return (t, level, beam) => {
    ice.opacity = .36*level;
    red.opacity = .86;
    motes.position.set(.13*Math.sin(t*.42),.14*Math.cos(t*.6),.29*Math.sin(t*.35));
    motes.material.opacity = .32*level+.4*beam;
  };
}
