import * as T from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

// Sculpt in head space. The jaw and skull have separate pivots for the attack.
export function buildWraith(body) {
  const skull = new T.Group(), jaw = new T.Group();
  skull.position.set(0,1.84,.21);
  jaw.position.set(0,-.045,.067);
  body.add(skull);
  skull.add(jaw);
  const bone = [], mandible = [], shadow = [], eyes = [], mantle = [];
  const stone = new T.MeshStandardMaterial({vertexColors:true,roughness:.85,emissive:0x171417});
  // Compress only the bone highlights when the face passes through the torch.
  stone.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 bonePoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nbonePoint=position;');
    shader.fragmentShader = 'varying vec3 bonePoint;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
        float grain = fract(sin(dot(floor(bonePoint*410.),vec3(12.9898,78.233,31.72)))*43758.5453);
        float stains = sin(bonePoint.x*151.+sin(bonePoint.y*95.))*sin(bonePoint.z*185.);
        vec3 litBone = outgoingLight / (1. + 2.65*outgoingLight);
        outgoingLight = litBone * vec3(.98,.83,.73) * (.77 + .24*grain + .15*stains);
        #include <opaque_fragment>`);
  };
  const unlit = new T.MeshBasicMaterial({vertexColors:true});
  function part(list,geo,color) {
    const c = new T.Color(color), pos = geo.attributes.position;
    const colors = [];
    for(let i=0;i<pos.count;i++){
      const k = .73+.22*Math.sin(pos.getX(i)*153+pos.getY(i)*91)+.16*Math.random();
      colors.push(k*c.r,k*c.g,k*c.b);
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    list.push(geo);
  }
  function oval(list,x,y,z,w,h,d,col,roll=0) {
    part(list,new T.SphereGeometry(1,20,14).scale(w,h,d).rotateZ(roll).translate(x,y,z),col);
  }
  function spur(list,a,b,r,end,color) {
    const from=new T.Vector3(...a), to=new T.Vector3(...b);
    const axis=to.clone().sub(from);
    const geo=new T.CylinderGeometry(end,r,axis.length(),8);
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()));
    geo.translate(...from.lerp(to,.5).toArray());
    part(list,geo,color);
  }
  const ivory=0xb6a38b, ash=0x867469;
  oval(bone,0,.073,0,.155,.188,.131,ivory);
  oval(bone,0,-.021,.083,.092,.076,.069,ash);
  oval(shadow,0,-.109,.079,.101,.099,.054,0x100306);
  spur(shadow,[0,-.045,.153],[0,.015,.153],.022,.003,0x0f0708);
  for(const s of [-1,1]){
    oval(shadow,s*.066,.055,.118,.058,.044,.027,0x030103,s*.29);
    oval(eyes,s*.065,.052,.146,.008,.014,.005,0xff4524,s*.2);
    oval(bone,s*.071,.096,.115,.084,.023,.035,ivory,s*.31);
    oval(bone,s*.102,-.002,.084,.043,.031,.041,ivory,s*.46);
    spur(bone,[s*.12,.006,.095],[s*.075,-.065,.128],.024,.008,ash);
    spur(mandible,[s*.112,.05,0],[s*.075,-.121,.058],.014,.021,ash);
    spur(mandible,[s*.075,-.12,.058],[0,-.138,.079],.021,.014,ivory);
    // Broken antlers grow backwards, clear of the carriage roof.
    const horn=[[.12,.13,0],[.245,.21,-.045],[.31,.315,-.12],[.43,.37,-.19],[.475,.46,-.24]];
    const point=([x,y,z])=>[s*x,y*(s<0?.86:1),z];
    for(let i=0;i<4;i++) spur(bone,point(horn[i]),point(horn[i+1]),.047-i*.011,.036-i*.011,0x665654);
    spur(bone,point(horn[1]),point([.214,.395,-.025]),.023,.001,ash);
    spur(bone,point(horn[2]),point([.48,.283,-.085]),.02,.001,ash);
    for(let i=0;i<5;i++){
      const x=s*(.008+i*.016), z=.148-i*i*.0014;
      spur(bone,[x,-.053,z],[x*.96,-.092-(i===3?.038:.009*Math.sin(i)),z+.006],.009,.001,ivory);
      spur(mandible,[x,-.133+i*.003,z-.066],[x*.93,-.094+i*.004,z-.065],.008,.001,ivory);
    }
    for(let i=0;i<6;i++){
      const y=1.59-i*.092;
      const w=.397-i*.035;
      spur(mantle,[s*w,y,.07],[s*.16,y-.123,.207-i*.012],.036,.023,0x42393b);
      spur(mantle,[s*.16,y-.123,.207-i*.012],[s*.025,y-.14,.228-i*.013],.023,.004,0x84746a);
    }
    for(let i=0;i<5;i++) spur(mantle,[s*(.21+i*.045),1.65,.02],[s*(.24+i*.087),1.93-i*.065,-.14],.055,.001,0x524950);
  }
  function bake(host,list,material) {
    host.add(new T.Mesh(mergeGeometries(list),material));
    list.forEach(g=>g.dispose());
  }
  const ember = new T.MeshBasicMaterial({vertexColors:true,fog:false});
  bake(skull,bone,stone);
  bake(skull,shadow,unlit);
  bake(skull,eyes,ember);
  bake(jaw,mandible,stone);
  bake(body,mantle,stone);
  return (t,attack)=>{
    const breath=Math.sin(t*1.81);
    const snap=Math.tanh(9*Math.sin(t*1.23))*.5+.5;
    skull.rotation.set(.19+breath*.052+attack*.13,.13*Math.sin(t*.86),(.06-.26*snap)*(1-attack));
    skull.position.z=.21+.018*breath+.074*attack;
    jaw.rotation.x=.04+.085*breath+.43*attack-.04*snap*Math.sin(t*24);
    ember.color.setRGB(1.45+attack,.9+.3*breath,.75);
  };
}
