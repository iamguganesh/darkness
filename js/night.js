import * as T from 'three';

// A distant tree line behind the solid foreground trees. Each end of the
// texture wraps so branches can cross the join between consecutive segments.
export function horizon(host, tunnel=false, bridge=false) {
  const c=document.createElement('canvas');
  c.width=2048;
  c.height=512;
  const g=c.getContext('2d');
  const sky=g.createLinearGradient(0,0,0,512);
  sky.addColorStop(0,'#061320');
  sky.addColorStop(.55,'#708e9c');
  sky.addColorStop(.78,'#395667');
  sky.addColorStop(1,'#07121a');
  g.fillStyle=sky;
  g.fillRect(0,0,2048,512);
  for(let layer=0;layer<(tunnel||bridge?0:3);layer++){
    g.fillStyle=['#465f6d','#293f50','#132938'][layer];
    for(let i=0;i<130;i++){
      const x=Math.random()*2048, base=305+layer*44;
      const h=40+Math.random()*115+32*Math.sin(x/2048*Math.PI*6);
      for(const offset of [0,x<1024?2048:-2048]){
        const cx=x+offset;
        g.fillRect(cx-1,base-h,2,h+24);
        for(let j=0;j<40;j++){
          const y=base-h+j*h/45;
          const w=(j+3)*h*.005*(.5+Math.random()*.65)*(j%2?1:-1);
          g.beginPath();g.moveTo(cx,y);g.lineTo(cx+w,y+7+Math.abs(w)*.45);
          g.lineTo(cx,y+12);g.fill();
        }
      }
    }
  }
  if(!bridge && !tunnel){
    // Sink the distant tree line into the same dark colour as the forest floor.
    const haze=g.createLinearGradient(0,245,0,326);
    haze.addColorStop(0,'#09152200');
    haze.addColorStop(.55,'#0c1b2c88');
    haze.addColorStop(1,'#04090d');
    g.fillStyle=haze;
    g.fillRect(0,245,2048,267);
  }
  if(bridge){
    // Industrial waterfront with broken reflections below the bridge deck.
    for(let x=0;x<2048;x+=32){
      const h=15+Math.floor(Math.random()*90);
      g.fillStyle='#142534';
      g.fillRect(x,324-h,33,h);
      if(x%384===0){
        g.fillRect(x+12,145,9,179);
        g.fillStyle='#ff4230';g.fillRect(x+12,142,9,4);
      }
      for(let y=322-h;y<315;y+=11) for(let j=3;j<29;j+=8){
        if(Math.random()>.18) continue;
        g.fillStyle=Math.random()>.35?'#feb26e':'#98d4ef';
        g.fillRect(x+j,y,4,5);
      }
    }
    g.fillStyle='#112a39';g.fillRect(0,324,2048,188);
    for(let i=0;i<2000;i++){
      g.fillStyle=i%6?'#67859344':'#f5a46666';
      g.fillRect(Math.random()*2048,324+Math.random()**2*188,Math.random()*18,1);
    }
  }
  if(tunnel){
    g.fillStyle='#1b2831';g.fillRect(0,0,2048,512);
    for(let x=0;x<2048;x+=128){
      g.fillStyle='#10171c';g.fillRect(x,0,3,512);
      for(let y=0;y<512;y+=80)g.fillRect(x,y,128,2);
      for(let i=0;i<90;i++){
        g.fillStyle='rgba(5,7,8,.18)';
        g.fillRect(x+Math.random()*128,Math.random()*410,Math.random()*6,Math.random()*125);
      }
    }
    for(let x=128;x<2048;x+=256){
      const pool=g.createRadialGradient(x,237,0,x,237,142);
      pool.addColorStop(0,'#b8eaf3ed'); pool.addColorStop(1,'#50778a00');
      g.fillStyle=pool;g.fillRect(x-142,90,284,290);
      g.fillStyle='#d6f7ff';g.fillRect(x-22,232,44,4);
      g.fillStyle='#111c24';g.font='bold 26px monospace';g.fillText('B–07',x-30,284);
    }
  }
  for(let i=0;i<50000;i++){
    g.fillStyle=Math.random()<.5?'#07091122':'#accadc12';
    g.fillRect(Math.random()*2048,Math.random()*512,2,1);
  }
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  const mat=new T.MeshBasicMaterial({map,fog:false});
  // Fade down the length of the train so a recycled segment never pops into view.
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight = mix(outgoingLight*1.75,vec3(.0009,.0018,.0027),
        smoothstep(19.,44.,gl_FragCoord.z/gl_FragCoord.w));
      #include <opaque_fragment>`);
  };
  for(const side of [-1,1]){
    const mesh=new T.Mesh(new T.PlaneGeometry(96,24),mat);
    mesh.rotation.y=-side*Math.PI/2;
    mesh.position.set(side*(tunnel?16.7:17),tunnel?2:bridge?3.5:2.2,0);
    host.add(mesh);
  }
}

export function makeRain(group, low) {
  const positions=[];
  for(let i=0;i<(low?450:1500);i++){
    const x=(i%2?1:-1)*(2.55+Math.random()*7);
    const y=Math.random()*8, z=Math.random()*40-20;
    positions.push(x,y,z,x,y+.19,z-.38);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('tip',new T.Float32BufferAttribute(Array.from({length:positions.length/3},(_,i)=>i%2),1));
  const travel={value:0}, time={value:0}, drift={value:0};
  const mat=new T.LineBasicMaterial({color:0xaacedb,transparent:true,opacity:.25,depthWrite:false});
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{travel,time,drift});
    shader.vertexShader='attribute float tip; uniform float travel,time,drift;\n'+shader.vertexShader.replace('#include <begin_vertex>',`

      vec3 transformed=position;
      transformed.y=mod(position.y-.19*tip-time*9.,8.)-2.+.19*tip;
      transformed.z=mod(position.z+.38*tip+20.+travel,40.)-20.-drift*tip;`);
  };
  const rain=new T.LineSegments(geo,mat);
  rain.frustumCulled=false;
  group.add(rain);
  return (zone,dist,dt,speed)=>{
    rain.visible=zone==='bridge'||zone==='forest';
    travel.value=dist%40;
    drift.value=.025+speed*.012;
    time.value=(time.value+dt)%8;
  };
}
