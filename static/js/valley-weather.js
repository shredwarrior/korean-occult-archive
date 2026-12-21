// Weather runs on the same clock as the world. One draw per precipitation type.
// The volume follows the view, but flakes are wrapped in world space so they
// keep moving along their original paths while the viewer turns the camera.
export function climate(V, select, readout) {
  const { THREE: T, scene, cur, target, moonLight, onFrame, waterMat, mists } = V;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const weather = V.weather = { rain: 0, snow: 0, mist: 0 };
  const clock = { value: 0 }, span = { value: 50 }, cloud = { value: 0 };
  const center = { value: new T.Vector3() };
  const rain = { value: 0 };
  waterMat.uniforms.rain = rain;

  function precipitation(wet) {
    const n = (V.tier === 'lite' ? 1100 : 2800) * (wet ? 2 : 1);
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      if (wet && i%2) pos.copyWithin(i*3, i*3-3, i*3);
      else for (let j = 0; j < 3; j++) pos[i*3+j] = Math.random();
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { clock, span, center, strength: { value: 0 } },
      vertexShader: `
        uniform float clock, span, strength;
        uniform vec3 center;
        varying float opacity;
        void main(){
          float k = position.z, t = clock * (.85 + k * .35);
          vec3 speed = ${wet ? 'vec3(4.,-22.,1.2)' : 'vec3(.87,-1.64,.34)'};
          vec3 p = position * span + t * speed;
          ${wet ? '' : 'p.x += sin(t*1.3+k*95.)*.62; p.z += cos(t+k*27.)*.44;'}
          vec3 offset = mod(p-center+span*.5,span)-span*.5;
          p = offset + center;
          float fade = 1. - smoothstep(.32,.5, max(abs(offset.x),max(abs(offset.y),abs(offset.z)))/span);
          ${wet ? 'float end = float(gl_VertexID % 2); p += speed * end * min(.17,span*.00073); fade *= .12+.88*end;' : ''}
          vec4 mv = viewMatrix * vec4(p,1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((.018+.032*k)*span*62./max(1.,-mv.z),1.3,6.);
          opacity = strength * fade * smoothstep(0.,.13*span,-mv.z) * smoothstep(-.25,.2,p.y);
        }`,
      fragmentShader: `varying float opacity;
        void main(){
          ${wet ? 'gl_FragColor=vec4(.43,.65,.89,opacity*.52);' :
          'gl_FragColor=vec4(.87,.94,1.,opacity*.84*(1.-smoothstep(.16,.5,length(gl_PointCoord-.5))));'}
        }`
    });
    const obj = wet ? new T.LineSegments(g,mat) : new T.Points(g,mat);
    obj.userData.noReflect = true;
    obj.frustumCulled = false;
    obj.renderOrder = 4;
    scene.add(obj);
    return obj;
  }
  const drops = precipitation(true), flakes = precipitation(false);

  // A deep, star-speckled sky fades into the same blue as the mountain haze.
  const sky = new T.Mesh(new T.SphereGeometry(1700,32,16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: { clock, cloud },
    vertexShader: `varying vec3 dir;
      void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float clock,cloud; varying vec3 dir;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main(){
        vec3 d=normalize(dir);
        vec2 p=vec2(atan(d.x,d.z),asin(d.y));
        vec2 uv=p*180., id=floor(uv);
        float s=hash(id);
        float star=step(.976,s)*(1.-smoothstep(.01,.21,length(fract(uv)-.5))) *
                   (.61+.24*sin(clock*1.15+s*602.))*(1.-cloud);
        float glow=exp(-abs(d.y+.04)*6.);
        vec3 col=mix(vec3(.001,.002,.005),vec3(.012,.036,.067),glow);
        col+=cloud*glow*vec3(.028,.042,.05);
        col+=smoothstep(-.08,.12,d.y)*star*vec3(.6,.82,1.);
        gl_FragColor=vec4(col,1.);
      }`
  }));
  sky.renderOrder = -100;
  scene.add(sky);

  const blue = new T.Color('#385778'), silver = new T.Color('#7692a9');
  const moods = ['clear','rain','mist','snow','mist'];
  let time = 0, last;
  function update(t, dt) {
    const calm = reduced.matches;
    if (!calm && !document.hidden) time += dt;
    clock.value = time;
    const mode = select.value === 'auto' ? moods[Math.floor((time+22)/44)%moods.length] : select.value;
    if (mode !== last) {
      readout.textContent = select.querySelector('[value="'+mode+'"]').textContent;
      last = mode;
    }
    const k = calm ? 1 : 1-Math.exp(-dt*1.45);
    for (const key of Object.keys(weather)) weather[key] += (Number(mode === key)-weather[key])*k;
    const { rain: r, snow: s, mist: f } = weather;
    rain.value = calm ? 0 : r;
    cloud.value = .77*r+.5*s+.94*f;
    span.value = Math.max(22,cur.r*1.3);
    center.value.lerpVectors(target,V.camera.position,.32);
    drops.visible = !calm && r>.01;
    flakes.visible = !calm && s>.01;
    drops.material.uniforms.strength.value = r;
    flakes.material.uniforms.strength.value = s;
    const haze = .27*r+.36*s+.74*f;
    scene.fog.color.copy(blue).lerp(silver,.8*s+.48*f);
    scene.fog.density = Math.min(.0008, .31/cur.r) + haze/Math.max(42,cur.r*1.5);
    for (const m of mists) m.material.opacity = .12+.58*f+.2*r+.16*s;
    moonLight.intensity *= 1-.41*r-.17*f+.15*s;
    moonLight.color.setRGB(.565-.20*r,.675-.12*r,1-.05*r);
    V.moonGlow.material.opacity *= 1-cloud.value*.62;
  }
  onFrame.push(update);
}
