import * as THREE from 'three';

// Paint and rubber are generated once, then reused by all eight cars.
function surfaceMap(deck) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  let seed = deck ? 746 : 154;
  const rand = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  g.fillStyle = '#d6d4cc';
  g.fillRect(0,0,512,512);
  if (deck) {
    for (let x=0;x<512;x+=16) for (let y=0;y<512;y+=16) {
      g.fillStyle = '#626260';
      g.beginPath();
      g.arc(x+8,y+8,5,0,Math.PI*2);
      g.fill();
      g.fillStyle = '#bdbcb9';
      g.beginPath();
      g.arc(x+8,y+7,4,0,Math.PI*2);
      g.fill();
    }
  } else {
    for (const x of [0,256]) {
      const edge = g.createLinearGradient(x,0,x+256,0);
      for (const [pos,color] of [[0,'#180e0acc'],[.08,'#25130922'],[.6,'#fff1'],[.97,'#31190e22'],[1,'#301c1099']])
        edge.addColorStop(pos,color);
      g.fillStyle = edge;
      g.fillRect(x,0,256,512);
      g.fillStyle='#241e1b';
      g.fillRect(x,0,2,512);
      g.fillStyle='#fff';
      g.fillRect(x+3,0,1,512);
      for (const dx of [11,245]) for(let y=48;y<512;y+=128) {
        g.fillStyle='#342c26';
        g.beginPath();
        g.arc(x+dx,y,3.5,0,Math.PI*2);
        g.fill();
        g.fillStyle='#ddd';
        g.fillRect(x+dx-2,y-2,4,2);
        if(rand()<.42) {
          const drip=g.createLinearGradient(0,y,0,y+85);
          drip.addColorStop(0,'#792c0cda');
          drip.addColorStop(1,'#5b250400');
          g.fillStyle=drip;
          g.fillRect(x+dx-2,y+3,4,85);
        }
      }
    }
  }
  for(let i=0;i<850;i++) {
    const x=rand()*512,y=rand()*512,r=rand()*38+2;
    const stain=g.createRadialGradient(x,y,0,x,y,r);
    stain.addColorStop(0,i%4 ? '#25170320' : '#ffffff52');
    stain.addColorStop(1,'#28130200');
    g.fillStyle=stain;
    g.fillRect(x-r,y-r,2*r,2*r);
  }
  for(let i=0;i<24000;i++) {
    g.fillStyle=i%3 ? '#150d084a' : '#ffffff66';
    g.fillRect(rand()*512,rand()*512,rand()*2,rand()*(i%45 ? 3 : 57));
  }
  const tex=new THREE.CanvasTexture(c);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  return tex;
}
const panels = surfaceMap(false), rubber = surfaceMap(true);

// The diffuser, its halo and the reflected light share the same four circuits.
const tubes = {value:new THREE.Vector4(1,1,1,1)};
const circuit = `
  uniform vec4 tubes;
  float circuitAt(float z) {
    return z<0. ? (z < -5. ? tubes.x : tubes.y) : (z < 5. ? tubes.z : tubes.w);
  }`;
