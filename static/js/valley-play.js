/* Interaction phase for the 3D valley (loaded on /map-test/ through valley-test.js).
   · Autofocus: while you zoom, the lens focuses on whatever is under the pointer, then eases back to the miniature band.
   · Flights: picking a creature flies there on an eased arc that lifts over the valley, instead of sliding.
     Any drag or wheel takes the camera back at once.
   · Hover: figures glow (HDR colour into the bloom) and lift, lights swell; their label comes forward. Clicking a painted figure selects it.
   · Focus: with a card open, every other figure, light and label steps back.
   · Search ("/" or the box at the top): name, Korean name, class or place; arrows + Enter fly there.
   · Minimap: the valley from above, the creatures as dots, the camera's view as a lit wedge; click or drag to go.
   · Sound (off until asked; remembered): wind that follows the gusts, water near the river, insects up close,
     a temple bell now and then — all synthesized, nothing downloaded. */

export async function applyPlay(V, { lite = false } = {}) {
  const { THREE, scene, camera, HOOKS, want, cur, target, markers, canvas, host, onFrame, worldSprites, BOARD, R_MAX } = V;
  const KO = document.documentElement.lang === 'ko';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const css = document.createElement('style'); document.head.append(css);
  const now = () => performance.now();

  /* ------------------------------------------------------------------ autofocus while zooming */
  let lastZoom = -1e9;
  const af = V.hq?.autofocus;
  canvas.addEventListener('wheel', e => {
    const r = canvas.getBoundingClientRect();
    af?.uv.set((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height); lastZoom = now();
  }, { passive: true, capture: true });
  addEventListener('keydown', e => { if ((e.key === '+' || e.key === '=' || e.key === '-') && !e.target.closest?.('input,textarea,select')) { af?.uv.set(.5, .5); lastZoom = now(); } });
  HOOKS.preCam.push((t, dt) => {
    if (!af) return;
    const on = now() - lastZoom < 1600 ? 1 : 0;
    af.amount += (on - af.amount) * Math.min(1, dt * (on ? 10 : 1.6));    // snap into focus, drift back slowly
  });

  /* ------------------------------------------------------------------ arc flights */
  let flight = null;
  const ease = u => u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
  const stopFlight = () => { if (!flight) return; flight = null; want.target.copy(target); want.r = cur.r; want.theta = cur.theta; want.tilt = cur.tilt; };
  V.stopFlight = stopFlight;
  canvas.addEventListener('pointerdown', stopFlight, { capture: true });
  canvas.addEventListener('wheel', stopFlight, { capture: true, passive: true });
  V.flightEnd = () => flight?.e;
  V.flyToTarget = duration => {
    if (reduce) return;
    const d = target.distanceTo(want.target); if (d < 6 && Math.abs(cur.r - want.r) < 20) return;
    flight = { t0: now(), dur: duration ?? Math.min(2600, 1000 + d * 5.5), s: { p: target.clone(), r: cur.r, th: cur.theta, tl: cur.tilt },
               e: { p: want.target.clone(), r: want.r, th: want.theta, tl: want.tilt }, lift: Math.min(d * .7, 240) * (1 - Math.min(1, Math.min(cur.r, want.r) / 400)) };
  };
  HOOKS.onSelect.push((m, fly) => { if (fly) V.flyToTarget(); });
  HOOKS.preCam.push(() => {
    if (!flight) return;
    const u = Math.min(1, (now() - flight.t0) / flight.dur), k = ease(u), { s, e } = flight;
    target.lerpVectors(s.p, e.p, k);
    cur.r = s.r + (e.r - s.r) * k + flight.lift * Math.sin(Math.PI * k);
    cur.theta = s.th + (e.th - s.th) * k; cur.tilt = s.tl + (e.tl - s.tl) * k;
    want.target.copy(target); want.r = cur.r; want.theta = cur.theta; want.tilt = cur.tilt;   // the loop's own easing has nothing left to do
    if (u >= 1) { flight = null; want.target.copy(e.p); want.r = e.r; want.theta = e.th; want.tilt = e.tl; }
  });

  /* ------------------------------------------------------------------ hover, picking figures, focus */
  const figs = worldSprites.filter(sp => sp.parent === scene);
  const byId = new Map(markers.map(m => [m.e.id, m]));
  // hover glow without extra geometry: the figure's own colour goes above white and the bloom pass haloes its silhouette
  for (const sp of figs) Object.assign(sp.userData, { hov: 0, dim: 1 });
  for (const m of markers) { m.dim = 1; m.base = m.orb.scale.x; }
  HOOKS.pick.push(ray => ray.intersectObjects(figs.filter(s => s.visible))[0]?.object.userData.id);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let hoverId = null, selectedId = null;
  canvas.addEventListener('pointermove', e => {
    if (e.buttons) { hoverId = null; return; }
    const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([...markers.filter(m => m.visible).map(m => m.orb), ...figs.filter(s => s.visible)])[0];
    hoverId = hit?.object.userData.id ?? null;
  });
  canvas.addEventListener('pointerleave', () => hoverId = null);
  HOOKS.onSelect.push(m => { selectedId = m.e.id; });
  HOOKS.onClose.push(() => { selectedId = null; });
  css.textContent += `
.map-pin.is-hover { opacity: 1 !important; z-index: 3000 !important; }
.map-pin.is-hover .pl { border-color: var(--c); box-shadow: 0 0 22px -2px var(--c); }
.map-pin.is-dim { opacity: .28; }`;
  onFrame.push((t, dt) => {
    const k = Math.min(1, dt * 7);
    for (const m of markers) {
      const id = m.e.id, hov = id === hoverId, dim = selectedId && id !== selectedId && !hov ? .3 : 1;
      m.dim += (dim - m.dim) * k;
      m.orb.material.opacity *= m.dim; if (m.layer === 'under') m.orb.scale.multiplyScalar(hov ? 1.35 : 1); else m.orb.scale.setScalar(m.base * (hov ? 1.35 : 1));   // the loop resets only underground orbs
      if (m.beam) m.beam.material.opacity = .35 * m.dim * (hov ? 1.8 : 1);
      m.pin.classList.toggle('is-hover', hov); m.pin.classList.toggle('is-dim', m.dim < .6);
    }
    for (const sp of figs) {
      const u = sp.userData, id = u.id, m = byId.get(id), hov = id === hoverId;
      u.hov += ((hov ? 1 : 0) - u.hov) * k;
      u.dim = m ? m.dim : 1;
      const s = 1 + u.hov * .08; sp.scale.x *= s; sp.scale.y *= s;
      sp.material.opacity = .35 + .65 * u.dim;
      sp.material.color.setScalar(1 + u.hov * .55 + (id === selectedId ? .12 + Math.sin(t * 2) * .06 : 0));
    }
  });

  /* ------------------------------------------------------------------ search */
  const ui = host.parentElement.querySelector('.map-ui') || host.parentElement;
  const box = document.createElement('div'); box.className = 'map-search';
  box.innerHTML = `<input type="search" autocomplete="off" spellcheck="false" aria-label="${KO ? '존재 찾기' : 'Find a creature'}" placeholder="${KO ? '이름·분류·장소로 찾기  /' : 'Find by name, class or place   /'}"><ul role="listbox"></ul>`;
  ui.append(box);
  const input = box.querySelector('input'), list = box.querySelector('ul');
  css.textContent += `
.map-search { position: absolute; top: 18px; left: 50%; transform: translateX(-50%); width: min(380px, 40vw); z-index: 6; pointer-events: auto; }
.map-search input { width: 100%; box-sizing: border-box; font: 500 .85rem/1 var(--sans); color: var(--ink); background: #0b1210e0; border: 1px solid #ffffff22; border-radius: 999px; padding: .62rem 1rem; outline: none; backdrop-filter: blur(6px); }
.map-search input:focus { border-color: #e8c27a99; box-shadow: 0 0 0 3px #e8c27a22; }
.map-search ul { list-style: none; margin: .35rem 0 0; padding: .3rem; background: #0b1210f2; border: 1px solid #ffffff1a; border-radius: 12px; display: none; max-height: 50vh; overflow: auto; }
.map-search.is-open ul { display: block; }
.map-search li { display: grid; grid-template-columns: 10px 1fr auto; gap: .6rem; align-items: center; padding: .45rem .6rem; border-radius: 8px; cursor: pointer; font: 500 .82rem/1.25 var(--sans); color: var(--ink); }
.map-search li i { width: 8px; height: 8px; border-radius: 50%; background: var(--c); box-shadow: 0 0 8px var(--c); }
.map-search li small { display: block; color: var(--muted); font-size: .7rem; font-weight: 400; }
.map-search li span.ko { color: var(--muted); font-size: .74rem; }
.map-search li.is-on, .map-search li:hover { background: #ffffff12; }
.map-search.is-side { left: auto; right: 20px; transform: none; width: 270px; }
@media (max-width: 860px) { .map-search, .map-search.is-side { position: relative; top: auto; left: auto; right: auto; transform: none; width: auto; order: -1; } }`;
  const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  const index = markers.map(m => ({ m, hay: norm([m.e.name, m.e.ko, m.e.className, m.e.subtype, m.place, m.e.id].join(' ')) }));
  let hits = [], at = 0;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function render() {
    list.innerHTML = hits.map(({ m }, i) => `<li role="option" data-i="${i}" class="${i === at ? 'is-on' : ''}" style="--c:${m.e.color}"><i></i><span>${esc(m.e.name)} <span class="ko">${esc(m.e.ko)}</span><small>${esc(m.place)}</small></span><small>${esc(m.e.className)}</small></li>`).join('');
    box.classList.toggle('is-open', hits.length > 0);
  }
  input.addEventListener('input', () => {
    const q = norm(input.value).trim(); at = 0;
    if (!q) { hits = []; render(); return; }
    const words = q.split(/\s+/);
    hits = index.filter(x => words.every(w => x.hay.includes(w)))
      .sort((a, b) => (norm(a.m.e.name).startsWith(q) ? 0 : 1) - (norm(b.m.e.name).startsWith(q) ? 0 : 1)).slice(0, 8);
    render();
  });
  const go = i => { const h = hits[i]; if (!h) return; V.select(h.m.e.id); input.value = ''; hits = []; render(); input.blur(); };
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { at = Math.min(hits.length - 1, at + 1); render(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { at = Math.max(0, at - 1); render(); e.preventDefault(); }
    else if (e.key === 'Enter') go(at);
    else if (e.key === 'Escape') { input.value = ''; hits = []; render(); input.blur(); }
    e.stopPropagation();   // keep map shortcuts (X, Q/E, +/-) from firing while typing
  });
  list.addEventListener('mousedown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); go(+li.dataset.i); } });
  input.addEventListener('blur', () => setTimeout(() => box.classList.remove('is-open'), 120));
  input.addEventListener('focus', () => render());
  addEventListener('keydown', e => { if (e.key === '/' && !e.target.closest?.('input,textarea,select')) { e.preventDefault(); input.focus(); } });

  /* ------------------------------------------------------------------ minimap */
  const TD = V.terrainData;
  const mini = document.createElement('canvas'); mini.className = 'map-mini';
  const MW = 210, MH = Math.round(MW * (BOARD.z1 - BOARD.z0) / (BOARD.x1 - BOARD.x0));
  const dpr = Math.min(2, devicePixelRatio || 1); mini.width = MW * dpr; mini.height = MH * dpr; mini.style.width = MW + 'px'; mini.style.height = MH + 'px';
  mini.setAttribute('aria-label', KO ? '미니맵: 눌러서 이동' : 'Minimap: click to go there');
  ui.append(mini);
  css.textContent += `
.map-mini { position: absolute; right: 20px; border-radius: 10px; border: 1px solid #ffffff22; box-shadow: 0 8px 30px -10px #000; cursor: crosshair; pointer-events: auto; transition: opacity .35s; z-index: 4; }
.map-ui:has(.map-card.is-open) .map-mini { opacity: 0; pointer-events: none; }
@media (max-width: 860px) { .map-mini { display: none; } }`;
  const placeMini = () => {   // wide: search centred over the map; 861–1180px: search joins the right column above the minimap
    const r = ui.querySelector('.map-routes'), below = (r ? r.offsetTop + r.offsetHeight : 0) + 12, side = innerWidth > 860 && innerWidth < 1180;
    box.classList.toggle('is-side', side); box.style.top = side ? below + 'px' : '';
    mini.style.top = (side ? below + box.querySelector('input').offsetHeight + 12 : below) + 'px';
  };
  placeMini(); addEventListener('resize', placeMini);
  new ResizeObserver(placeMini).observe(ui.querySelector('.map-routes'));
  const bg = document.createElement('canvas'); bg.width = MW * dpr; bg.height = MH * dpr;
  {
    const g = bg.getContext('2d'), img = g.createImageData(bg.width, bg.height);
    for (let py = 0; py < bg.height; py++) for (let px = 0; px < bg.width; px++) {
      const wx = BOARD.x0 + (px + .5) / bg.width * (BOARD.x1 - BOARD.x0), wz = BOARD.z0 + (py + .5) / bg.height * (BOARD.z1 - BOARD.z0), o = (py * bg.width + px) * 4;
      let r = 14, gg = 22, b = 30;
      if (TD) {
        const gx = Math.round((wx - TD.x0) / TD.step), gz = Math.round((wz - TD.z0) / TD.step);
        if (gx >= 0 && gz >= 0 && gx < TD.nx && gz < TD.nz) {
          const i = gz * TD.nx + gx, h = TD.hmin + TD.q[i] / 65535 * (TD.hmax - TD.hmin);
          if (h < 0) { r = 18; gg = 44; b = 58; } else { const l = .62 + Math.min(h, 40) / 40 * .4; r = TD.c8[i * 3] * l; gg = TD.c8[i * 3 + 1] * l; b = TD.c8[i * 3 + 2] * l; }
        }
      } else { const h = V.ground(wx, wz); if (h < 0) { r = 18; gg = 44; b = 58; } else { r = 40 + h * 3; gg = 60 + h * 3; b = 44 + h * 3; } }
      img.data.set([r, gg, b, 255], o);
    }
    g.putImageData(img, 0, 0);
  }
  const mctx = mini.getContext('2d');
  const toMini = (x, z) => [(x - BOARD.x0) / (BOARD.x1 - BOARD.x0) * mini.width, (z - BOARD.z0) / (BOARD.z1 - BOARD.z0) * mini.height];
  const fromMini = e => { const r = mini.getBoundingClientRect(); return [BOARD.x0 + (e.clientX - r.left) / r.width * (BOARD.x1 - BOARD.x0), BOARD.z0 + (e.clientY - r.top) / r.height * (BOARD.z1 - BOARD.z0)]; };
  let miniDrag = false;
  const miniGo = e => { const [x, z] = fromMini(e); stopFlight(); want.target.set(x, Math.max(0, V.ground(x, z)) * .6, z); };
  mini.addEventListener('pointerdown', e => { miniDrag = true; mini.setPointerCapture(e.pointerId); miniGo(e); });
  mini.addEventListener('pointermove', e => { if (miniDrag) miniGo(e); });
  mini.addEventListener('pointerup', () => miniDrag = false);
  const corner = new THREE.Vector3(), dir = new THREE.Vector3();
  const footprint = () => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => {
    corner.set(x, y, .5).unproject(camera); dir.copy(corner).sub(camera.position).normalize();
    const t = dir.y < -.02 ? Math.min(-camera.position.y / dir.y, 1400) : 1400;
    return toMini(camera.position.x + dir.x * t, camera.position.z + dir.z * t);
  });
  let miniT = 0;
  onFrame.push(t => {
    if (t - miniT < .05 || mini.style.opacity === '0') return; miniT = t;   // 20 fps is plenty for the map
    mctx.clearRect(0, 0, mini.width, mini.height); mctx.drawImage(bg, 0, 0);
    mctx.save(); mctx.beginPath(); footprint().forEach(([x, y], i) => i ? mctx.lineTo(x, y) : mctx.moveTo(x, y)); mctx.closePath();
    mctx.fillStyle = '#e8c27a22'; mctx.fill(); mctx.strokeStyle = '#e8c27acc'; mctx.lineWidth = 1.2 * dpr; mctx.stroke(); mctx.restore();
    for (const m of markers) {
      if (!m.visible || m.layer === 'sky') continue;
      const [x, y] = toMini(m.pos.x, m.pos.z), on = m.e.id === selectedId || m.e.id === hoverId;
      mctx.beginPath(); mctx.arc(x, y, (on ? 3.6 : 2) * dpr, 0, 6.283); mctx.fillStyle = m.e.color; mctx.globalAlpha = on ? 1 : .85; mctx.fill();
      if (on) { mctx.strokeStyle = '#fff'; mctx.lineWidth = dpr; mctx.stroke(); }
    }
    mctx.globalAlpha = 1;
    const [cx, cy] = toMini(target.x, target.z); mctx.beginPath(); mctx.arc(cx, cy, 2.5 * dpr, 0, 6.283); mctx.fillStyle = '#fff'; mctx.fill();
  });

  /* ------------------------------------------------------------------ ambient sound */
  const nav = ui.querySelector('.map-nav') || document.querySelector('.map-nav');
  const sBtn = document.createElement('button'); sBtn.type = 'button'; sBtn.className = 'map-sound';
  const label = on => (on ? (KO ? '소리 끄기' : 'Sound off') : (KO ? '소리 켜기' : 'Sound on'));
  const icon = on => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/>${on ? '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>' : '<path d="M17 9l5 6M22 9l-5 6"/>'}</svg>`;
  const setBtn = on => { sBtn.innerHTML = icon(on); sBtn.setAttribute('aria-label', label(on)); sBtn.title = label(on); sBtn.setAttribute('aria-pressed', String(on)); };
  setBtn(false);
  if (nav) { const sep = document.createElement('span'); sep.className = 'sep'; nav.append(sep, sBtn); } else ui.append(sBtn);
  css.textContent += `.map-sound[aria-pressed="true"] { color: #e8c27a; }`;
  let audio = null;
  function startAudio() {
    const ac = new (window.AudioContext || window.webkitAudioContext)(), master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
    const len = ac.sampleRate * 4, nb = ac.createBuffer(1, len, ac.sampleRate), d = nb.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = last * 3.5; }   // brown noise
    const noise = () => { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; s.loopStart = Math.random(); s.start(0, Math.random() * 3); return s; };
    // wind: low band, swelling with the gusts
    const wf = ac.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 420; const wg = ac.createGain(); wg.gain.value = .5;
    noise().connect(wf).connect(wg).connect(master);
    // water: a brighter band that grows near the river and lakes
    const vf = ac.createBiquadFilter(); vf.type = 'bandpass'; vf.frequency.value = 1100; vf.Q.value = .6; const vg = ac.createGain(); vg.gain.value = 0;
    noise().connect(vf).connect(vg).connect(master);
    const shower = ac.createBiquadFilter(), rainGain = ac.createGain();
    shower.type = 'highpass'; shower.frequency.value = 1900; rainGain.gain.value = 0;
    noise().connect(shower).connect(rainGain).connect(master);
    // insects and the bell share a soft echo
    const echo = ac.createDelay(1); echo.delayTime.value = .31; const fb = ac.createGain(); fb.gain.value = .28; echo.connect(fb).connect(echo); echo.connect(master);
    const ig = ac.createGain(); ig.gain.value = 0; ig.connect(master); ig.connect(echo);
    const chirp = () => {
      const t0 = ac.currentTime, f = 4200 + Math.random() * 900, n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; o.type = 'sine';
        const s = t0 + i * .085; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.05, s + .012); g.gain.exponentialRampToValueAtTime(.0001, s + .06);
        o.connect(g).connect(ig); o.start(s); o.stop(s + .08); }
    };
    const bell = () => {
      const t0 = ac.currentTime + .05, f0 = 196;
      [[1, .22], [2.76, .08], [5.4, .04], [.5, .1]].forEach(([r, a]) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f0 * r;
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(a, t0 + .02); g.gain.exponentialRampToValueAtTime(.0001, t0 + 9 / r ** .3);
        o.connect(g); g.connect(master); g.connect(echo); o.start(t0); o.stop(t0 + 10); });
    };
    V.chime = index => {
      if (!audio?.on) return;
      const notes = [[587,880,1175],[123,123,123],[392,493.9,587,784]][index];
      notes.forEach((hz,i)=>{
        const o=ac.createOscillator(), g=ac.createGain(), start=ac.currentTime+.03+i*.23;
        o.frequency.value=hz;
        g.gain.setValueAtTime(0,start);
        g.gain.linearRampToValueAtTime(.14/(1+i*.5),start+.045);
        g.gain.exponentialRampToValueAtTime(.0001,start+2.7);
        o.connect(g); g.connect(master); g.connect(echo);
        o.start(start); o.stop(start+3);
      });
    };
    let nextChirp = 0, nextBell = ac.currentTime + 12 + Math.random() * 20;
    const riverNear = () => { let best = 1e9; const R = V.RIVER; for (let i = 0; i < R.length - 1; i++) { const [ax, az] = R[i], [bx, bz] = R[i + 1], dx = bx - ax, dz = bz - az;
      const k = Math.max(0, Math.min(1, ((target.x - ax) * dx + (target.z - az) * dz) / (dx * dx + dz * dz))); best = Math.min(best, Math.hypot(target.x - ax - dx * k, target.z - az - dz * k)); } return best; };
    const tick = () => {
      if (!audio?.on) return;
      const t = ac.currentTime, close = 1 - Math.min(1, cur.r / R_MAX), gust = .55 + .45 * Math.sin(t * .23) * Math.sin(t * .071 + 1.3);
      wg.gain.setTargetAtTime(.18 + gust * .32 * (.5 + (1 - close) * .5), t, .4); wf.frequency.setTargetAtTime(260 + gust * 420, t, .6);
      vg.gain.setTargetAtTime(Math.max(0, 1 - riverNear() / 60) * .22 * (.4 + close * .6), t, .5);
      const rain = V.weather?.rain || 0, snow = V.weather?.snow || 0;
      rainGain.gain.setTargetAtTime(rain * .91, t, .3);
      ig.gain.setTargetAtTime(close ** 1.5 * .9 * (1 - Math.max(rain,snow)), t, .6);
      if (t > nextChirp) { if (close > .3) chirp(); nextChirp = t + .25 + Math.random() * 1.4; }
      if (t > nextBell) { bell(); nextBell = t + 40 + Math.random() * 45; }
    };
    const id = setInterval(tick, 200);
    master.gain.setTargetAtTime(.55, ac.currentTime, 1.2);
    return { ac, master, id, on: true };
  }
  sBtn.addEventListener('click', async () => {
    if (!audio) audio = startAudio();
    else { audio.on = !audio.on; if (audio.on) await audio.ac.resume(); audio.master.gain.setTargetAtTime(audio.on ? .55 : 0, audio.ac.currentTime, .4); if (!audio.on) setTimeout(() => !audio.on && audio.ac.suspend(), 1500); }
    setBtn(audio.on); try { localStorage.setItem('koa-sound', audio.on ? '1' : '0'); } catch {}
  });
  if (localStorage.getItem('koa-sound') === '1') {   // browsers only allow audio after a gesture: resume on the first one
    const first = () => { removeEventListener('pointerdown', first, true); if (!audio) { audio = startAudio(); setBtn(true); } };
    addEventListener('pointerdown', first, true);
  }

  window.KOA_PLAY = { get hoverId() { return hoverId; }, get selectedId() { return selectedId; }, get flight() { return flight; }, af, input };
  console.info('interaction phase on: autofocus', !!af, 'figures', figs.length, 'search entries', index.length);
}
