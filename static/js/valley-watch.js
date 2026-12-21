// Night Watch. All locations are shared with the explorable map. The viewer
// hides annotations and changes the camera, leaving the world clock running.
export async function nightWatch(V) {
  const { THREE: T, scene, host, ground, WS, markers, onFrame, HOOKS, want, cur } = V;
  const version = new URL(import.meta.url).search;
  const [{ climate }, kit] = await Promise.all([
    import('./valley-weather.js'+version), V.loadKit('watch')
  ]);
  const shell = host.parentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const lite = V.tier === 'lite';
  const L = (a,b) => document.documentElement.lang === 'ko' ? b : a;
  const tau = Math.PI*2;
  const glow = new T.MeshBasicMaterial({vertexColors:true, color:new T.Color(1.58,1.58,1.58)});
  const paint = new T.MeshStandardMaterial({vertexColors:true, roughness:.83, emissive:0x090809});
  // The mimic is lit independently of the painted buildings. Local coordinates
  // keep the coat's broken stripes and fine grain attached as the animal moves.
  const fur = new T.MeshStandardMaterial({ vertexColors:true, roughness:.95, emissive:0x0c0907 });
  const hide = fur.clone();
  fur.customProgramCacheKey = ()=>'mimic-hair';
  hide.customProgramCacheKey = ()=>'mimic-coat';
  fur.onBeforeCompile = hide.onBeforeCompile = function(shader) {
    shader.vertexShader = 'varying vec3 furPos;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfurPos = position;');
    shader.fragmentShader = 'varying vec3 furPos;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 p=furPos;
      float grain=fract(sin(dot(floor(p*vec3(132.,38.,138.)),vec3(7.31,17.87,23.43)))*413.81);
      float arc=sin(p.z*6.+p.y*3.)*.91+sin(p.x*11.+p.y*4.)*.86;
      float tuft=sin(p.x*94.+p.y*22.+sin(p.z*30.))*sin(p.z*55.+p.y*6.);
      float band=sin(p.y*23.+p.z*7.+arc+grain*.72+tuft*.38);
      float broken=.45+.35*sin(p.z*8.+p.y*9.)+.2*cos(p.x*9.-p.z*4.);
      float stripe=smoothstep(.32+broken*.64,1.,band)*smoothstep(.38,1.3,p.y);
      diffuseColor.rgb *= (.73+.47*grain+.19*tuft)*(1.-${this===hide?'.87':'.0'}*stripe);
    `);
  };
  const parts = [];
  const world = new T.Group();
  scene.add(world);
  function model(name, parent=world) {
    const g = new T.Group();
    g.name = name;
    parent.add(g);
    if (kit[name].main) {
      const surface = name==='mimic' ? hide : name.startsWith('mimic_') ? fur : paint;
      const m = new T.Mesh(kit[name].main,surface);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    if (kit[name].glow) g.add(new T.Mesh(kit[name].glow,glow));
    return g;
  }
  function animal(name, scale, offset=0) {
    const root = model(name);
    root.scale.setScalar(scale);
    function attach(parent) {
      for (const [part,asset] of Object.entries(kit)) {
        const clip = asset.clip;
        if (clip?.parent !== parent.name) continue;
        const joint = model(part,parent);
        joint.position.fromArray(clip.pivot);
        parts.push({ joint, offset, duration:clip.duration,
          keys:clip.keys.map(q=>new T.Quaternion().fromArray(q).normalize()) });
        attach(joint);
      }
    }
    attach(root);
    return root;
  }
  function lampHalo(parent,x,y,z,size,color) {
    const halo = new T.Sprite(new T.SpriteMaterial({map:V.glowTex,color,transparent:true,
      blending:T.AdditiveBlending,depthWrite:false}));
    halo.scale.setScalar(size);
    halo.position.set(x,y,z);
    parent.add(halo);
    return halo;
  }
  function plant(name,x,z,s=1,angle=0) {
    const obj = model(name);
    obj.position.set(x,ground(x,z)-.06,z);
    obj.scale.setScalar(s);
    obj.rotation.y = angle;
    return obj;
  }

  const actors = [];
  function encounter(id, name, scale, yaw) {
    const marker = markers.find(m=>m.e.id===id);
    const {x,z} = marker.pos;
    const radius = name==='mimic' ? 1.92 : 1.32;
    const base = plant('plinth',x,z,radius);
    base.scale.y=1.32;
    // Place the terrace just above the highest part of the slope.
    for (let i=0;i<12;i++) base.position.y = Math.max(base.position.y,
      ground(x+Math.cos(i*tau/12)*radius*2.2,z+Math.sin(i*tau/12)*radius*2.2)-.29);
    const root = animal(name,scale);
    root.position.set(x,base.position.y+.46,z);
    root.rotation.y = yaw;
    root.traverse(obj=>{obj.userData.id=id;});
    actors.push({root,marker});
    root.visible = !marker.fig;
    if (marker.fig) {
      marker.fig.position.copy(root.position);
      const shadow = marker.fig.userData.shadow;
      if (shadow) shadow.position.copy(root.position).y += .06;
      marker.fig.userData.base = 8;
    }
    marker.beam.material.visible = false;
    marker.pos.y = root.position.y + (name==='fox'?8.2:6);
    for (const side of [-1,1]) {
      const lantern = plant('stone_light',x+side*4.85,z+1.5,1.09,side*.3);
      lampHalo(lantern,0,1.83,0,4.6,0xff8b2a);
    }
    return root;
  }
  const fox = encounter('gumiho','fox',1.25,-.12);
  const tiger = encounter('jangsanbeom','mimic',1.42,-.72);
  HOOKS.pick.unshift(ray => ray.intersectObjects(actors.filter(a=>a.root.visible).map(a=>a.root),true)[0]?.object.userData.id);
  const hill = fox.position, peak = tiger.position;
  plant('maple_arch',hill.x-6,hill.z-3.3,1.22,Math.PI);
  plant('maple_arch',hill.x+7,hill.z-6,1.77,.16);
  for (const [x,z,h] of [[-8,-4,1.53],[8,-5,1.24],[-11,1,1],[6,-9,1.5],[-4,-8,1.12],[-9,-8,1.38],[9,-.4,1.46],[-12,-7,1.5],[11,-5,1.8]]) {
    plant('fir',peak.x+x,peak.z+z,h,x);
  }

  const fall=autumn(V,world,hill);
  const pavilion = model('sea_hall');
  const sea = pavilion.position.set(13*WS,0,77*WS);
  pavilion.rotation.y = Math.PI/6;
  pavilion.scale.setScalar(1.32);
  for (let j=0;j<6;j++) {
    lampHalo(pavilion,5.21*Math.cos(j*tau/6),3.94,5.21*Math.sin(j*tau/6),3.8,0xff7225);
  }
  const cranes = Array.from({length:lite?3:5},(_,i)=>animal('crane',1.04-i*.042,i*.39));
  // Break away from the shore, follow the river, then bank back over the roofs.
  const flock=Array.from({length:lite?0:3},(_,i)=>animal('crane',1.48,.63*i));
  const flight=new T.CatmullRomCurve3([[24,23,78],[-23,25,47],[-31,26,-7],
    [6,38,-28],[61,29,-29],[46,22,24]].map(([x,y,z])=>new T.Vector3(x,y,z)),true);
  const flowerCount=lite?14:32;
  const flowers=['main','glow'].map((part,j)=>{
    const mesh=new T.InstancedMesh(kit.lotus[part],j?glow:paint,flowerCount);
    mesh.position.copy(sea);
    world.add(mesh);
    return mesh;
  });
  const bloom=new T.Object3D();
  // Three omens. Each has its own cycle on the open map. On a close visit
  // the selected one stays active for as long as the visitor is watching.
  const scenes = [
    {center:hill, h:2.76, r:26, yaw:.15, tilt:.27, id:'gumiho',
      where:L('Grave Hill','묘지 언덕'),title:L('Nine wandering flames','떠도는 아홉 불꽃')},
    {center:peak,h:2.52,r:22.6,yaw:.24,tilt:.28,id:'jangsanbeom',
      where:L('Mountain of Voices','목소리의 산'),title:L('The mountain answers','산이 대답할 때')},
    {center:sea,id:'lotus',h:5.9,r:47,yaw:-.14,tilt:.18,
      where:L('Western Sea','서해'),title:L('The lotus crossing','연꽃 나루')}
  ];
  const animateOmen = omens(V,world,kit,scenes.map(s=>s.center),[paint,glow]);
  const labels=[L('Summon foxfire','여우불 부르기'),L('Send an echo','메아리 보내기'),L('Release lanterns','풍등 띄우기')];
  const wisps = Array.from({length:9},()=>lampHalo(world,0,0,0,1,0x49ffdb));
  const cold = new T.Color(0x59ffe1).multiplyScalar(2);
  const ice = new T.Color(0xb0dbff).multiplyScalar(2);
  const warm = new T.Color(0xff8442).multiplyScalar(2);
  const colors=[cold,ice,warm];
  const glowLight = new T.PointLight(0xffbe72,0,24,1.5);
  scene.add(glowLight);
  // Trail points come from the same parametric paths as their heads.
  const count = lite?20:42, buffer = new Float32Array(wisps.length*count*3);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(buffer,3));
  const trails = new T.Points(geometry,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{ color:{value:cold}, intensity:{value:0} },
    vertexShader:`varying float age;
      void main(){
        age=1.-float(gl_VertexID % ${count})/${count}.;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(130.*age/max(1.,-mv.z),1.,12.);
      }`,
    fragmentShader:`varying float age; uniform vec3 color; uniform float intensity;
      void main(){ gl_FragColor=vec4(color,intensity*age*age*(1.-smoothstep(.06,.5,length(gl_PointCoord-.5)))); }`
  }));
  trails.frustumCulled=false;
  world.add(trails);
  const p = new T.Vector3();
  function path(k,i,t) {
    const a=i*tau/9, u=t*.64+a;
    if (k===0) return p.set(4.45*Math.cos(u),2.5+1.94*Math.sin(2*u+t*.61),3.2*Math.sin(u));
    if (k===1) {
      const pulse=(t*.25+i%3/3)%1;
      const r=1+pulse*5;
      return p.set(r*Math.cos(a+t),.68+pulse*4.7+Math.sin(u)*.5,r*Math.sin(a+t));
    }
    const v=(t*.108+i/9)%1;
    return p.set((11-v*5)*Math.cos(2*u),.3+13*v,6.5*Math.sin(2*u));
  }

  // The map and the cinematic view share weather and sound controls.
  const ui = document.createElement('div');
  ui.className='watch-ui';
  const modes = [['auto',L('Auto','자동')],['clear',L('Clear','맑음')],['rain',L('Rain','비')],
                 ['mist',L('Mist','안개')],['snow',L('Snow','눈')]];
  ui.innerHTML=`<div class="watch-bar">
    <button class="watch-start"><span aria-hidden="true">☾</span> ${L('Night watch','밤의 계곡')}</button>
    <label class="watch-weather"><span aria-hidden="true">☁</span><select aria-label="${L('Weather','날씨')}">${modes.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select><small></small></label>
    <button class="watch-exit">${L('Back to map','지도로')} ×</button>
  </div>
  <div class="watch-story">
    <button class="watch-prev" aria-label="${L('Previous encounter','이전 장면')}">‹</button>
    <div><div aria-live="polite"><small></small><h2></h2></div><button class="watch-call"></button></div>
    <button class="watch-next" aria-label="${L('Next encounter','다음 장면')}">›</button>
  </div>`;
  shell.append(ui);
  const get = s => ui.querySelector(s);
  const select = get('select');
  const params=new URLSearchParams(location.search);
  if (modes.some(([v])=>v===params.get('weather'))) select.value=params.get('weather');
  climate(V,select,get('.watch-weather small'));
  const start = get('.watch-start'), exit = get('.watch-exit');
  const panels = shell.querySelector('.map-ui');
  const sound=shell.querySelector('.map-sound');
  const soundHome=sound?.parentElement;
  const header=document.querySelector('.site-header');
  let current = -1, previous, caller, clock=0, called=-Infinity;
  const invoke=get('.watch-call');
  invoke.onclick=()=>{
    called=performance.now()/1000;
    V.chime?.(current);
  };
  function visit(index,instant=false) {
    if (current<0) {
      caller = document.activeElement;
      if (sound) exit.before(sound);
      if (header) header.inert=true;
      const dest=V.flightEnd?.();
      previous = {xray:V.xrayIsOn(), r:dest?.r??want.r, theta:dest?.th??want.theta,
                  tilt:dest?.tl??want.tilt, target:(dest?.p||want.target).clone()};
      if (previous.xray) V.setXray(false);
      panels.inert = true;
      shell.classList.add('watching');
      V.watching = true;
      V.resize();
      exit.focus({preventScroll:true});
    }
    V.stopFlight?.();
    current = (index+scenes.length)%scenes.length;
    const s = scenes[current];
    get('.watch-story small').textContent = '0'+(current+1)+' / 03   ·   '+s.where;
    get('h2').textContent = s.title;
    invoke.textContent='✧  '+labels[current];
    called=-Infinity;
    want.target.copy(s.center);
    want.target.y+=s.h;
    want.theta = s.yaw+tau*Math.round((cur.theta-s.yaw)/tau);
    want.tilt = s.tilt;
    want.r = s.r*Math.max(1,1.07/V.camera.aspect);
    if (instant || reduce.matches) snap();
    else V.flyToTarget?.(1250);
  }
  function snap() {
    V.target.copy(want.target);
    Object.assign(cur,{r:want.r,theta:want.theta,tilt:want.tilt});
  }
  function leave() {
    if (current<0) return;
    current=-1;
    V.stopFlight?.();
    V.watching=false;
    if (sound) soundHome.append(sound);
    if (header) header.inert=false;
    shell.classList.remove('watching');
    panels.inert=false;
    if (previous.xray) V.setXray(true);
    want.target.copy(previous.target);
    Object.assign(want,{r:previous.r, theta:previous.theta, tilt:previous.tilt});
    if (reduce.matches) snap();
    V.resize();
    caller?.focus({preventScroll:true});
    V.revealMap();
  }
  const linked=scenes.findIndex(s=>s.id===params.get('watch'));
  if (linked>=0 && !location.hash) {
    visit(linked,true);
  }
  V.landmarkHit=ray=>world.visible && ray.intersectObject(pavilion,true).length>0;
  V.visitLandmark=ray=>{
    if (!V.landmarkHit(ray)) return false;
    visit(2);
    return true;
  };
  start.onclick=()=>visit(0);
  V.leaveWatch=leave;
  window.addEventListener('hashchange',leave,{capture:true});
  exit.onclick=leave;
  get('.watch-prev').onclick=()=>visit(current-1);
  get('.watch-next').onclick=()=>visit(current+1);
  window.addEventListener('keydown',ev=>{
    if (current<0) return;
    ev.stopImmediatePropagation();
    if (ev.key==='Escape') leave();
    else if (ev.target!==select && ['ArrowLeft','ArrowRight'].includes(ev.key)) {
      ev.preventDefault();
      visit(current+(ev.key==='ArrowLeft'?-1:1));
    }
  },true);
  HOOKS.onSelect.push(m=>{
    const i=scenes.findIndex(s=>s.id===m.e.id);
    if (i<0) return;
    const btn=document.createElement('button');
    btn.className='btn';
    btn.textContent=L('Watch in 3D','3D로 보기');
    btn.onclick=()=>visit(i);
    V.card.querySelector('.mc-actions').append(btn);
  });
  window.addEventListener('resize',()=>{
    if (current>=0) {
      V.stopFlight?.();
      V.resize();
      want.target.copy(scenes[current].center);
      want.target.y+=scenes[current].h;
      want.r=scenes[current].r*Math.max(1,1.07/V.camera.aspect);
    }
  });

  let last=-1;
  onFrame.push((_,dt)=>{
    if (!reduce.matches && !document.hidden) clock+=dt;
    const t=clock;
    fall(t);
    const watching=current>=0;
    world.visible=watching || !V.xrayIsOn();
    for (const {root,marker} of actors) {
      root.visible=watching || (!marker.fig && marker.visible && V.spirit.visible && world.visible);
    }
    for (const m of markers) {
      m.orb.visible=m.visible && !watching;
      if (m.beam) m.beam.visible=m.visible && !watching;
      if (m.fig) {
        const surface = world.visible || (m.layer==='water' && m.pin.classList.contains('is-active'));
        m.fig.visible=m.visible && !watching && V.spirit.visible && surface;
        if (m.fig.userData.shadow) m.fig.userData.shadow.visible=m.fig.visible;
      }
    }
    for (const {joint,keys,offset,duration} of parts) {
      const u=((t+offset)/duration%1)*(keys.length-1), a=Math.floor(u);
      joint.quaternion.slerpQuaternions(keys[a],keys[a+1],u-a);
    }
    tiger.scale.y=1.42+.014*Math.sin(t*1.94);
    tiger.rotation.y=-.72+.028*Math.sin(t*.88);
    if (watching && current===1) {
      const jaw=tiger.getObjectByName('mimic_jaw');
      const echo=(performance.now()/1000-called);
      if (jaw && !reduce.matches && echo<2) jaw.rotation.x+=.36*Math.sin(echo*Math.PI/2);
    }
    fox.scale.y=1.25+.025*Math.sin(t*2.1);
    for (let i=0;i<cranes.length;i++) {
      const bird=cranes[i], a=t*.235-i*.54, r=12.5+(i%2?1:-1)*i*.65;
      bird.position.set(sea.x+Math.sin(a)*r,sea.y+12.3+Math.sin(a*2+i)*1.42+.19*Math.cos((t+i*.39)*tau/1.5),sea.z+Math.cos(a)*r*.64);
      bird.rotation.y=Math.atan2(Math.cos(a),-.64*Math.sin(a));
      bird.rotation.z=.15*Math.sin(a)-.14;
    }
    flock.forEach((bird,i)=>{
      const u=(t/92+1-i*.011)%1;
      flight.getPointAt(u,bird.position);
      const f=flight.getTangentAt(u,p);
      const lateral=i%2?3.8:-i*2.2;
      bird.position.x+=lateral*f.z;
      bird.position.z-=lateral*f.x;
      bird.position.y+=Math.sin(t*2+i)*.29;
      bird.rotation.set(-Math.asin(f.y),Math.atan2(f.x,f.z),-.18,'YXZ');
    });
    for (let i=0;i<flowerCount;i++) {
      const a=i*2.4, r=6.1+(i*3.675)%9;
      bloom.position.set(Math.cos(a)*r,.067+.036*Math.sin(i+t*1.5),Math.sin(a)*r*.78);
      bloom.rotation.set(0,i,.053*Math.sin(i*3+t));
      bloom.scale.setScalar(.8+(i*1.73)%1);
      bloom.updateMatrix();
      for (const mesh of flowers) mesh.setMatrixAt(i,bloom.matrix);
    }
    for (const mesh of flowers) mesh.instanceMatrix.needsUpdate=true;
    const k=watching ? current : Math.floor(t/22)%3;
    const intensity=watching?1:(V.spirit.visible && (k===2 || actors[k].marker.visible) ? Math.min(1,Math.sin(Math.PI*(t%22)/22)*4) : 0);
    const elapsed=performance.now()/1000-called;
    const summoned=watching && elapsed<8;
    const phase=reduce.matches ? .48 : summoned ? .11+.89*elapsed/8 : (clock%11)/11;
    const power=Math.min(1,Math.sin(phase*Math.PI)*4)*intensity;
    animateOmen(k,phase,power*(summoned ? 1 : k===1 ? 0 : .38));
    const color=colors[k], c=scenes[k].center;
    if (k!==last) {
      trails.material.uniforms.color.value=color;
      wisps.forEach(w=>w.material.color.copy(color));
      last=k;
    }
    glowLight.position.copy(c);
    glowLight.position.y+=k===2?4.4:4.85;
    glowLight.position.x-=k===2?0:2.8;
    glowLight.position.z+=k===2?1:5.3;
    glowLight.color.setHex([0xffa056,0x82cbff,0xff8a36][k]);
    glowLight.intensity=world.visible?intensity*[12,11,18][k]*(1+.13*Math.sin(t*3)):0;
    const wispPower=k===1 ? intensity*(summoned ? .56 : .21) : intensity;
    trails.material.uniforms.intensity.value=wispPower;
    trails.position.copy(c);
    for (let i=0;i<wisps.length;i++) {
      for (let j=0;j<count;j++) {
        path(k,i,t+10-j*.41/count).toArray(buffer,(i*count+j)*3);
        if (j===0) wisps[i].position.copy(p).add(c);
      }
      wisps[i].scale.setScalar((summoned?1.22:.77)+.21*Math.sin(t*4+i));
      wisps[i].material.opacity=wispPower*.7;
    }
    geometry.attributes.position.needsUpdate=true;
  });
}

// These effects are original staging for the miniature, separate from the
// historical field notes. They run periodically and can be called on demand.
function omens(V, world, kit, centers, materials) {
  const T=V.THREE;
  const [hill,peak,sea]=centers;
  const count=V.tier==='lite'?14:27;
  const lanterns=['main','glow'].map((part,j)=>{
    const mesh=new T.InstancedMesh(kit.votive[part],materials[j],count);
    mesh.frustumCulled=false;
    world.add(mesh);
    return mesh;
  });
  const echoes=Array.from({length:4},()=>{
    const mesh=new T.Mesh(new T.TorusGeometry(1,.009,5,96),new T.MeshBasicMaterial({
      color:0x9adaff,transparent:true,depthWrite:false,blending:T.AdditiveBlending
    }));
    mesh.position.copy(peak);
    world.add(mesh);
    return mesh;
  });
  const flare=new T.BufferGeometry();
  const pos=new Float32Array(9*52*3);
  flare.setAttribute('position',new T.BufferAttribute(pos,3));
  const tails=new T.Points(flare,new T.PointsMaterial({
    color:0x76ffea,map:V.glowTex,size:.29,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }));
  tails.frustumCulled=false;
  tails.position.copy(hill);
  world.add(tails);
  const helper=new T.Object3D();
  return (k,phase,strength)=>{
    const ease=u=>Math.sin(Math.PI*Math.max(0,Math.min(u,1)));
    tails.visible=k===0 && strength>0;
    if (tails.visible) {
      for (let i=0;i<9;i++) for(let j=0;j<52;j++) {
        const u=(phase*2+j/52)%1;
        const a=(i-4)*.367+.12*Math.sin(u*8+phase*9)+.034*Math.sin(j*16);
        const r=1.4+u*(6.4+.44*Math.sin(j*7));
        const n=3*(i*52+j);
        pos[n]=r*Math.sin(a);
        pos[n+1]=1.18+r*Math.cos(a);
        pos[n+2]=-1.5+Math.sin(u*10+phase*10+i)*1.37;
      }
      tails.material.opacity=strength;
      flare.attributes.position.needsUpdate=true;
    }
    echoes.forEach((ring,i)=>{
      const u=(phase*1.65-i*.18);
      ring.visible=k===1 && strength>0 && u>0 && u<1;
      if (!ring.visible) return;
      ring.position.y=peak.y+4.7-u*.39;
      ring.position.z=peak.z+3.8+u*2;
      ring.position.x=peak.x-1.67-u*5;
      ring.rotation.x=.19*Math.sin(5*u);
      ring.scale.setScalar(.12+u*7.2);
      ring.material.opacity=.48*ease(u)*strength;
    });
    for (const mesh of lanterns) mesh.visible=k===2 && strength>0;
    if (!lanterns[0].visible) return;
    for(let i=0;i<count;i++){
      const u=Math.max(0,Math.min(1,phase*1.56-(i*.2137%1)*.56));
      const a=i*2.4+.36*u;
      helper.position.set(sea.x+Math.cos(a)*(7.6+i*2.3%5)+2*u,
        .15+u*18,sea.z+Math.sin(a)*(6+i*2.7%6));
      helper.rotation.set(.1*Math.sin(i+phase*13),i+.7*u,.15*Math.sin(i+phase*21));
      helper.scale.setScalar(Math.min(1,4*ease(u))*strength*(.52+(i%5)*.12));
      helper.updateMatrix();
      for (const mesh of lanterns) mesh.setMatrixAt(i,helper.matrix);
    }
    for (const mesh of lanterns) mesh.instanceMatrix.needsUpdate=true;
  };
}

// Instancing keeps the wind-blown maple leaves to one extra draw.
function autumn(V, world, hill) {
  const T=V.THREE;
  const n=V.tier==='lite'?36:88;
  const leaf=new T.BufferGeometry();
  leaf.setAttribute('position',new T.Float32BufferAttribute([
    0,0,.12, -.115,.018,-.04, 0,0,0,
    0,0,.12, 0,0,0, .115,.018,-.04,
    0,0,.11, -.05,0,.02, 0,.03,-.15,
    0,0,.11, 0,.03,-.15, .05,0,.02
  ],3));
  const leaves=new T.InstancedMesh(leaf,new T.MeshBasicMaterial({side:T.DoubleSide}),n);
  world.add(leaves);
  const o=new T.Object3D();
  const points=Array.from({length:n},(_,i)=>{
    const x=hill.x+(i%2?5:-5)+Math.sin(12.3*i)*3;
    const z=hill.z-3+Math.cos(3.19*i)*3;
    leaves.setColorAt(i,new T.Color([0xf16423,0xffad35,0xb82514][i%3]));
    return {x,z,ground:V.ground(x,z)};
  });
  leaves.frustumCulled=false;
  return t=>{
    const wind=1+(V.weather?.rain || 0);
    points.forEach(({x,z,ground},i)=>{
      const u=(t*(.09+.04*(i%7)/7)+i*.618)%1;
      o.position.set(x+wind*(3*u+Math.sin(8*u+i)),ground+9*(1-u),z+4*u+Math.sin(i+t));
      o.rotation.set(i+t*2,i-t*1.4,t*1.9+i*3);
      o.scale.setScalar(Math.min(1,u*12,(1-u)*9));
      o.updateMatrix();
      leaves.setMatrixAt(i,o.matrix);
    });
    leaves.instanceMatrix.needsUpdate=true;
  };
}
