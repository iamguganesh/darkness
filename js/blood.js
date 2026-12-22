// Paint the glass once. Only the smaller title canvas needs animation.
export function stainedGlass(quality) {
  const glass = document.createElement('canvas');
  glass.setAttribute('aria-hidden','true');
  glass.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  const scale = quality === 'low' ? .6 : quality === 'medium' ? 1 : 1.3;
  glass.width = 1600*scale;
  glass.height = 900*scale;
  const g = glass.getContext('2d');
  g.scale(scale,scale);
  let seed = 73;
  const random = () => (seed = 16807*seed % 2147483647)/2147483647;
  function stain(x,y,r,angle) {
    g.save();
    g.translate(x,y);
    g.rotate(angle);
    g.scale(r*(1+random()*1.7),r);
    g.fillStyle = random()>.6 ? '#a3080ee0' : '#550008e8';
    g.beginPath();
    for(let j=0;j<20;j++){
      const a = j*Math.PI/10, rad = .74+random()*.42;
      g.lineTo(Math.cos(a)*rad,Math.sin(a)*rad);
    }
    g.closePath();
    g.fill();
    g.restore();
  }
  function spray(x,y,size) {
    for(let i=0;i<560;i++){
      const angle=random()*Math.PI*2;
      const d=random()**2;
      const radius = (1-d)*size*(.002+.085*random()**6);
      const px=x+Math.cos(angle)*size*d;
      const py=y+Math.sin(angle)*size*d*.66;
      stain(px,py,radius,angle);
      if(i%19 || radius<4) continue;
      const length=radius*(2+random()*10);
      const w=radius*.21;
      g.fillStyle='#82030be8';
      g.beginPath();
      g.moveTo(px-w*2,py);
      g.quadraticCurveTo(px,py+length*.18,px-w*.55,py+length);
      g.arc(px,py+length,w,Math.PI,0,true);
      g.quadraticCurveTo(px+w*.46,py+length*.24,px+w*2,py);
      g.fill();
      g.fillStyle='#ed5351aa';
      g.fillRect(px-w*.36,py+length*.28,.85,length*.53);
    }
  }
  spray(50,-18,320);
  spray(-34,285,166);
  spray(1590,30,365);
  spray(1435,-23,260);
  spray(1560,886,300);
  spray(15,886,225);
  return glass;
}
