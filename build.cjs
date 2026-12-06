#!/usr/bin/env node
/* Korean Occult Archive — static site generator.
   Usage: node build.cjs
   Reads content/ (JSON), copies static/, writes plain HTML into dist/.
   Every page shares one shell (header / content / sidebar / footer) whose class
   names follow WordPress theme conventions, so the templates below map onto
   header.php, footer.php, front-page.php, archive.php, single.php, page.php. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'dist');
const C = p => path.join(ROOT, 'content', p);

/* ------------------------------------------------------------------ config */
const SITE = {
  name: 'Korean Occult Archive',
  ko: '한국의 괴담과 민속',
  url: process.env.SITE_URL || 'https://example.com', // production origin for canonical/OG tags (SITE_URL env)
  description: 'An illustrated field guide to Korean ghosts, gods, monsters, curses and the rites that answer them.',
  ads: {
    enabled: false,               // flip to true once AdSense is approved
    client: 'ca-pub-XXXXXXXXXXXXXXXX',
    slots: { leaderboard: '0000000000', inContent: '0000000000', sidebar: '0000000000', footer: '0000000000' }
  }
};

/* ----------------------------------------------------------------- content */
const readJSON = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const taxonomy = readJSON(C('classes.json'));
const CLASSES = taxonomy.classes;
const CLASS_ORDER = taxonomy.order;
const readDir = d => fs.existsSync(C(d)) ? fs.readdirSync(C(d)).filter(f => f.endsWith('.json')).map(f => readJSON(C(path.join(d, f)))) : [];
const entities = readDir('entities').sort((a, b) =>
  [...CLASS_ORDER, 'lore'].indexOf(a.class) - [...CLASS_ORDER, 'lore'].indexOf(b.class) || a.name.localeCompare(b.name));
const journeys = readDir('journeys').sort((a, b) => a.number - b.number);
const byId = new Map(entities.map(e => [e.id, e]));
entities.forEach((e, i) => { e.plate = i + 1; e.related = (e.related || []).filter(id => byId.has(id)); });
const beings = entities.filter(e => e.class !== 'lore');
const rites = entities.filter(e => e.class === 'lore');
const journeysFor = id => journeys.filter(j => j.stops.some(s => s.entity === id));

/* Painted plates that exist in static/img (pixel size matters: many are 358px,
   so they are shown in the 320px sidebar frame instead of being stretched). */
const IMG = new Set(fs.readdirSync(path.join(ROOT, 'static/img')).filter(f => f.endsWith('.webp') && !f.startsWith('sprite-')).map(f => f.replace('.webp', '')));
const hasImg = id => IMG.has(id);
const SPRITES = new Set(fs.readdirSync(path.join(ROOT, 'static/img')).filter(f => f.startsWith('sprite-')).map(f => f.slice(7, -5)));