export function wireLamps(mat) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.tubes=tubes;
    shader.vertexShader='varying vec3 fixture;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nfixture=position;');
    shader.fragmentShader=circuit+'\nvarying vec3 fixture;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      float cap=abs(mod(fixture.z,5.)-2.5);
      diffuseColor.rgb *= circuitAt(fixture.z)*(1.-.75*smoothstep(.53,.7,cap));`);
  };
}

export function cushion(w,h,d,x,y,z) {
  const geo=new THREE.BoxGeometry(w,h,d,6,6,6);
  const p=geo.attributes.position, v=new THREE.Vector3(), core=v.clone();
  const limit=new THREE.Vector3(w/2-.038,h/2-.038,d/2-.038);
  const min=limit.clone().negate();
  for(let i=0;i<p.count;i++) {
    v.fromBufferAttribute(p,i);
    core.copy(v).clamp(min,limit);
    v.sub(core).setLength(.038).add(core);
    p.setXYZ(i,v.x,v.y,v.z);
  }
  geo.computeVertexNormals();
  return geo.translate(x,y,z);
}

// Local coordinates keep the light pools attached to each cloned carriage on bends.
export function lightCarriage(material, level, brightness) {
  material.onBeforeCompile = shader => {
    shader.uniforms.lampLevel = level;
    shader.uniforms.wear = {value: panels};
    shader.uniforms.rubber = {value: rubber};
    shader.uniforms.tubes = tubes;
    shader.uniforms.fullPower = brightness;
    shader.vertexShader = 'varying vec3 carPos;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\ncarPos = position;');
    shader.fragmentShader = `
      varying vec3 carPos;
      uniform float lampLevel, fullPower;
      uniform sampler2D wear, rubber;
      ${circuit}
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 q = abs(carPos);
      vec2 uv = vec2(q.z>12.35 ? carPos.x : carPos.z, carPos.y);
      if(q.y>2.54) uv=carPos.zx;
      vec3 patina = texture2D(wear, uv/vec2(3.,2.6)).rgb;
      float damp = 0.;
      if(q.y<.012) {
        vec3 tread = texture2D(rubber,carPos.xz*.55).rgb;
        damp = smoothstep(.35,.72,texture2D(wear,carPos.xz*vec2(.36,.17)).r);
        patina=tread*1.26;
      } else if(q.x>1.28 && q.x<1.94 && q.y>.39 && q.y<1.16) {
        float seam = abs(mod(carPos.z+.5,.75)-.375);
        patina = vec3(.62+.65*patina.r) * (.45+.55*smoothstep(.005,.026,seam));
      }
      diffuseColor.rgb *= patina;
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      vec3 p = abs(carPos);
      float dist = abs(mod(p.z, 5.) - 2.5);
      float pool = exp(-0.68 * dist * dist) * (1. - smoothstep(9.,11.,p.z));
      float edge = smoothstep(1.05,1.85,p.x);
      float floorMask = 1. - smoothstep(.01,.2,p.y);
      float tube = circuitAt(carPos.z);
      float lamp = .15 + tube * pool * (2.45 + 3.1 * smoothstep(1.8,2.6,p.y));
      vec3 light = mix(vec3(.38,.76,1.), vec3(.97,.83,.49), smoothstep(4.,6.,carPos.z)) * lamp;
      float spill = exp(-3.*abs(p.z-1.5)) * smoothstep(.3,2.,p.x);
      light += vec3(2.8,.28,.07) * spill;
      light *= 1.-.48*smoothstep(1.6,2.,p.x)*smoothstep(2.25,2.6,p.y);
      // Emergency markers over both vestibules and reflected on the deck.
      float end = smoothstep(8.7,12.5,p.z);
      light += vec3(5.,.14,.05) * end * (.25 + .75*smoothstep(1.3,2.5,p.y));
      light *= 1. - .86 * floorMask * edge;
      float reflection = exp(-7. * p.x*p.x) * pool * tube * (.3+2.8*damp);
      float pole = length(vec2(p.x, 2.5-dist));
      light *= 1.-.91*floorMask*(1.-smoothstep(.02,.27,pole));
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
    // Slatted baggage racks suspended from the roof.
    for(const end of [-1,1]) {
      for(let j=0;j<5;j++) box(.032,.034,6.4,0x737b79,side*(1.44+j*.12),2.11,end*7.8);
      for(const z of [4.64,6.74,8.84,10.96]) {
        box(.58,.05,.045,0x515b60,side*1.71,2.07,end*z);
        box(.035,.49,.045,0x5c6568,side*1.44,2.33,end*z);
      }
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
  const ice = [], red = glow(0xff2515);
  for (const z of [-12.3,-7.5,-2.5,2.5,7.5,12.3]) {
    const end = Math.abs(z)>10;
    const sprite = new THREE.Sprite(end ? red : glow(z>5 ? 0xffd597 : 0xaedfff));
    if (!end) ice.push(sprite.material);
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
  return (t, level, beam, failing, voltage) => {
    tubes.value.set(1,1,1,1).setComponent(failing,voltage);
    ice.forEach((mat,i)=>{ mat.opacity = .48*level*tubes.value.getComponent(i); });
    red.opacity = .86;
    motes.position.set(.13*Math.sin(t*.42),.14*Math.cos(t*.6),.29*Math.sin(t*.35));
    motes.material.opacity = .32*level+.4*beam;
  };
}

// A broken trail leading away from the side doors in the starting car.
export function addTrail(host) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  for (let i=0;i<9;i++) {
    const s = i%2 ? 1 : -1;
    g.save();
    g.translate(109+21*s+76*Math.exp(-i),965-110*i);
    g.rotate(s*.17-.68*Math.exp(-i));
    g.globalAlpha = 1-i*.074;
    g.beginPath();
    g.ellipse(0,-11,12,19,0,0,Math.PI*2);
    g.ellipse(-s,18,10,10,0,0,Math.PI*2);
    g.fill();
    for (let j=0;j<35;j++) {
      g.globalAlpha = Math.random()*.58;
      g.fillRect((Math.random()-.5)*57,(Math.random()-.5)*79,1+Math.random()*3,1+Math.random()*5);
    }
    g.globalCompositeOperation = 'destination-out';
    g.globalAlpha = .82;
    for (let y=-26;y<28;y+=6) g.fillRect(-13,y,26,2);
    for(let j=0;j<160;j++) g.fillRect(Math.random()*24-12,Math.random()*59-30,2,2);
    g.restore();
  }
  const mat = new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(c), color:0x731206, transparent:true, depthWrite:false
  });
  const trail = new THREE.Mesh(new THREE.PlaneGeometry(1.4,5.6),mat);
  trail.rotation.x=-Math.PI/2;
  trail.position.set(.39,.003,-1.52);
  host.add(trail);
  return (visible,level,beam) => {
    trail.visible=visible;
    mat.color.setRGB(.105*level+.13*beam,.004*level,.002*level);
  };
}
