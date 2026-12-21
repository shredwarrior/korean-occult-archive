export function installJournal(V, esc) {
  const { markers, card, HOOKS, THREE, scene, onFrame } = V;
  const L = (en, ko) => document.documentElement.lang === 'ko' ? ko : en;
  const entries = markers.map(m => m.e);
  const index = new Map(entries.map(e => [e.id, e]));
  const key = 'koa.sightings.v1';
  const seen = new Set();
  try {
    for (const id of JSON.parse(localStorage.getItem(key) || '[]')) if (index.has(id)) seen.add(id);
  } catch {}
  const launch = document.createElement('button');
  launch.className = 'btn field-launch';
  document.querySelector('.map-routes').prepend(launch);
  function count() {
    launch.textContent = '✧ ' + L('Spirit hunt', '정령 찾기') + '  ·  ' + seen.size + '/' + entries.length;
  }
  count();

  const dialog = document.createElement('dialog');
  dialog.className = 'field-book';
  dialog.setAttribute('aria-label', L('Spirit hunt', '정령 찾기'));
  document.body.append(dialog);
  dialog.onkeydown = event => event.stopPropagation();
  function fly(id) {
    dialog.close();
    V.closeCard();
    V.select(id);
  }
  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  function hunt() {
    const fresh = entries.filter(e => !seen.has(e.id));
    const answer = shuffle(fresh.length ? fresh : entries.slice())[0];
    const others = shuffle(entries.filter(e => e !== answer));
    const choices = shuffle([answer, ...others.slice(0, 2)]);
    dialog.innerHTML = `<form method="dialog"><button aria-label="${L('Close','닫기')}">×</button></form>
      <p class="eyebrow">${L('Sightings','발견')} · ${seen.size} / ${entries.length}</p>
      <progress max="${entries.length}" value="${seen.size}"></progress>
      <h2>${fresh.length ? L('Who left this trace?', '누가 남긴 흔적일까요?') : L('Valley complete · Play again', '계곡 탐험 완료 · 다시 도전')}</h2>
      <p>${esc(answer.tagline)}</p>
      <div class="field-choices">${choices.map(e => `<button class="btn">${esc(e.name)} · ${esc(e.ko)}</button>`).join('')}</div>
      <p role="status"></p>
      <details><summary>${L('Sightings', '발견 기록')} (${seen.size})</summary>
      ${[...seen].reverse().map(id => `<button class="btn" data-visit="${id}">${esc(index.get(id).name)}</button>`).join('') || L('Select a light in the valley to record a sighting.', '계곡의 불빛을 선택해 기록하세요.')}</details>`;
    dialog.querySelectorAll('[data-visit]').forEach(b => b.onclick = () => fly(b.dataset.visit));
    const status = dialog.querySelector('[role=status]');
    dialog.querySelectorAll('.field-choices button').forEach((button, i) => {
      button.onclick = () => {
        if (choices[i] !== answer) {
          button.disabled = true;
          status.textContent = L('Look for ', '힌트 · ') + answer.subtype;
          return;
        }
        status.textContent = L('Found! ', '발견! ') + answer.summary;
        const visit = document.createElement('button');
        visit.className = 'btn btn-primary';
        visit.textContent = L('Fly to ', '찾아가기 · ') + answer.name + ' →';
        visit.onclick = () => fly(answer.id);
        dialog.querySelector('.field-choices').replaceChildren(visit);
        visit.focus();
      };
    });
    dialog.showModal();
  }
  launch.onclick = hunt;

  // A double spiral of embers gathers around the selected light.
  const geometry = new THREE.BufferGeometry();
  const xyz = new Float32Array(96 * 3);
  for (let i = 0; i < 96; i++) {
    const u = i / 96, angle = u * 10 + i % 2 * Math.PI;
    xyz.set([Math.cos(angle) * (1 + u * 2), u * 5 - 3, Math.sin(angle) * (1 + u * 2)], i * 3);
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
  const sparks = new THREE.Points(geometry, new THREE.PointsMaterial({
    size: .23, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  scene.add(sparks);
  sparks.visible = false;
  let active;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  onFrame.push((t, dt) => {
    sparks.visible = !!active && active.visible && card.classList.contains('is-open');
    if (!sparks.visible) return;
    sparks.position.copy(active.orb.position);
    if (!reduced.matches) sparks.rotation.y += dt * .85;
  });
  HOOKS.onClose.push(() => { active = null; });
  HOOKS.onSelect.push(m => {
    active = m;
    const e = m.e;
    sparks.material.color.set(e.color);
    seen.add(e.id);
    try { localStorage.setItem(key, JSON.stringify([...seen])); } catch {}
    count();
    const notes = document.createElement('section');
    notes.className = 'field-notes';
    const related = (e.related || []).map(id => index.get(id)).filter(Boolean);
    notes.innerHTML = `<details><summary>${L('Field notes', '현장 기록')} · ${esc(e.tradition)}</summary>
      <dl>${Object.entries(e.facts || {}).map(([k,v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <p>${(e.motifs || []).map(esc).join(' · ')}</p>
      ${related.length ? L('Related sightings', '관련 기록') : ''}
      <div>${related.map(r => `<button class="btn" data-id="${r.id}">${esc(r.name)} ↗</button>`).join('')}</div></details>
      <button class="btn field-launch">${L('Next clue', '다음 단서')} → ${seen.size}/${entries.length}</button>`;
    notes.querySelectorAll('[data-id]').forEach(b => b.onclick = () => fly(b.dataset.id));
    notes.querySelector('.field-launch').onclick = hunt;
    card.querySelector('.mc-body').append(notes);
    card.scrollTop = 0;
  });
}