const BUILD = Date.now().toString(36); // cache-busting stamp for css/js
/* ------------------------------------------------------------------ utils */
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const roman = n => { let s = ''; for (const [v, r] of [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += r; n -= v; } return s; };
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cls = id => CLASSES[id];
const cvar = id => `--c:${cls(id).color}`;
const url = {
  entity: id => `/entries/${id}/`,
  cls: id => id === 'lore' ? '/rites/' : `/classification/${id}/`,
  journey: id => `/journeys/${id}/`
};
function hash(str) { let h = 2166136261; for (const ch of str) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const dangerPips = n => `<span class="danger" title="Danger ${n} of 5" aria-label="Danger ${n} of 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;

const sealArt = e => `<div class="title-card" style="${cvar(e.class)}" aria-hidden="true"><span class="tc-glyph" lang="ko">${esc(cls(e.class).hanja)}</span><span class="tc-ko" lang="ko">${esc(e.ko.split(/[ ·(]/)[0])}</span><span class="tc-note">Plate in preparation</span></div>`;
const mark = `<svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><rect x="3" y="3" width="34" height="34" rx="2" fill="none" stroke="#e6b46e" stroke-width="1.5"/><rect x="7" y="7" width="26" height="26" fill="#c8402e"/><path d="M13 13h14M20 13v15M14 20h12M14 28h12" stroke="#ecd27c" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`;

/* -------------------------------------------------------------------- ads */
function ad(kind, cls2 = '') {
  const a = SITE.ads;
  const k = { leaderboard: 'ad-leaderboard', inContent: 'ad-in-content', sidebar: 'ad-sidebar', footer: 'ad-footer' }[kind];
  if (a.enabled) return `<div class="ad-slot is-live ${k} ${cls2}"><ins class="adsbygoogle" style="display:block" data-ad-client="${a.client}" data-ad-slot="${a.slots[kind]}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div>`;
  return `<div class="ad-slot ${k} ${cls2}" data-ad-slot="${kind}" aria-hidden="true">Advertisement</div>`;
}

/* ------------------------------------------------------------------ shell */
const NAV = [['/archive/', 'Bestiary'], ['/classification/', 'Classification'], ['/journeys/', 'Journeys'], ['/map/', '3D Valley'], ['/rites/', 'Rites & Wards'], ['/journal/', 'Journal']];
function shell({ title, description = SITE.description, path: p = '/', body, bodyClass = '', head = '', scripts = '', image = '/img/hero.webp' }) {
  const full = title ? `${title} · ${SITE.name}` : `${SITE.name} — ${SITE.ko}`;
  const nav = NAV.map(([h, l]) => `<li><a href="${h}"${p.startsWith(h) ? ' aria-current="page"' : ''}>${l}</a></li>`).join('');
  const clsLinks = CLASS_ORDER.map(id => `<li><a href="${url.cls(id)}">${esc(cls(id).plural)}</a></li>`).join('');
  const jLinks = journeys.map(j => `<li><a href="${url.journey(j.id)}">${esc(j.title)}</a></li>`).join('');
  return `<!doctype html>
<html lang="en" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE.url}${p}">
<meta property="og:title" content="${esc(full)}"><meta property="og:description" content="${esc(description)}"><meta property="og:type" content="website"><meta property="og:image" content="${SITE.url}${image}"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0d1210">
<link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Inter:wght@400;500;600&family=Noto+Serif+KR:wght@400;700&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;1,8..60,400&display=swap">
<link rel="stylesheet" href="/css/site.css?v=${BUILD}">
${SITE.ads.enabled ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${SITE.ads.client}" crossorigin="anonymous"></script>` : '<!-- AdSense: set SITE.ads.enabled in build.cjs -->'}
<script>document.documentElement.classList.replace('no-js','js')</script>
${head}
</head>
<body class="${bodyClass}">
<a class="skip-link" href="#primary">Skip to content</a>
<header class="site-header" id="masthead">
  <div class="container">
    <a class="site-branding" href="/" rel="home">${mark}<span class="site-title">Korean Occult Archive<small lang="ko">${SITE.ko}</small></span></a>
    <button class="menu-toggle" aria-controls="site-navigation" aria-expanded="false">Menu</button>
    <nav class="main-navigation" id="site-navigation" aria-label="Primary"><ul>${nav}</ul></nav>
  </div>
</header>
<div id="primary">
${body}
</div>
<footer class="site-footer" id="colophon">
  <div class="container">
    <div class="footer-widgets">
      <section><h2>${SITE.name}</h2><p>${esc(SITE.description)} Entries separate what the traditions record from modern legend and from this archive’s own fiction.</p></section>
      <section><h2>Classes</h2><ul>${clsLinks}</ul></section>
      <section><h2>Journeys</h2><ul>${jLinks}</ul></section>
      <section><h2>Site</h2><ul><li><a href="/archive/">Full archive</a></li><li><a href="/map/">3D Valley</a></li><li><a href="/sources/">Sources</a></li><li><a href="/about/">About</a></li><li><a href="/privacy/">Privacy policy</a></li></ul></section>
    </div>
    <div class="site-info"><span>© ${new Date().getFullYear()} ${SITE.name}. Illustrations are imagined plates, not historical artworks.</span><span lang="ko">${SITE.ko}</span></div>
  </div>
</footer>
<script src="/js/site.js?v=${BUILD}" defer></script>
${scripts}
</body>
</html>`;
}
const crumbs = items => `<nav class="breadcrumbs" aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li>${items.map(([h, l]) => h ? `<li><a href="${h}">${esc(l)}</a></li>` : `<li aria-current="page">${esc(l)}</li>`).join('')}</ol></nav>`;

/* ------------------------------------------------------------- components */
function card(e) {
  const c = cls(e.class);
  const media = hasImg(e.id) ? `<img src="/img/${e.id}.webp" alt="" loading="lazy">` : sealArt(e);
  const search = [e.name, e.ko, e.hanja, e.subtype, e.tagline, e.summary, c.plural, ...(e.motifs || []), e.domain].join(' ').toLowerCase();
  return `<article class="card" style="${cvar(e.class)}" data-class="${e.class}" data-domain="${e.domain}" data-disposition="${esc(e.disposition)}" data-search="${esc(search)}">
<div class="card-media">${media}</div>
<div class="card-body"><a class="class-tag" href="${url.cls(e.class)}" style="${cvar(e.class)};position:relative;z-index:1">${esc(c.plural)}</a>
<h3><a href="${url.entity(e.id)}">${esc(e.name)}</a></h3><span class="ko" lang="ko">${esc(e.ko)}</span>
<p>${esc(e.summary)}</p>
<div class="meta"><span>${esc(e.subtype)}</span>${e.danger ? dangerPips(e.danger) : '<span>Ward / rite</span>'}</div></div></article>`;
}
function plate(e, { big = false } = {}) {
  const caption = esc(e.caption || `An imagined plate of ${e.name}.`);
  if (hasImg(e.id)) return `<figure class="plate"><div class="plate-inner"><img src="/img/${e.id}.webp" alt="${caption}" ${big ? '' : 'loading="lazy"'}></div><span class="seal-stamp" aria-hidden="true" lang="ko">${esc([...e.ko][0])}</span><figcaption><b>Plate ${roman(e.plate)}</b>${caption}</figcaption></figure>`;
  return `<figure class="plate is-seal" style="${cvar(e.class)}"><div class="plate-inner">${sealArt(e)}</div><figcaption><b>Plate ${roman(e.plate)}</b>Illustration in preparation.</figcaption></figure>`;
}

/* ================================================================ PAGES */
const pages = [];
const page = (p, html) => pages.push([p, html]);

/* ---------------------------------------------------------------- home */
{
  const featured = ['changgwi', 'gumiho', 'bulgasari', 'arang', 'dokkaebi', 'sansin'].filter(id => byId.has(id)).map(id => byId.get(id));
  const counts = Object.fromEntries(CLASS_ORDER.map(k => [k, entities.filter(e => e.class === k).length]));
  const body = `
<section class="hero">
  <div class="hero-media" role="img" aria-label="A mountain shrine on a cliff under a crescent moon"></div><div class="hero-mist"></div>
  <div class="container hero-inner">
    <p class="hero-kr" lang="ko">귀신 · 신 · 요괴 · 살</p>
    <h1>Every voice in the mountain <em>belongs to someone.</em></h1>
    <p class="lede">A field guide to the things Korean tradition feared: the vengeful dead, man-eating demons, shapeshifters, reapers with your name on a list, curses sealed in jars — and what the old records say they did to people.</p>
    <div class="hero-actions"><a class="btn btn-primary" href="/archive/">Open the archive</a><a class="btn" href="/journeys/called-off-the-path/">Begin a guided journey</a></div>
    <div class="hero-stats"><div><b>${beings.length}</b><span>Terrors catalogued</span></div><div><b>${CLASS_ORDER.length}</b><span>Classes</span></div><div><b>${journeys.length}</b><span>Guided journeys</span></div></div>
  </div>
</section>
<div class="container ad-band">${ad('leaderboard')}</div>
<section class="band"><div class="container">
  <div class="section-head"><div><p class="eyebrow">Four ways in</p><h2>Choose how you want to explore</h2></div><p>Read entries like an encyclopedia, learn the system behind them, walk a narrated route, or wander the valley in 3D.</p></div>
  <div class="doors">
    <a class="door" href="/archive/"><span class="num">01 · Archive</span><h3>The Bestiary</h3><p>${beings.length} entries — vengeful dead, demons, monsters, reapers, curses and cosmic horrors — each with signs, wards, variants and sources.</p><span class="go">Browse entries →</span></a>
    <a class="door" href="/classification/"><span class="num">02 · Classification</span><h3>How the unseen is sorted</h3><p>Seven classes, from the wronged dead to impersonal sal, charted by origin, temperament and domain.</p><span class="go">Learn the system →</span></a>
    <a class="door" href="/journeys/"><span class="num">03 · Journeys</span><h3>Guided journeys</h3><p>Narrated routes that put you in a scene, then show you what the tradition really records.</p><span class="go">Choose a journey →</span></a>
    <a class="door" href="/map/"><span class="num">04 · 3D Valley</span><h3>The Valley of the Unseen</h3><p>A night-time valley where every entry has a place — mountain shrine, river pavilion, village forge, the road out.</p><span class="go">Enter the valley →</span></a>
  </div>
</div></section>
<section class="band alt"><div class="container">
  <div class="section-head"><div><p class="eyebrow">From the archive</p><h2>Six to start with</h2></div><a class="btn" href="/archive/">All ${beings.length} entries →</a></div>
  <div class="cards cols-3">${featured.map(card).join('')}</div>
</div></section>
<section class="band"><div class="container">
  <div class="section-head"><div><p class="eyebrow">Classification</p><h2>Seven kinds of the unseen</h2></div><p>Korean tradition rarely deals in “demons”. Most danger comes from the human dead, offended gods, or forces released by a careless act.</p></div>
  <div class="chips">${CLASS_ORDER.map(k => `<a class="chip" href="${url.cls(k)}" style="${cvar(k)}"><span class="dot"></span>${esc(cls(k).plural)} <span class="muted">${counts[k]}</span></a>`).join('')}</div>
  <p style="margin-top:1.5rem"><a href="/classification/">Read the classification guide →</a></p>
</div></section>
<section class="band alt"><div class="container">
  <a class="map-teaser" href="/map/">
    <span class="mt-dots" aria-hidden="true">${[['18%', '30%', 'reapers'], ['42%', '22%', 'yogoe'], ['63%', '40%', 'gwisin'], ['78%', '28%', 'akgwi'], ['30%', '48%', 'cosmic']].map(([l, t, k]) => `<i style="left:${l};top:${t};${cvar(k)}"></i>`).join('')}</span>
    <div class="mt-body"><p class="eyebrow">Interactive · 3D</p><h2>The Valley of the Unseen</h2><p class="lede">Turn a moonlit valley, switch on spirit sight, and trace a journey’s route from the mountain shrine down to the western sea.</p><span class="btn btn-primary">Enter the valley</span></div>
  </a>
</div></section>
<section class="band"><div class="container">
  <div class="section-head"><div><p class="eyebrow">Guided journeys</p><h2>Walk a route through the tradition</h2></div><p>Each journey poses one question, stages a short scene at every stop, then separates the story from the documented record.</p></div>
  <div class="journey-list">${journeys.map(journeyCard).join('')}</div>
</div></section>`;
  page('/', shell({ path: '/', body, bodyClass: 'home' }));
}
function journeyCard(j) {
  const first = byId.get(j.stops[0].entity);
  const imgId = j.stops.map(s => s.entity).find(hasImg);
  return `<a class="journey-card" href="${url.journey(j.id)}"><div class="jc-media" style="background-image:url(/img/${imgId || 'hero'}.webp)"><span class="jc-num">${j.number}</span></div><div class="jc-body"><div class="journey-meta"><span>Journey ${j.number}</span><span>${j.stops.length} stops</span><span>${esc(j.duration)}</span></div><h3>${esc(j.title)}</h3><p class="q">${esc(j.question)}</p><p>${esc(j.summary)}</p><div class="stops-mini">${j.stops.map(s => `<span>${esc(byId.get(s.entity)?.name || s.entity)}</span>`).join('')}</div></div></a>`;
}

/* ------------------------------------------------------------- archive */
{
  const dom = taxonomy.axes.domain;
  const body = `
<header class="page-header"><div class="container"><span class="big-glyph" aria-hidden="true">錄</span>${crumbs([[null, 'Archive']])}<p class="eyebrow">The Bestiary</p><h1>The Archive</h1><p class="lede">Every entry, filterable by class, domain and temperament. Search names in English or Korean, or by motif — try “tiger”, “water”, “han”, “불”.</p></div></header>
<div class="container site-content">
<main class="site-main">
  <form class="filter-bar" role="search" onsubmit="return false">
    <div class="search-field"><label class="screen-reader-text" for="q">Search the archive</label><input id="q" type="search" placeholder="Search names, motifs, Korean…" autocomplete="off"></div>
    <div class="filter-row" data-filter="class"><span class="label">Class</span><button type="button" class="chip" aria-pressed="true" data-value="">All</button>${CLASS_ORDER.map(k => `<button type="button" class="chip" aria-pressed="false" data-value="${k}" style="${cvar(k)}"><span class="dot"></span>${esc(cls(k).name)}</button>`).join('')}</div>
    <div class="filter-row" data-filter="domain"><span class="label">Domain</span><button type="button" class="chip" aria-pressed="true" data-value="">Anywhere</button>${Object.entries(dom).map(([k, v]) => `<button type="button" class="chip" aria-pressed="false" data-value="${k}">${esc(v)}</button>`).join('')}</div>
    <div class="filter-row" data-filter="disposition"><span class="label">Temperament</span><button type="button" class="chip" aria-pressed="true" data-value="">Any</button>${taxonomy.axes.disposition.map(v => `<button type="button" class="chip" aria-pressed="false" data-value="${v}">${v}</button>`).join('')}</div>
  </form>
  <p class="result-count" id="result-count" aria-live="polite">${beings.length} entries</p>
  <div class="cards" id="archive-cards">${beings.map(card).join('')}</div>
  <p id="no-results" hidden>No entries match. Clear a filter or try a different word.</p>
  ${ad('inContent')}
</main>
</div>`;
  page('/archive/', shell({ title: 'Archive', path: '/archive/', description: `Browse ${beings.length} Korean terrors: vengeful dead, demons, monsters, reapers, curses and cosmic horrors.`, body, bodyClass: 'archive' }));
}

/* -------------------------------------------------------------- entity */
for (const e of entities) {
  const c = cls(e.class);
  const sib = entities.filter(x => x.class === e.class);
  const i = sib.indexOf(e);
  const prev = sib[i - 1], next = sib[i + 1];
  const facts = Object.entries(e.facts || {});
  const axisLabel = Object.fromEntries(taxonomy.axes.origin);
  const toc = (e.sections || []).map((s, k) => `<li><a href="#${slug(s.heading)}">${esc(s.heading)}</a></li>`).join('');
  const sections = (e.sections || []).map((s, k) => `<section id="${slug(s.heading)}"><h2><span class="n">${String(k + 1).padStart(2, '0')}</span>${esc(s.heading)}</h2>${s.paragraphs.map(p => `<p>${esc(p)}</p>`).join('')}</section>${k === 1 ? ad('inContent') : ''}`).join('');
  const js = journeysFor(e.id);
  const signsTitle = ['lore', 'sorcery'].includes(e.class) ? 'Elements & signs' : 'Signs in the tellings';
  const respTitle = ['lore', 'sorcery'].includes(e.class) ? 'How it is worked & countered' : 'What people do';
  const body = `
<div class="container site-content has-sidebar">
<main class="site-main">
<article class="entry type-entity class-${e.class}" style="${cvar(e.class)}">
  <header class="entry-header">
    ${crumbs([[e.class === 'lore' ? '/rites/' : '/archive/', e.class === 'lore' ? 'Rites & Wards' : 'Bestiary'], [url.cls(e.class), c.plural], [null, e.name]])}
    <a class="class-tag" href="${url.cls(e.class)}" style="${cvar(e.class)}">${esc(c.plural)} · ${esc(e.subtype)}</a>
    <h1 class="entry-title">${esc(e.name)}<span class="ko" lang="ko">${esc(e.ko)}${e.hanja ? `<span class="hanja">${esc(e.hanja)}</span>` : ''}</span></h1>
    <p class="entry-tagline">${esc(e.tagline)}</p>
    <p class="lede">${esc(e.definition)}</p>
  </header>
  ${e.nightmare?.length ? `<aside class="nightmare" style="${cvar(e.class)}"><span class="tag">Encounter · dramatised</span>${e.nightmare.map(p => `<p>${esc(p)}</p>`).join('')}</aside>` : ''}
  <div class="entry-content">
    ${toc ? `<nav class="toc" aria-label="Contents"><b>Contents</b><ol>${toc}</ol></nav>` : ''}
    ${sections}
    <div class="two-up">
      ${e.signs?.length ? `<div class="callout" style="${cvar(e.class)}"><h3>${signsTitle}</h3><ul>${e.signs.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>` : ''}
      ${e.responses?.length ? `<div class="callout" style="--c:var(--c-rites)"><h3>${respTitle}</h3><ul>${e.responses.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>` : ''}
    </div>
    ${e.archive_note ? `<aside class="note-fiction"><strong>Adaptation notes — not tradition</strong>${esc(e.archive_note)}</aside>` : ''}
  </div>
  <footer class="entry-footer">
    ${e.related.length ? `<h2>Related entries</h2><div class="cards">${e.related.map(id => card(byId.get(id))).join('')}</div>` : ''}
    ${e.sources?.length ? `<h2 style="margin-top:2.5rem">Sources & further reading</h2><ol class="sources-list">${e.sources.map(s => `<li>${s.url ? `<a href="${esc(s.url)}" rel="noopener">${esc(s.title)}</a>` : esc(s.title)}${s.publisher ? ` — ${esc(s.publisher)}` : ''}</li>`).join('')}</ol>` : ''}
    <nav class="post-navigation" aria-label="More in ${esc(c.plural)}">${prev ? `<a class="prev" href="${url.entity(prev.id)}"><span>← Previous in class</span><b>${esc(prev.name)}</b></a>` : ''}${next ? `<a class="next" href="${url.entity(next.id)}"><span>Next in class →</span><b>${esc(next.name)}</b></a>` : ''}</nav>
  </footer>
</article>
</main>
<aside class="widget-area" aria-label="Entry details">
  ${plate(e, { big: true })}
  <section class="infobox" style="${cvar(e.class)}">
    <div class="infobox-head"><div class="name">${esc(e.name)}</div><div class="ko" lang="ko">${esc(e.ko)} ${esc(e.hanja || '')}</div></div>
    <dl>
      <dt>Class</dt><dd><a href="${url.cls(e.class)}">${esc(c.name)}</a></dd>
      <dt>Type</dt><dd>${esc(e.subtype)}</dd>
      <dt>Source</dt><dd>${esc(e.tradition)}</dd>
      <dt>Origin</dt><dd>${esc(axisLabel[e.origin_axis] || e.origin_axis)}</dd>
      <dt>Temper</dt><dd>${esc(e.disposition)}</dd>
      <dt>Domain</dt><dd>${esc(taxonomy.axes.domain[e.domain] || e.domain)}</dd>
      ${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}
      <dt>Danger</dt><dd><div class="meter" aria-label="Danger ${e.danger} of 5">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= e.danger ? 'on' : ''}"></i>`).join('')}</div></dd>
    </dl>
    ${e.motifs?.length ? `<div class="chips">${e.motifs.map(m => `<a class="chip" href="/archive/?q=${encodeURIComponent(m)}">${esc(m)}</a>`).join('')}</div>` : ''}
  </section>
  ${js.length ? `<section class="widget"><h2 class="widget-title">Appears in journeys</h2><ul>${js.map(j => `<li><a href="${url.journey(j.id)}">${j.number}. ${esc(j.title)}</a></li>`).join('')}</ul></section>` : ''}
  <section class="widget"><h2 class="widget-title">Find it in the valley</h2><p style="margin:0 0 .8rem;font-size:.92rem;color:var(--ink-2)">See where ${esc(e.name)} sits in the 3D Valley of the Unseen.</p><a class="btn" href="/map/#${e.id}">Show on the map →</a></section>
  ${ad('sidebar')}
</aside>
</div>`;
  page(url.entity(e.id), shell({ title: `${e.name} (${e.ko})`, path: url.entity(e.id), description: e.definition, body, bodyClass: 'single single-entity', image: hasImg(e.id) ? `/img/${e.id}.webp` : '/img/hero.webp' }));
}

/* ------------------------------------------------------- classification */
function scatter() {
  const origins = taxonomy.axes.origin, disp = taxonomy.axes.disposition;
  const W = 980, L = 190, T = 40, R = 30, B = 60, LINE = 22;
  const cw = (W - L - R) / disp.length;
  const groups = {};
  for (const e of beings) { const k = e.origin_axis + '|' + e.disposition; (groups[k] ||= []).push(e); }
  const rowH = origins.map(([o]) => Math.max(40, Math.max(0, ...disp.map(d => (groups[o + '|' + d] || []).length)) * LINE + 18));
  const rowY = rowH.map((_, i) => T + rowH.slice(0, i).reduce((a, b) => a + b, 0));
  const H = T + rowH.reduce((a, b) => a + b, 0) + B;
  let g = '';
  origins.forEach(([k, label], r) => { const y = rowY[r]; g += `<rect x="${L}" y="${y}" width="${W - L - R}" height="${rowH[r]}" fill="${r % 2 ? '#ffffff05' : 'transparent'}"/><text class="axis" x="${L - 14}" y="${y + rowH[r] / 2 + 4}" text-anchor="end">${esc(label)}</text>`; });
  disp.forEach((d, c) => { const x = L + c * cw; g += `<line x1="${x}" x2="${x}" y1="${T}" y2="${H - B}" stroke="#2c3a33"/><text class="axis" x="${x + cw / 2}" y="${H - B + 22}" text-anchor="middle">${d}</text>`; });
  g += `<text class="axis-title" x="${L + (W - L - R) / 2}" y="${H - 10}" text-anchor="middle">Temperament →</text><text class="axis-title" x="16" y="${T - 16}">Origin ↓</text>`;
  for (const [k, list] of Object.entries(groups)) {
    const [o, d] = k.split('|');
    const r = origins.findIndex(x => x[0] === o), c = disp.indexOf(d);
    if (r < 0 || c < 0) continue;
    list.forEach((e, n) => {
      const x = L + c * cw + 22;
      const y = rowY[r] + rowH[r] / 2 + (n - (list.length - 1) / 2) * LINE;
      const color = cls(e.class).color;
      g += `<a class="pt" href="${url.entity(e.id)}" aria-label="${esc(e.name)}"><circle cx="${x}" cy="${y}" r="12" fill="${color}" opacity=".12"/><circle class="core" cx="${x}" cy="${y}" r="6" fill="${color}"/><text x="${x + 12}" y="${y + 4}">${esc(e.name)}</text></a>`;
    });
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Chart placing each entry by origin and temperament">${g}</svg>`;
}
{
  const dom = taxonomy.axes.domain;
  const matrix = `<div class="table-wrap"><table class="data-table matrix"><thead><tr><th>Domain</th>${CLASS_ORDER.map(k => `<th><span class="dot" style="${cvar(k)}"></span> ${esc(cls(k).name)}</th>`).join('')}</tr></thead><tbody>${Object.entries(dom).map(([dk, dl]) => `<tr><th scope="row" style="position:static">${esc(dl)}</th>${CLASS_ORDER.map(k => `<td>${beings.filter(e => e.domain === dk && e.class === k).map(e => `<a href="${url.entity(e.id)}">${esc(e.name)}</a>`).join('')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const axisLabel = Object.fromEntries(taxonomy.axes.origin);
  const table = `<div class="table-wrap"><table class="data-table" data-sortable><thead><tr>${['Name', 'Korean', 'Class', 'Origin', 'Temperament', 'Danger', 'Domain', 'Source'].map((h, i) => `<th scope="col"${i === 0 ? ' aria-sort="ascending"' : ''}><button type="button">${h}</button></th>`).join('')}</tr></thead><tbody>${beings.slice().sort((a, b) => a.name.localeCompare(b.name)).map(e => `<tr><td><a href="${url.entity(e.id)}">${esc(e.name)}</a></td><td lang="ko">${esc(e.ko)}</td><td data-v="${CLASS_ORDER.indexOf(e.class)}"><span class="dot" style="${cvar(e.class)}"></span> ${esc(cls(e.class).name)}</td><td>${esc(axisLabel[e.origin_axis] || '')}</td><td data-v="${taxonomy.axes.disposition.indexOf(e.disposition)}">${esc(e.disposition)}</td><td data-v="${e.danger}">${e.danger ? dangerPips(e.danger) : '—'}</td><td>${esc(dom[e.domain] || '')}</td><td>${esc(e.tradition)}</td></tr>`).join('')}</tbody></table></div>`;
  const body = `
<header class="page-header"><div class="container"><span class="big-glyph" aria-hidden="true">類</span>${crumbs([[null, 'Classification']])}<p class="eyebrow">Field guide</p><h1>How Korean tradition sorts the unseen</h1><p class="lede">Western bestiaries divide the supernatural into angels and demons. Korean folk belief asks different questions: was it once human? Who or what does it guard? What was disturbed, and what does it want? These seven classes are this archive’s answer.</p></div></header>
<div class="container site-content has-sidebar">
<main class="site-main">
  <section>
    <h2>Three questions that decide a class</h2>
    <div class="tree">
      <div><h4>1 · Where did it come from?</h4><p>The human dead become <b>gwisin</b>. Gods and the deified become <b>sin</b>. Animals, made things and beasts are <b>yogoe</b>. Beings imported through Buddhism form the <b>demons</b> lens.</p></div>
      <div><h4>2 · Is it a being at all?</h4><p>Some dangers have no face: a sal attached to a date, the misfortune of disturbed ground, a curse sealed in a jar. These are <b>forces</b>.</p></div>
      <div><h4>3 · Is it something people do?</h4><p>Ropes, talismans and gut ceremonies are the human side of every encounter. They are <b>rites</b>. Inventions for this site are kept apart as <b>fiction</b>.</p></div>
    </div>
  </section>
  ${ad('inContent')}
  <section style="margin-top:3rem">
    <h2>The seven classes</h2>
    <div class="class-grid">${CLASS_ORDER.map(k => { const c = cls(k); const m = entities.filter(e => e.class === k); return `<article class="class-card" style="${cvar(k)}"><span class="glyph" lang="ko" aria-hidden="true">${c.hanja}</span><span class="ko" lang="ko">${esc(c.ko)}</span><h3><a href="${url.cls(k)}">${esc(c.name)}</a></h3><div class="muted" style="font-size:.9rem">${esc(c.plural)}</div><p>${esc(c.lede)}</p><ul class="traits">${c.traits.map(t => `<li>${esc(t)}</li>`).join('')}</ul><div class="members">${m.map(e => `<a href="${url.entity(e.id)}">${esc(e.name)}</a>`).join('')}</div></article>`; }).join('')}</div>
  </section>
  <section style="margin-top:3.5rem">
    <h2>Origin × temperament</h2>
    <p class="muted">Each dot is an entry. Read across to see how the same origin can produce guardians and predators alike; read down to see where the truly malevolent beings come from. Select a dot to open the entry.</p>
    <div class="chart-wrap">${scatter()}<div class="legend">${CLASS_ORDER.map(k => `<span><i class="dot" style="${cvar(k)}"></i>${esc(cls(k).name)}</span>`).join('')}</div></div>
  </section>
  <section style="margin-top:3.5rem">
    <h2>Where they are found</h2>
    <p class="muted">Korean belief maps the supernatural onto ordinary places: the ridge above the village, the river crossing, the beam of the house, the gate after a birth.</p>
    ${matrix}
  </section>
  <section style="margin-top:3.5rem">
    <h2>All entries compared</h2>
    <p class="muted">Select a column heading to sort.</p>
    ${table}
  </section>
  <section style="margin-top:3.5rem">
    <h2>Glossary</h2>
    <dl class="glossary">${taxonomy.glossary.map(([t, k, d]) => `<div><dt>${esc(t)}<span lang="ko">${esc(k)}</span></dt><dd>${esc(d)}</dd></div>`).join('')}</dl>
  </section>
</main>
<aside class="widget-area is-sticky">
  <section class="widget"><h2 class="widget-title">Jump to a class</h2><ul>${CLASS_ORDER.map(k => `<li><a href="${url.cls(k)}"><span class="dot" style="${cvar(k)}"></span> ${esc(cls(k).plural)}</a></li>`).join('')}</ul></section>
  <section class="widget"><h2 class="widget-title">A note on “demons”</h2><p style="margin:0;font-size:.92rem;color:var(--ink-2)">Very little in Korean folk belief is evil by nature. The most dangerous figures are usually the wronged dead, neglected gods, or forces released by a careless act — which is why so many stories end in a hearing, a marriage or a rite instead of a banishment.</p></section>
  ${ad('sidebar')}
</aside>
</div>`;
  page('/classification/', shell({ title: 'Classification', path: '/classification/', description: 'How Korean folklore classifies ghosts, gods, monsters, demons, curses and rites — with charts and a glossary.', body, bodyClass: 'page page-classification' }));
}
for (const k of CLASS_ORDER) {
  const c = cls(k);
  const m = entities.filter(e => e.class === k);
  const body = `
<header class="page-header" style="${cvar(k)}"><div class="container"><span class="big-glyph" aria-hidden="true">${c.hanja}</span>${crumbs([['/classification/', 'Classification'], [null, c.plural]])}<p class="eyebrow" style="color:var(--c)"><span lang="ko">${esc(c.ko)}</span> · Class</p><h1>${esc(c.plural)}</h1><p class="lede">${esc(c.lede)}</p></div></header>
<div class="container site-content has-sidebar">
<main class="site-main">
  <div class="page-content">${c.body.map(p => `<p>${esc(p)}</p>`).join('')}</div>
  <h2 style="margin-top:2.5rem">${m.length} ${m.length === 1 ? 'entry' : 'entries'} in this class</h2>
  <div class="cards">${m.map(card).join('')}</div>
  ${ad('inContent')}
</main>
<aside class="widget-area">
  <section class="widget" style="${cvar(k)}"><h2 class="widget-title">Defining traits</h2><ul>${c.traits.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>
  <section class="widget"><h2 class="widget-title">Other classes</h2><ul>${CLASS_ORDER.filter(x => x !== k).map(x => `<li><a href="${url.cls(x)}"><span class="dot" style="${cvar(x)}"></span> ${esc(cls(x).plural)}</a></li>`).join('')}</ul></section>
  ${ad('sidebar')}
</aside>
</div>`;
  page(url.cls(k), shell({ title: c.plural, path: url.cls(k), description: c.lede, body, bodyClass: 'archive tax-class' }));
}

/* --------------------------------------------------------- rites & wards */
{
  const c = cls('lore');
  const body = `
<header class="page-header" style="${cvar('lore')}"><div class="container"><span class="big-glyph" aria-hidden="true">${c.hanja}</span>${crumbs([[null, 'Rites & Wards']])}<p class="eyebrow" style="color:var(--c)"><span lang="ko">${esc(c.ko)}</span> · Not part of the bestiary</p><h1>Rites, wards and guardians</h1><p class="lede">${esc(c.lede)}</p></div></header>
<div class="container site-content has-sidebar">
<main class="site-main">
  <div class="page-content">${c.body.map(p => `<p>${esc(p)}</p>`).join('')}</div>
  <div class="cards" style="margin-top:2rem">${rites.map(card).join('')}</div>
  ${ad('inContent')}
</main>
<aside class="widget-area"><section class="widget"><h2 class="widget-title">The bestiary</h2><ul>${CLASS_ORDER.map(x => `<li><a href="${url.cls(x)}"><span class="dot" style="${cvar(x)}"></span> ${esc(cls(x).plural)}</a></li>`).join('')}</ul></section>${ad('sidebar')}</aside>
</div>`;
  page('/rites/', shell({ title: 'Rites & Wards', path: '/rites/', description: c.lede, body, bodyClass: 'archive tax-lore' }));
}

/* ------------------------------------------------------------ journeys */
{
  const body = `
<header class="page-header"><div class="container"><span class="big-glyph" aria-hidden="true">路</span>${crumbs([[null, 'Journeys']])}<p class="eyebrow">Guided journeys</p><h1>Walk a route through the tradition</h1><p class="lede">Each journey answers one question in ${Math.min(...journeys.map(j => j.stops.length))}–${Math.max(...journeys.map(j => j.stops.length))} stops. At every stop you first stand inside a short scene, then step out of it to read what the folklore actually records. At the end you get a summary of what you learned.</p></div></header>
<div class="container site-content">
<main class="site-main">
  <div class="two-up" style="margin-top:0">
    <div class="callout"><h3>The scene</h3><p style="margin:0">Written in the second person and marked with a white rule. It is atmosphere — a dramatisation built from the tradition, not a record of it.</p></div>
    <div class="callout" style="--c:var(--c-rites)"><h3>What the tradition records</h3><p style="margin:0">Marked in jade. Plain, hedged summary of the documented belief, with a link to the full entry and its sources.</p></div>
  </div>
  <div class="journey-list">${journeys.map(journeyCard).join('')}</div>
  ${ad('inContent')}
</main>
</div>`;
  page('/journeys/', shell({ title: 'Guided journeys', path: '/journeys/', description: 'Narrated routes through Korean folklore that separate story from documented tradition.', body, bodyClass: 'page page-journeys' }));
}
for (const j of journeys) {
  const n = j.stops.length;
  const steps = ['Introduction', ...j.stops.map(s => byId.get(s.entity)?.name || s.entity), 'What you learned'];
  const bgOf = s => hasImg(s.entity) ? `/img/${s.entity}.webp` : null;
  const firstImg = j.stops.map(bgOf).find(Boolean) || '/img/hero.webp';
  const intro = `<section class="jx-chapter jx-intro" data-step="0" id="intro"><div class="bg" style="background-image:url(${firstImg})"></div><div class="container">
    ${crumbs([['/journeys/', 'Journeys'], [null, j.title]])}
    <p class="eyebrow">Journey ${j.number} of ${journeys.length} · ${esc(j.duration)} · ${n} stops</p>
    <h1>${esc(j.title)}</h1><p class="ko muted" lang="ko">${esc(j.ko || '')}</p>
    <p class="q">${esc(j.question)}</p>
    <div class="jx-brief">
      <div class="jx-box"><h2>What you are about to experience</h2><p>${esc(j.summary)}</p><p>${esc(j.how_it_works)}</p><dl><dt>Setting</dt><dd>${esc(j.setting)}</dd><dt>Length</dt><dd>${n} stops · about ${esc(j.duration)}</dd><dt>Controls</dt><dd>Next / Back buttons, or ← → keys</dd></dl><div class="jx-legend"><span class="l-scene">Scene — dramatised</span><span class="l-lore">Record — what tradition says</span></div></div>
      <div class="jx-box"><h2>Your route</h2><ol class="jx-route">${j.stops.map(s => `<li><b>${esc(byId.get(s.entity)?.name || s.entity)}</b><span>${esc(s.place)}</span></li>`).join('')}</ol></div>
    </div>
    <div class="jx-nav"><span></span><button class="btn btn-primary" data-go="1">Begin the journey →</button></div>
  </div></section>`;
  const stops = j.stops.map((s, i) => {
    const e = byId.get(s.entity);
    const c = e ? cls(e.class) : null;
    const thumb = e ? (hasImg(e.id) ? `<img src="/img/${e.id}.webp" alt="" loading="lazy">` : `<span class="mini-seal">${sealArt(e)}</span>`) : '';
    return `<section class="jx-chapter jx-stop" data-step="${i + 1}" id="stop-${i + 1}" style="${e ? cvar(e.class) : ''}">${bgOf(s) ? `<div class="bg" style="background-image:url(${bgOf(s)})"></div>` : ''}<div class="container">
      <div class="jx-where"><span>Stop ${i + 1} of ${n}</span><span class="pin">◆</span><span>${esc(s.place)}</span></div>
      <h2>${esc(s.title)}</h2>
      <div class="jx-stop-grid">
        <div class="jx-scene"><span class="tag">The scene · dramatised</span>${s.scene.map(p => `<p>${esc(p)}</p>`).join('')}</div>
        <div>
          <div class="jx-lore"><span class="tag">What the tradition records</span>${s.lore.map(p => `<p>${esc(p)}</p>`).join('')}
          ${e ? `<a class="entity-link" href="${url.entity(e.id)}">${thumb}<span><small>${esc(c.plural)}</small>Read the full entry: ${esc(e.name)} <span lang="ko" class="muted">${esc(e.ko)}</span></span></a>` : ''}</div>
          <div class="jx-take"><b>Carry this forward</b>${esc(s.takeaway)}</div>
        </div>
      </div>
      <div class="jx-nav"><button class="btn" data-go="${i}">← Back</button><span class="jx-kbd">← → keys also work</span><button class="btn btn-primary" data-go="${i + 2}">${i + 1 === n ? 'Finish: what you learned →' : `Next: ${esc(byId.get(j.stops[i + 1].entity)?.name || '')} →`}</button></div>
    </div></section>`;
  }).join('');
  const nexts = (j.next || []).map(id => journeys.find(x => x.id === id)).filter(Boolean);
  const outro = `<section class="jx-chapter" data-step="${n + 1}" id="learned"><div class="container">
    <p class="eyebrow">Journey ${j.number} complete</p><h2>${esc(j.conclusion.heading)}</h2>
    <div class="jx-stop-grid">
      <div class="page-content">${j.conclusion.paragraphs.map(p => `<p>${esc(p)}</p>`).join('')}</div>
      <div><h3>What you learned</h3><ol class="jx-learned">${j.stops.map(s => `<li><span>${esc(s.takeaway)}<a href="${url.entity(s.entity)}">${esc(byId.get(s.entity)?.name || s.entity)} →</a></span></li>`).join('')}</ol></div>
    </div>
    ${ad('inContent')}
    ${nexts.length ? `<h3 style="margin-top:2.5rem">Continue with</h3><div class="journey-list">${nexts.map(journeyCard).join('')}</div>` : ''}
    <div class="jx-nav"><button class="btn" data-go="${n}">← Back</button><button class="btn" data-go="0">Start again</button></div>
  </div></section>`;
  const body = `<div class="jx" data-journey="${j.id}">
  <div class="jx-progress" aria-label="Journey progress"><div class="container"><span class="jx-title">${j.number}. ${esc(j.title)}</span><ol class="jx-steps">${steps.map((t, i) => `<li><button type="button" data-go="${i}" title="${esc(t)}"><span class="lbl">${esc(t)}</span></button></li>`).join('')}</ol></div></div>
  ${intro}${stops}${outro}
</div>`;
  page(url.journey(j.id), shell({ title: j.title, path: url.journey(j.id), description: j.question, body, bodyClass: 'journey-mode single-journey' }));
}

/* ----------------------------------------------------------------- map */
{
  const body = `<div class="map-shell" id="valley">
  <div class="map-canvas" id="map-canvas"></div>
  <div class="map-labels" id="map-labels"></div>
  <div class="map-loading" id="map-loading"><div><div class="spin" lang="ko">山</div><p>Raising the valley…</p></div></div>
  <div class="map-ui">
    <div class="map-title"><p class="eyebrow">Interactive · 3D</p><h1>The Valley of the Unseen</h1><p>Every entry has a place. Drag to turn, scroll to zoom, right-drag to pan. Select a light to meet what lives there.</p></div>
    <section class="map-panel map-routes" aria-label="Journey routes"><h2>Trace a journey</h2><select id="route-select"><option value="">Choose a journey…</option>${journeys.map(j => `<option value="${j.id}">${j.number}. ${esc(j.title)}</option>`).join('')}</select><div class="row"><button class="btn" id="route-walk" disabled>Walk it</button><button class="btn" id="route-reset">Overview</button></div><p class="route-note" id="route-note">The route lights up across the valley; “Walk it” flies you stop to stop.</p></section>
    <section class="map-panel map-layers" aria-label="Layers"><h2>Classes</h2>${[...CLASS_ORDER, "lore"].map(k => `<label><input type="checkbox" data-layer="${k}" checked><span class="dot" style="${cvar(k)}"></span>${esc(cls(k).name)}<span class="count">${entities.filter(e => e.class === k).length}</span></label>`).join('')}
      <div class="map-toggles"><label><input type="checkbox" id="t-spirit" checked>Spirit sight (wisps & dokkaebi fire)</label><label><input type="checkbox" id="t-xray">X-ray: underground &amp; underwater</label><label><input type="checkbox" id="t-labels" checked>Region names</label><label><input type="checkbox" id="t-rotate">Slow orbit</label></div></section>
    <article class="map-panel map-card" id="map-card" aria-live="polite"></article>
    <div class="map-hint">Drag to turn · scroll or +/− to zoom · double-click to centre · right-drag to pan</div>
  </div>
  <noscript><div class="map-fallback container"><p>The 3D valley needs JavaScript and WebGL. Browse the <a href="/archive/">archive</a> instead.</p></div></noscript>
</div>`;
  page('/map/', shell({ title: 'The Valley of the Unseen (3D map)', path: '/map/', description: 'An interactive 3D valley placing every Korean folklore entry in its landscape.', body, bodyClass: 'map-mode', scripts: `<script type="module" src="/js/valley.js?v=${BUILD}"></script>` }));
}

/* ------------------------------------------------------- simple pages */
function simplePage(p, title, eyebrow, lede, html, glyph = '文') {
  const body = `<header class="page-header"><div class="container"><span class="big-glyph" aria-hidden="true">${glyph}</span>${crumbs([[null, title]])}<p class="eyebrow">${eyebrow}</p><h1>${esc(title)}</h1>${lede ? `<p class="lede">${esc(lede)}</p>` : ''}</div></header>
<div class="container site-content has-sidebar"><main class="site-main"><div class="page-content">${html}</div></main>
<aside class="widget-area"><section class="widget"><h2 class="widget-title">Explore</h2><ul><li><a href="/archive/">The archive</a></li><li><a href="/classification/">Classification</a></li><li><a href="/journeys/">Guided journeys</a></li><li><a href="/map/">3D Valley</a></li></ul></section>${ad('sidebar')}</aside></div>`;
  page(p, shell({ title, path: p, description: lede || SITE.description, body, bodyClass: 'page' }));
}
simplePage('/about/', 'About the archive', 'About', 'What this site is, how entries are written, and how to read the illustrations.', `
<h2>What this is</h2><p>The Korean Occult Archive is an illustrated field guide to the supernatural in Korean folk belief, shamanic ritual, Buddhist tradition and modern legend. It is written for curious readers, writers and horror fans who want the real material behind the stories.</p>
<h2>Three kinds of material, kept apart</h2><p><b>Tradition</b> — what oral tellings, ritual practice and published folklore records describe, written in a hedged, encyclopedic voice with sources. <b>Modern legend and media</b> — internet legends, films and dramas, labelled as such. <b>Adaptation notes and original fiction</b> — ideas for storytellers, always boxed and labelled, and one class of wholly invented beings.</p>
<h2>About the illustrations</h2><p>Painted plates are imagined illustrations made for this archive, not historical artworks. Entries without a plate carry a procedurally drawn bujeok-style talisman unique to that entry. Neither should be taken as a traditional depiction.</p>
<h2>Corrections</h2><p>Folklore varies by region, teller and era. If you know a variant or a better source, corrections are welcome.</p>`, '我');
simplePage('/privacy/', 'Privacy policy', 'Legal', '', `
<p><em>Template — review with your own legal requirements before launch.</em></p>
<h2>Information we collect</h2><p>This site does not require accounts and does not ask for personal information. Standard server logs may record IP addresses, browser type and pages visited for security and performance.</p>
<h2>Cookies and advertising</h2><p>Third-party vendors, including Google, may use cookies to serve ads based on a user’s prior visits to this website or other websites. Google’s use of advertising cookies enables it and its partners to serve ads based on visits to this site and/or other sites on the Internet. Users may opt out of personalised advertising by visiting Google’s Ads Settings.</p>
<h2>Analytics</h2><p>If analytics are enabled, they are used in aggregate to understand which entries readers find useful.</p>
<h2>Contact</h2><p>Questions about this policy can be sent to the site owner.</p>`, '私');
{
  const all = entities.flatMap(e => (e.sources || []).map(s => ({ ...s, e })));
  simplePage('/sources/', 'Sources & reading', 'Bibliography', 'The published accounts, encyclopedias and studies behind the entries.', CLASS_ORDER.map(k => {
    const list = all.filter(s => s.e.class === k);
    return list.length ? `<h2>${esc(cls(k).plural)}</h2><ul class="sources-list">${list.map(s => `<li><a href="${url.entity(s.e.id)}">${esc(s.e.name)}</a>: ${s.url ? `<a href="${esc(s.url)}" rel="noopener">${esc(s.title)}</a>` : esc(s.title)}${s.publisher ? ` — ${esc(s.publisher)}` : ''}</li>`).join('')}</ul>` : '';
  }).join(''), '書');
}
/* Journal */
{
  const art = `<p class="dropcap">Two Korean tales make the same ordinary assumption dangerous. If you know the voice, you think you know who is calling.</p>
<h2>Someone you know</h2><p>In the <a href="/entries/changgwi/">Changgwi</a> account, the call comes from a person the next victim may actually know. The tiger has already killed them and put them to work. Knowing the caller gives the listener a reason to follow.</p>
<figure class="plate" style="margin:2rem 0"><div class="plate-inner"><img src="/img/changgwi.webp" alt="Human ghost beside a striped tiger" loading="lazy"></div><figcaption><b>Changgwi</b>The ghost and the predator are two beings in the Changgwi tale.</figcaption></figure>
<h2>A voice without its owner</h2><p>In the modern <a href="/entries/jangsanbeom/">Jangsanbeom</a> legend, the animal can carry a voice without the person it belongs to. The terror comes from how ordinary the call can sound. In both tales the mountain makes it difficult to see who is speaking, and a familiar voice does the work that sight usually would.</p>
<p>Want the full experience? <a href="/journeys/called-off-the-path/">Journey 1 — Called Off the Path</a> walks this route stop by stop.</p>
<h2>Sources</h2><ul class="sources-list"><li><a href="https://folkency.nfm.go.kr/en/topic/detail/10291">Changgwi · National Folk Museum of Korea</a></li><li><a href="https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=ART002335450">Lee So-yun · Study of Urban Horror Stories</a></li></ul>`;
  simplePage('/journal/mountain-voices/', 'Voices in the mountain', 'Journal · Essay', 'Why the most frightening sound in a Korean mountain tale is a familiar one.', art, '聲');
  simplePage('/journal/', 'Journal', 'Essays', 'Longer essays on themes that cut across the archive.', `<div class="journey-list" style="max-width:none"><a class="journey-card" href="/journal/mountain-voices/"><div class="jc-media" style="background-image:url(/img/jangsanbeom.webp)"></div><div class="jc-body"><div class="journey-meta"><span>Essay</span><span>4 min</span></div><h3>Voices in the mountain</h3><p class="q">Why the most frightening sound in a Korean mountain tale is a familiar one.</p><p>Changgwi and Jangsanbeom, two tales a century apart, share the same trap.</p></div></a></div>`, '誌');
}
page('/404.html', shell({ title: 'Not found', path: '/404.html', body: `<header class="page-header"><div class="container"><span class="big-glyph" aria-hidden="true">無</span><p class="eyebrow">404</p><h1>Nothing answers here.</h1><p class="lede">The page you followed has gone quiet. Try the <a href="/archive/">archive</a>.</p></div></header>` }));

/* ---------------------------------------------------- data for the map */
const mapData = entities.map(e => ({ id: e.id, name: e.name, ko: e.ko, class: e.class, color: cls(e.class).color, className: cls(e.class).name, subtype: e.subtype, tagline: e.tagline, summary: e.summary, domain: e.domain, danger: e.danger, img: hasImg(e.id) ? `/img/${e.id}.webp` : null, sprite: SPRITES.has(e.id) ? `/img/sprite-${e.id}.webp?v=${Math.round(fs.statSync(path.join(ROOT, 'static/img', `sprite-${e.id}.webp`)).mtimeMs)}` : null, seal: hasImg(e.id) ? null : sealArt(e) }));
const journeyData = journeys.map(j => ({ id: j.id, number: j.number, title: j.title, stops: j.stops.map(s => s.entity) }));

/* ------------------------------------------------------------- write */
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'static'), OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'img/favicon.svg'), mark.replace('class="mark" ', 'xmlns="http://www.w3.org/2000/svg" '));
{ const vp = path.join(OUT, 'js/valley.js'); fs.writeFileSync(vp, fs.readFileSync(vp, 'utf8').replace("from './valley-data.js'", `from './valley-data.js?v=${BUILD}'`)); }
fs.writeFileSync(path.join(OUT, 'js/valley-data.js'), `export const ENTITIES = ${JSON.stringify(mapData)};\nexport const JOURNEYS = ${JSON.stringify(journeyData)};\n`);
for (const [p, html] of pages) {
  const file = p.endsWith('.html') ? path.join(OUT, p) : path.join(OUT, p, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}
/* Optional sub-path (e.g. GitHub Pages project site): BASE=/repo-name node build.cjs */
const BASE = (process.env.BASE || '').replace(/\/$/, '');
if (BASE) {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? (f.name === 'vendor' ? [] : walk(path.join(d, f.name))) : [path.join(d, f.name)]);
  for (const f of walk(OUT).filter(f => /\.(html|js|css)$/.test(f))) {
    const s = fs.readFileSync(f, 'utf8')
      .replace(/(href=|src=|url\(|from |import\()(["'`]?)\/(?!\/)/g, `$1$2${BASE}/`)
      .replace(/(["'`])\/(img|css|js|vendor|entries|journeys|archive|classes|classification|map|rites)\//g, `$1${BASE}/$2/`);
    fs.writeFileSync(f, s);
  }
}
console.log(`Built ${pages.length} pages · ${entities.length} entities · ${journeys.length} journeys → dist/`);
