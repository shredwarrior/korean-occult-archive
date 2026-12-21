/* Koccult: Korean Occult Archive — progressive enhancements. Every page works without this file. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* Mobile menu */
  const toggle = $('.menu-toggle'), nav = $('#site-navigation');
  if (toggle && nav) toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(open));
  });

  /* Archive filters */
  const grid = $('#archive-cards');
  if (grid) {
    const q = $('#q'), count = $('#result-count'), none = $('#no-results');
    const state = { class: '', domain: '', disposition: '' };
    const params = new URLSearchParams(location.search);
    q.value = params.get('q') || '';
    for (const k of Object.keys(state)) if (params.get(k)) state[k] = params.get(k);
    const apply = () => {
      const terms = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      let n = 0;
      for (const card of $$('.card', grid)) {
        const ok = (!state.class || card.dataset.class === state.class)
          && (!state.domain || card.dataset.domain === state.domain)
          && (!state.disposition || card.dataset.disposition === state.disposition)
          && terms.every(t => card.dataset.search.includes(t));
        card.classList.toggle('is-hidden', !ok);
        if (ok) n++;
      }
      count.textContent = document.documentElement.lang === 'ko' ? `${n}개 항목` : `${n} ${n === 1 ? 'entry' : 'entries'}`;
      none.hidden = n > 0;
      const p = new URLSearchParams();
      if (q.value.trim()) p.set('q', q.value.trim());
      for (const [k, v] of Object.entries(state)) if (v) p.set(k, v);
      history.replaceState(null, '', p.toString() ? `?${p}` : location.pathname);
    };
    for (const row of $$('[data-filter]')) {
      const key = row.dataset.filter;
      const sync = () => $$('button', row).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.value === state[key])));
      sync();
      row.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        state[key] = b.dataset.value; sync(); apply();
      });
    }
    q.addEventListener('input', apply);
    apply();
  }

  /* Sortable tables */
  for (const table of $$('table[data-sortable]')) {
    const ths = $$('thead th', table);
    ths.forEach((th, col) => $('button', th)?.addEventListener('click', () => {
      const dir = th.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending';
      ths.forEach(t => t.removeAttribute('aria-sort'));
      th.setAttribute('aria-sort', dir);
      const body = table.tBodies[0];
      const val = tr => { const td = tr.cells[col]; return td.dataset.v ?? td.textContent.trim(); };
      const rows = [...body.rows].sort((a, b) => {
        const x = val(a), y = val(b);
        const r = (!isNaN(x) && !isNaN(y)) ? x - y : String(x).localeCompare(String(y));
        return dir === 'ascending' ? r : -r;
      });
      body.append(...rows);
    }));
  }

  /* Journey stepper: one chapter at a time, with progress, keys and deep links */
  const jx = $('.jx');
  if (jx) {
    const chapters = $$('.jx-chapter', jx);
    const items = $$('.jx-steps li', jx);
    let cur = -1;
    const go = (i, { scroll = true, push = true } = {}) => {
      i = Math.max(0, Math.min(chapters.length - 1, i));
      if (i === cur) return;
      chapters.forEach((c, k) => { c.hidden = k !== i; c.classList.toggle('is-entering', k === i); });
      items.forEach((li, k) => { li.classList.toggle('done', k < i); li.classList.toggle('current', k === i); $('button', li).setAttribute('aria-current', k === i ? 'step' : 'false'); });
      cur = i;
      if (push) history.replaceState(null, '', `#${chapters[i].id}`);
      if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
      try { localStorage.setItem(`jx:${jx.dataset.journey}`, String(i)); } catch {}
    };
    jx.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(+b.dataset.go); });
    document.addEventListener('keydown', e => {
      if (e.target.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight') go(cur + 1);
      if (e.key === 'ArrowLeft') go(cur - 1);
    });
    const fromHash = chapters.findIndex(c => `#${c.id}` === location.hash);
    go(fromHash >= 0 ? fromHash : 0, { scroll: false, push: false });
    addEventListener('hashchange', () => { const i = chapters.findIndex(c => `#${c.id}` === location.hash); if (i >= 0) go(i, { push: false }); });
  }
})();
