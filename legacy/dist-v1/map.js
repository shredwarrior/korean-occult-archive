import {Vector3, OrthographicCamera, Color} from './vendor/three.module.min.js';

const stops = [
  ['jangsanbeom','Jangsanbeom','Granite ridge','A white, shaggy figure among the rocks of Jangsan.',-5,-4],
  ['changgwi','Changgwi','Pine forest','The tiger travels with the ghost of its last victim.',-6,2],
  ['sansin','Sansin','High shrine','A mountain guardian looks out over the slopes.',0,-6],
  ['golden-pig','Golden Pig','Mountain hollow','A golden pig gives a mountain its name in a Boeun telling.',4,-4],
  ['arang','Arang','River pavilion','The Miryang story begins at a pavilion above the river.',2,2],
  ['bulgasari','Bulgasari','Village forge','Household needles and farm tools feed the growing beast.',6,5]
];
const river = z=>1.8*Math.sin(z*.44)+.4;
function altitude(x,z){
  const peak=(a,b,h,r)=>h*Math.exp(-((x-a)**2+(z-b)**2)/r);
  const hills=peak(-5,-4,4.6,12)+peak(0,-6,4.8,7)+peak(5,-5,3.7,9)+peak(-7,3,1.7,10);
  return (.38+hills+.16*Math.sin(x*2+z)*Math.cos(z*1.3))*Math.min(1,Math.abs(x-river(z))*.85);
}
export function mount(host){
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  host.replaceChildren(canvas);
  const bar=document.createElement('div');
  bar.className='atlas-tools';
  host.after(bar);
  const select=document.createElement('select');
  select.setAttribute('aria-label','Choose an encounter');
  select.add(new Option('Explore the whole valley',''));
  for(const [id,name,place] of stops) select.add(new Option(place+' · '+name,id));
  bar.append(select);
  const info=document.createElement('p');
  bar.after(info);
  const camera=new OrthographicCamera(-10,10,10,-10,.1,120);
  const faces=[];
  const vertex=(x,z)=>new Vector3(x,altitude(x,z),z);
  const light=new Vector3(-.45,1,.25).normalize();
  function face(a,b,c,color){
    const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const shade=new Color(color).multiplyScalar(.62+.38*Math.abs(normal.dot(light)));
    faces.push({v:[a,b,c],color:'#'+shade.getHexString(),center:a.clone().add(b).add(c).divideScalar(3)});
  }
  function terrainFace(a,b,c){
    const x=(a.x+b.x+c.x)/3,z=(a.z+b.z+c.z)/3,h=altitude(x,z);
    const bank=Math.abs(x-river(z));
    const color=bank<.65 ? '#4e9d9d' : bank<1.05 ? '#b2a477' : h>3.6 ? '#adc1af' : h>2.5 ? '#788f82' : '#688466';
    face(a,b,c,color);
  }
  for(let x=-9;x<9;x+=.5) for(let z=-8;z<8;z+=.5){
    const a=vertex(x,z),b=vertex(x+.5,z),c=vertex(x+.5,z+.5),d=vertex(x,z+.5);
    terrainFace(a,b,c);terrainFace(a,c,d);
    for(const [p,q,edge] of [[a,b,z===-8],[b,c,x===8.5],[c,d,z===7.5],[d,a,x===-9]]) if(edge){
      const u=new Vector3(p.x,-.8,p.z),v=new Vector3(q.x,-.8,q.z);
      face(p,q,v,'#685d48');face(p,v,u,'#847459');
    }
  }
  let seed=1987;
  function random(){seed=seed*16807%2147483647;return seed/2147483647;}
  for(let i=0;i<290;i++){
    const x=random()*17-8.5,z=random()*15-7.5,h=altitude(x,z),size=.28+random()*.65;
    if(Math.abs(x-river(z))<1.1 || h>3.9 || stops.some(s=>Math.hypot(x-s[4],z-s[5])<1)) continue;
    const base=vertex(x,z);
    for(const [radius,height,rise] of [[.28,.78,0],[.22,.97,.28]]){
      const tip=base.clone().add(new Vector3(0,height*size,0));
      const ring=Array.from({length:5},(_,k)=>base.clone().add(new Vector3(Math.cos(k*1.257)*radius*size,rise*size,Math.sin(k*1.257)*radius*size)));
      ring.forEach((p,k)=>face(tip,p,ring[(k+1)%5],k%2?'#325a47':'#436b51'));
    }
  }
  // Wooden pavilion on the bank and village houses beside the forge.
  function shelter(x,z,size){
    const bottom=altitude(x,z);
    const corners=(w,h)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>new Vector3(x+a*w,bottom+h,z+b*w*.72));
    const ground=corners(.45*size,0),wall=corners(.45*size,.6*size),roof=corners(.72*size,.64*size);
    const top=new Vector3(x,bottom+1.07*size,z);
    for(let i=0;i<4;i++){const j=(i+1)%4;face(ground[i],wall[i],wall[j],'#b99569');face(ground[i],wall[j],ground[j],'#aa885e');face(roof[i],roof[j],top,'#405254');}
  }
  shelter(3,2.7,1.4);shelter(6,6.4,1);shelter(7.1,4.5,.9);shelter(-.5,-6.7,.9);
  let angle=.18, zoom=1,target=new Vector3(0,1,0);
  const nodes=stops.map(([id,name,,,x,z])=>{
    const button=document.createElement('button');
    button.className='encounter';button.setAttribute('aria-label','Inspect '+name);
    button.innerHTML='<img alt="" src="/img/sprite-'+id+'.webp"><span>'+name+'</span>';
    button.onclick=()=>focus(id);host.append(button);
    return {button,pos:vertex(x,z)};
  });
  function focus(id){
    const s=stops.find(s=>s[0]===id);
    select.value=id;zoom=s?1.7:1;target=s?vertex(s[4],s[5]):new Vector3(0,1,0);
    info.innerHTML=s?'<strong>'+s[2]+' · '+s[1]+'</strong> — '+s[3]+' <a href="/entries/'+s[0]+'/">Read the story</a>':'';
    draw();
  }
  select.onchange=()=>focus(select.value);
  for(const [label,fn] of [['Turn left',()=>angle-=.32],['Turn right',()=>angle+=.32],['Overview',()=>focus('')]]){
    const b=document.createElement('button');b.textContent=label;b.onclick=()=>{fn();draw()};bar.append(b);
  }
  const projected=new Vector3();
  function draw(){
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    const dpr=Math.min(devicePixelRatio,1.6);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const extent=Math.max(8,13*h/w)/zoom;
    camera.top=extent;camera.bottom=-extent;camera.right=extent*w/h;camera.left=-camera.right;
    camera.position.copy(target).add(new Vector3(28*Math.sin(angle),22,28*Math.cos(angle)));
    camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#223d3d');sky.addColorStop(1,'#102624');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    const dir=camera.getWorldDirection(new Vector3());
    faces.sort((a,b)=>b.center.dot(dir)-a.center.dot(dir));
    for(const f of faces){
      ctx.beginPath();f.v.forEach((v,i)=>{projected.copy(v).project(camera);const x=(1+projected.x)*w/2,y=(1-projected.y)*h/2;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath();ctx.fillStyle=f.color;ctx.fill();ctx.lineWidth=.5;ctx.strokeStyle=f.color;ctx.stroke();
    }
    for(const {button,pos} of nodes){
      projected.copy(pos).project(camera);button.style.left=(1+projected.x)*50+'%';button.style.top=(1-projected.y)*50+'%';
      button.style.zIndex=String(Math.round((1-projected.z)*100));button.hidden=Boolean(select.value && !button.getAttribute('aria-label').endsWith(stops.find(s=>s[0]===select.value)[1]));
    }
  }
  let previous;
  canvas.onpointerdown=e=>{previous=e.clientX;canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(previous===undefined)return;angle+=(e.clientX-previous)*.007;previous=e.clientX;draw()};
  canvas.onlostpointercapture=()=>previous=undefined;
  new ResizeObserver(draw).observe(host);draw();
}
