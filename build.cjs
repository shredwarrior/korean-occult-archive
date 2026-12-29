#!/usr/bin/env node
/* Koccult: Korean Occult Archive — static site generator.
   Usage: node build.cjs
   Reads content/ (JSON), copies static/, writes plain HTML into dist/.
   Every page is rendered twice: English at /, Korean at /ko/. Korean text comes
   from overlay files in content/ko/ (same shape as the English files, only the
   translated fields) merged over the English content; any field without a
   translation falls back to English. UI strings are written inline as L(en, ko).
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
  author: {
    name: 'Aditya Shukla', ko: '아디티야 슈클라', city: 'Seoul', country: 'KR',
    role: 'Cognitive psychologist, musician and artist', roleKo: '인지심리학자, 음악가, 예술가',
    writes: { name: 'Cognition Today', url: 'https://www.cognitiontoday.com' },
  },
  name: 'Koccult: Korean Occult Archive',
  ko: 'Koccult: 한국의 괴담과 민속',
  short: 'Koccult',
  tagline: 'Ghosts, spirits, demons, and myths from Korean folklore',
  taglineKo: '한국 민속 속 귀신, 정령, 요괴, 그리고 신화',
  url: process.env.SITE_URL || 'https://koccult.toointothis.com', // production origin for canonical/OG/sitemap (SITE_URL env)
  description: 'Ghosts, spirits, demons, and myths from Korean folklore: an illustrated field guide to Korean ghosts, gods, monsters, curses and the rites that answer them.',
  descriptionKo: '한국 민속 속 귀신, 정령, 요괴, 그리고 신화: 한국의 귀신, 신, 요괴, 저주와 그에 맞서는 의례를 담은 그림 도감.',
  contact: 'hello@toointothis.com',
  network: { name: 'Too Into This', url: 'https://toointothis.com' },
  /* Google AdSense: Adi's publisher ID by default (ADSENSE_CLIENT=off builds without it). Once ad units exist, set
     ADSENSE_SLOTS="leaderboard,inContent,sidebar,footer" slot ids. On GitHub these come from repository
     variables (Settings → Secrets and variables → Actions → Variables); locally from the shell.
     ADSENSE_CLIENT alone emits the base loader + ads.txt (enough for site verification / Auto ads);
     slot ids switch the dashed placeholders to live <ins> units. */
  ads: (() => {
    const client = (process.env.ADSENSE_CLIENT || 'ca-pub-3543566244103973').trim();
    const ids = (process.env.ADSENSE_SLOTS || '').split(',').map(x => x.trim());
    const slots = { leaderboard: ids[0] || '', inContent: ids[1] || '', sidebar: ids[2] || '', footer: ids[3] || '' };
    return { client, base: /^ca-pub-\d{10,}$/.test(client), enabled: /^ca-pub-\d{10,}$/.test(client) && ids.some(Boolean), slots };
  })(),
  /* Google Tag Manager container (Koccult). GA4 and any other tags are configured inside GTM, not here.
     Override with GTM_ID=GTM-… at build; GTM_ID=off builds without it. Consent mode is set before GTM loads:
     ads and analytics are granted, except in CONSENT_REGIONS, where both stay denied
     until a consent banner / CMP grants it. The privacy page describes this, so change both together. */
  gtm: (() => { const id = (process.env.GTM_ID || 'GTM-THCX982N').trim(); return /^GTM-[A-Z0-9]{4,}$/.test(id) ? id : ''; })(),
  gsc: (process.env.GSC_VERIFICATION || '').trim(),
};

/* EEA (with the EU regions that have their own ISO code), UK and Switzerland. */
const CONSENT_REGIONS = 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH AX GF GP MQ YT RE MF'.split(' ');

/* -------------------------------------------------------------- languages */
const LANGS = ['en', 'ko'];
let LANG = 'en';
const L = (en, ko) => (LANG === 'ko' && ko != null ? ko : en);
const siteName = () => L(SITE.name, SITE.ko);
const siteDesc = () => L(SITE.description, SITE.descriptionKo);

/* ----------------------------------------------------------------- content */
const readJSON = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const readDir = d => fs.existsSync(C(d)) ? fs.readdirSync(C(d)).filter(f => f.endsWith('.json')).map(f => readJSON(C(path.join(d, f)))) : [];
/* Deep merge of a translation overlay onto English content. Objects merge key by
   key; arrays of objects merge item by item (journey stops, sections); arrays of
   strings and the `facts` table are replaced whole. */
function merge(a, b, key) {
  if (b === undefined || b === null) return a;
  if (key === 'facts') return b;
  if (Array.isArray(a) && Array.isArray(b)) {
    const objs = b.some(x => x && typeof x === 'object' && !Array.isArray(x));
    return objs ? a.map((x, i) => merge(x, b[i])) : b;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) {
    const o = { ...a };
    for (const k of Object.keys(b)) o[k] = merge(a[k], b[k], k);
    return o;
  }
  return b;
}
const overlay = (lang, rel) => { if (lang === 'en') return undefined; const f = C(path.join(lang, rel)); return fs.existsSync(f) ? readJSON(f) : undefined; };

const EN_TAX = readJSON(C('classes.json'));
const EN_ENTITIES = readDir('entities');
const EN_JOURNEYS = readDir('journeys');
const CLASS_ORDER = EN_TAX.order;

let taxonomy, CLASSES, entities, journeys, byId, beings, rites;
function setLang(lang) {
  LANG = lang;
  taxonomy = merge(EN_TAX, overlay(lang, 'classes.json'));
  CLASSES = taxonomy.classes;
  entities = EN_ENTITIES.map(e => ({ ...merge(e, overlay(lang, `entities/${e.id}.json`)), en: e.name }))
    .sort((a, b) => [...CLASS_ORDER, 'lore'].indexOf(a.class) - [...CLASS_ORDER, 'lore'].indexOf(b.class) || a.en.localeCompare(b.en));
  journeys = EN_JOURNEYS.map(j => merge(j, overlay(lang, `journeys/${j.id}.json`))).sort((a, b) => a.number - b.number);
  byId = new Map(entities.map(e => [e.id, e]));
  entities.forEach((e, i) => { e.plate = i + 1; e.related = (e.related || []).filter(id => byId.has(id)); });
  beings = entities.filter(e => e.class !== 'lore');
  rites = entities.filter(e => e.class === 'lore');
}
const journeysFor = id => journeys.filter(j => j.stops.some(s => s.entity === id));
/* The secondary name under a title: hangul on English pages, romanisation on Korean pages. */
const sub = e => L(e.ko, e.en);
const dispL = d => (taxonomy.disposition_labels || {})[d] || d;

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
const secId = (s, k) => L(slug(s.heading), `s${k + 1}`);
const cls = id => CLASSES[id];
const cvar = id => `--c:${cls(id).color}`;
const url = {
  entity: id => `/entries/${id}/`,
  cls: id => id === 'lore' ? '/rites/' : `/classification/${id}/`,
  journey: id => `/journeys/${id}/`
};
function hash(str) { let h = 2166136261; for (const ch of str) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const dangerLabel = n => L(`Danger ${n} of 5`, `위험도 5 중 ${n}`);
const dangerPips = n => `<span class="danger" title="${dangerLabel(n)}" aria-label="${dangerLabel(n)}">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;

const sealArt = e => `<div class="title-card" style="${cvar(e.class)}" aria-hidden="true"><span class="tc-glyph" lang="ko">${esc(cls(e.class).hanja)}</span><span class="tc-ko" lang="ko">${esc(e.ko.split(/[ ·(]/)[0])}</span><span class="tc-note">${L('Plate in preparation', '도판 준비 중')}</span></div>`;
/* The mark: 한 (han — the knot of grievance that keeps the dead from leaving), turned upside down, the way the world of the
   dead mirrors ours. Strokes in writing order; the ring of ㅎ is the one point of cinnabar, a moon. sw: stroke weight
   (heavier when small). The paths carry pathLength so the home hero can draw them. */
const HAN = [['M30 16v7'], ['M17 27h26'], ['M64 12v50'], ['M64 37h12'], ['M24 68v18h56']];
const hanMark = (sw = 6, cls = 'mark', ink = 'currentColor') => `<svg class="${cls}" viewBox="-6 -6 112 112" aria-hidden="true" focusable="false"><g transform="rotate(180 50 50)" fill="none" stroke="${ink}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${HAN.map(([d], i) => `<path d="${d}" pathLength="1" style="--i:${i}"/>`).join('')}<circle class="moon" cx="30" cy="43" r="8" fill="#c8402e" stroke="none"/></g></svg>`;
const mark = hanMark(7);
/* big vertical Hangul beside page titles (replaces the old single hanja glyphs) */
const glyph = t => `<span class="big-glyph" aria-hidden="true" lang="ko">${t}</span>`;

/* -------------------------------------------------------------------- ads */
function ad(kind, cls2 = '') {
  const a = SITE.ads;
  const k = { leaderboard: 'ad-leaderboard', inContent: 'ad-in-content', sidebar: 'ad-sidebar', footer: 'ad-footer' }[kind];
  if (a.enabled && a.slots[kind]) return `<div class="ad-slot is-live ${k} ${cls2}"><ins class="adsbygoogle" style="display:block" data-ad-client="${a.client}" data-ad-slot="${a.slots[kind]}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div>`;
  return `<div class="ad-slot ${k} ${cls2}" data-ad-slot="${kind}" aria-hidden="true">${L('Advertisement', '광고')}</div>`;
}

/* ------------------------------------------------------------------ shell */
/* Links to the other language are written with this marker so the /ko/ link
   rewriting below leaves them alone; it is stripped when the page is written. */
const EN_MARK = '@@EN@@';
function shell({ title, description = siteDesc(), path: p = '/', body, bodyClass = '', head = '', scripts = '', image = '/img/og.jpg' }) {
  const NAV = [['/archive/', L('Bestiary', '도감')], ['/classification/', L('Classification', '분류')], ['/journeys/', L('Journeys', '여정')], ['/map/', L('3D Valley', '3D 계곡')], ['/rites/', L('Rites & Wards', '의례와 액막이')], ['/journal/', L('Journal', '저널')]];
  const full = title ? `${title} · ${siteName()}` : `${siteName()} · ${L(SITE.tagline, SITE.taglineKo)}`;
  const nav = NAV.map(([h, l]) => `<li><a href="${h}"${p.startsWith(h) ? ' aria-current="page"' : ''}>${l}</a></li>`).join('');
  const clsLinks = CLASS_ORDER.map(id => `<li><a href="${url.cls(id)}">${esc(cls(id).plural)}</a></li>`).join('');
  const jLinks = journeys.map(j => `<li><a href="${url.journey(j.id)}">${esc(j.title)}</a></li>`).join('');
  const enHref = `${EN_MARK}${p}`, koHref = `/ko${p}`;
  const toggle = `<a class="lang-toggle" href="${LANG === 'ko' ? enHref : koHref}" hreflang="${LANG === 'ko' ? 'en' : 'ko'}" lang="${LANG === 'ko' ? 'en' : 'ko'}" aria-label="${LANG === 'ko' ? 'Read this page in English' : '이 페이지를 한국어로 보기'}"><span class="${LANG === 'en' ? 'is-on' : ''}">EN</span><span class="${LANG === 'ko' ? 'is-on' : ''}" lang="ko">한국어</span></a>`;
  const self = LANG === 'ko' ? `/ko${p}` : p;
  return `<!doctype html>
<html lang="${LANG}" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${SITE.gtm ? `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('consent','default',{ad_storage:'granted',ad_user_data:'granted',ad_personalization:'granted',analytics_storage:'granted'});gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',region:${JSON.stringify(CONSENT_REGIONS)},wait_for_update:500});</script>
<!-- Google Tag Manager -->
<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${SITE.gtm}');</script>
<!-- End Google Tag Manager -->` : '<!-- Google Tag Manager: off (GTM_ID unset) -->'}
<title>${esc(full)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE.url}${self}">
<link rel="alternate" hreflang="en" href="${SITE.url}${p}"><link rel="alternate" hreflang="ko" href="${SITE.url}/ko${p}"><link rel="alternate" hreflang="x-default" href="${SITE.url}${p}">
<meta property="og:title" content="${esc(full)}"><meta property="og:description" content="${esc(description)}"><meta property="og:type" content="website"><meta property="og:site_name" content="${SITE.short}"><meta property="og:locale" content="${L('en_US', 'ko_KR')}"><meta property="og:image" content="${SITE.url}${image}"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0d1210">
<link rel="icon" href="/img/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="apple-touch-icon" href="/img/icons/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest">
<meta name="author" content="${SITE.author.name}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hahmlet:wght@200;300;400;500&family=Inter:wght@400;500&display=swap">
<link rel="stylesheet" href="/css/site.css?v=${BUILD}">
<!-- Search Console: placeholder (verify toointothis.com as a Domain property via DNS, or set GSC_VERIFICATION=… at build) -->${SITE.gsc ? `<meta name="google-site-verification" content="${esc(SITE.gsc)}">` : ''}
${SITE.ads.base ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${SITE.ads.client}" crossorigin="anonymous"></script>` : '<!-- AdSense base code: placeholder (set ADSENSE_CLIENT=ca-pub-… at build) -->'}
<!-- Google Analytics 4: loaded through Google Tag Manager -->
<script>document.documentElement.classList.replace('no-js','js')</script>
${head}
</head>
<body class="${bodyClass}">
${SITE.gtm ? `<!-- Google Tag Manager (noscript) -->
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${SITE.gtm}"
height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
<!-- End Google Tag Manager (noscript) -->` : ''}
<a class="skip-link" href="#primary">${L('Skip to content', '본문으로 건너뛰기')}</a>
<header class="site-header" id="masthead">
  <div class="container">
    <a class="site-branding" href="/" rel="home">${mark}<span class="site-title">${SITE.short}<small>${L('Korean Occult Archive', '한국 오컬트 아카이브')}</small></span></a>
    ${toggle}
    <button class="menu-toggle" aria-controls="site-navigation" aria-expanded="false">${L('Menu', '메뉴')}</button>
    <nav class="main-navigation" id="site-navigation" aria-label="${L('Primary', '주 메뉴')}"><ul>${nav}</ul></nav>
  </div>
</header>
<div id="primary">
${body}
</div>
<footer class="site-footer" id="colophon">
  <div class="container">
    <div class="footer-widgets">
      <section><h2>${siteName()}</h2><p>${esc(siteDesc())} ${L('Entries separate what the traditions record from modern legend and from this archive’s own fiction.', '각 항목은 전통이 기록한 내용과 현대의 전설, 그리고 이 아카이브의 창작을 구분해 적습니다.')}</p></section>
      <section><h2>${L('Classes', '분류')}</h2><ul>${clsLinks}</ul></section>
      <section><h2>${L('Journeys', '여정')}</h2><ul>${jLinks}</ul></section>
      <section><h2>${L('Site', '사이트')}</h2><ul><li><a href="/archive/">${L('Full archive', '전체 아카이브')}</a></li><li><a href="/map/">${L('3D Valley', '3D 계곡')}</a></li><li><a href="/sources/">${L('Sources', '출처')}</a></li><li><a href="/about/">${L('About', '소개')}</a></li><li><a href="/privacy/">${L('Privacy policy', '개인정보 처리방침')}</a></li><li><a href="/terms/">${L('Terms of service', '이용약관')}</a></li></ul></section>
    </div>
    <div class="site-info"><span>© ${new Date().getFullYear()} ${SITE.short} · ${L('Made by <a href="/about/#author">Aditya Shukla (Adi)</a>, Seoul', '만든 사람 <a href="/about/#author">아디티야 슈클라(Adi)</a>, 서울')} · ${L(`Part of <a href="${SITE.network.url}">${SITE.network.name}</a>`, `<a href="${SITE.network.url}">${SITE.network.name}</a>의 일부`)} · ${L('Illustrations are imagined plates made with AI assistance under the creator’s direction, not historical artworks.', '삽화는 창작자의 방향 설정에 따라 AI의 도움으로 제작한 상상의 도판이며 역사적 미술품이 아닙니다.')}</span><nav class="footer-links" aria-label="${L('Legal', '법적 고지')}"><a href="/privacy/">${L('Privacy', '개인정보 처리방침')}</a> · <a href="/terms/">${L('Terms', '이용약관')}</a> · <a href="/about/">${L('About', '소개')}</a></nav></div>
  </div>
</footer>
<script src="/js/site.js?v=${BUILD}" defer></script>
${scripts}
</body>
</html>`;
}
const crumbs = items => `<nav class="breadcrumbs" aria-label="${L('Breadcrumb', '이동 경로')}"><ol><li><a href="/">${L('Home', '홈')}</a></li>${items.map(([h, l]) => h ? `<li><a href="${h}">${esc(l)}</a></li>` : `<li aria-current="page">${esc(l)}</li>`).join('')}</ol></nav>`;

/* ------------------------------------------------------------- components */
function card(e) {
  const c = cls(e.class);
  const media = hasImg(e.id) ? `<img src="/img/${e.id}.webp" alt="" loading="lazy">` : sealArt(e);
  const en = EN_ENTITIES.find(x => x.id === e.id);
  const search = [e.name, e.en, e.ko, e.hanja, e.subtype, e.tagline, e.summary, c.plural, ...(e.motifs || []), e.domain, ...(LANG === 'ko' ? [en.subtype, ...(en.motifs || [])] : [])].join(' ').toLowerCase();
  return `<article class="card" style="${cvar(e.class)}" data-class="${e.class}" data-domain="${e.domain}" data-disposition="${esc(e.disposition)}" data-search="${esc(search)}">
<div class="card-media">${media}</div>
<div class="card-body"><a class="class-tag" href="${url.cls(e.class)}" style="${cvar(e.class)};position:relative;z-index:1">${esc(c.plural)}</a>
<h3><a href="${url.entity(e.id)}">${esc(e.name)}</a></h3><span class="ko" lang="${L('ko', 'en')}">${esc(sub(e))}</span>
<p>${esc(e.summary)}</p>
<div class="meta"><span>${esc(e.subtype)}</span>${e.danger ? dangerPips(e.danger) : `<span>${L('Ward / rite', '액막이 / 의례')}</span>`}</div></div></article>`;
}
function plate(e, { big = false } = {}) {
  const caption = esc(e.caption || L(`An imagined plate of ${e.name}.`, `${e.name}을(를) 상상해 그린 도판.`));
  if (hasImg(e.id)) return `<figure class="plate"><div class="plate-inner"><img src="/img/${e.id}.webp" alt="${caption}" ${big ? '' : 'loading="lazy"'}></div><span class="seal-stamp" aria-hidden="true" lang="ko">${esc([...e.ko][0])}</span><figcaption><b>${L('Plate', '도판')} ${roman(e.plate)}</b>${caption}</figcaption></figure>`;
  return `<figure class="plate is-seal" style="${cvar(e.class)}"><div class="plate-inner">${sealArt(e)}</div><figcaption><b>${L('Plate', '도판')} ${roman(e.plate)}</b>${L('Illustration in preparation.', '삽화 준비 중.')}</figcaption></figure>`;
}
function journeyCard(j) {
  const imgId = j.stops.map(s => s.entity).find(hasImg);
  return `<a class="journey-card" href="${url.journey(j.id)}"><div class="jc-media" style="background-image:url(/img/${imgId || 'hero'}.webp)"><span class="jc-num">${j.number}</span></div><div class="jc-body"><div class="journey-meta"><span>${L(`Journey ${j.number}`, `여정 ${j.number}`)}</span><span>${L(`${j.stops.length} stops`, `${j.stops.length}개 정거장`)}</span><span>${esc(j.duration)}</span></div><h3>${esc(j.title)}</h3><p class="q">${esc(j.question)}</p><p>${esc(j.summary)}</p><div class="stops-mini">${j.stops.map(s => `<span>${esc(byId.get(s.entity)?.name || s.entity)}</span>`).join('')}</div></div></a>`;
}

/* ================================================================ PAGES */
let pages = [];
const page = (p, html) => pages.push([p, html]);

function renderPages() {
/* ---------------------------------------------------------------- home */
{
  const featured = ['changgwi', 'gumiho', 'bulgasari', 'arang', 'dokkaebi', 'sansin'].filter(id => byId.has(id)).map(id => byId.get(id));
  const counts = Object.fromEntries(CLASS_ORDER.map(k => [k, entities.filter(e => e.class === k).length]));
  const body = `
<section class="hero">
  <div class="hero-media" role="img" aria-label="${L('A mountain shrine on a cliff under a crescent moon', '초승달 아래 절벽 위의 산신당')}"></div><div class="hero-mist"></div>
  <div class="container hero-inner">
    ${hanMark(2.4, 'hero-mark')}
    <p class="hero-network"><a href="${SITE.network.url}">${L('A Too Into This archive', 'Too Into This 아카이브')}</a></p>
    <p class="hero-tagline">${L(SITE.tagline, SITE.taglineKo)}</p>
    <h1>${L('Every voice in the mountain belongs to someone.', '산에서 들리는 모든 목소리에는 주인이 있다.')}</h1>
    <p class="hero-echo" lang="${L('ko', 'en')}">${L('산에서 들리는 모든 목소리에는 주인이 있다', 'Every voice in the mountain belongs to someone')}</p>
    <p class="lede">${L('A field guide to the things Korean tradition feared: the vengeful dead, man-eating demons, shapeshifters, reapers with your name on a list, curses sealed in jars — and what the old records say they did to people.', '한국의 전통이 두려워한 것들의 도감. 원한을 품은 죽은 이, 사람을 잡아먹는 악귀, 둔갑하는 요괴, 당신의 이름이 적힌 명부를 든 저승사자, 항아리에 봉인된 저주 — 그리고 옛 기록이 전하는, 그들이 사람에게 한 일.')}</p>
    <div class="hero-actions"><a class="btn btn-primary" href="/archive/">${L('Open the archive', '아카이브 열기')}</a><a class="btn" href="/journeys/called-off-the-path/">${L('Begin a guided journey', '안내 여정 시작하기')}</a></div>
    <p class="content-notice">${L('For readers 16 and over. Contains folklore horror themes, but nothing graphic.', '만 16세 이상 독자를 위한 내용입니다. 민속 공포 테마가 포함되어 있지만 잔혹한 묘사는 없습니다.')}</p>
  </div>
  <p class="hero-vertical" lang="ko" aria-hidden="true">보이지 않는 것들의 기록</p>
</section>
<div class="container ad-band">${ad('leaderboard')}</div>
<section class="band"><div class="container">
  <div class="section-head"><div><p class="eyebrow">${L('Four ways in', '네 개의 입구')}</p><h2>${L('Choose how you want to explore', '탐험할 방법을 고르세요')}</h2></div><p>${L('Read entries like an encyclopedia, learn the system behind them, walk a narrated route, or wander the valley in 3D.', '백과사전처럼 항목을 읽거나, 그 뒤의 체계를 배우거나, 해설이 있는 길을 걷거나, 3D 계곡을 거닐어 보세요.')}</p></div>
  <div class="doors">
    <a class="door" href="/archive/"><span class="num">01 · ${L('Archive', '아카이브')}</span><h3>${L('The Bestiary', '도감')}</h3><p>${L(`${beings.length} entries — vengeful dead, demons, monsters, reapers, curses and cosmic horrors — each with signs, wards, variants and sources.`, `${beings.length}개 항목 — 원귀, 악귀, 요괴, 저승사자, 저주, 하늘의 괴이 — 각각의 징조, 액막이, 이본과 출처.`)}</p><span class="go">${L('Browse entries →', '항목 둘러보기 →')}</span></a>
    <a class="door" href="/classification/"><span class="num">02 · ${L('Classification', '분류')}</span><h3>${L('How the unseen is sorted', '보이지 않는 것을 나누는 법')}</h3><p>${L('Seven classes, from the wronged dead to impersonal sal, charted by origin, temperament and domain.', '억울하게 죽은 이부터 실체 없는 살까지, 기원·성향·영역으로 정리한 일곱 분류.')}</p><span class="go">${L('Learn the system →', '체계 알아보기 →')}</span></a>
    <a class="door" href="/journeys/"><span class="num">03 · ${L('Journeys', '여정')}</span><h3>${L('Guided journeys', '안내 여정')}</h3><p>${L('Narrated routes that put you in a scene, then show you what the tradition really records.', '당신을 한 장면 속에 세운 뒤, 전통이 실제로 기록한 내용을 보여 주는 해설 여정.')}</p><span class="go">${L('Choose a journey →', '여정 고르기 →')}</span></a>
    <a class="door" href="/map/"><span class="num">04 · ${L('3D Valley', '3D 계곡')}</span><h3>${L('The Valley of the Unseen', '보이지 않는 것들의 계곡')}</h3><p>${L('A night-time valley where every entry has a place — mountain shrine, river pavilion, village forge, the road out.', '모든 항목이 자리를 가진 밤의 계곡 — 산신당, 강가의 누각, 마을 대장간, 떠나는 길.')}</p><span class="go">${L('Enter the valley →', '계곡으로 들어가기 →')}</span></a>
  </div>
</div></section>
<section class="band alt"><div class="container">
  <div class="section-head"><div><p class="eyebrow">${L('From the archive', '아카이브에서')}</p><h2>${L('Six to start with', '처음 읽기 좋은 여섯')}</h2></div><a class="btn" href="/archive/">${L(`All ${beings.length} entries →`, `전체 ${beings.length}개 항목 →`)}</a></div>
  <div class="cards cols-3">${featured.map(card).join('')}</div>
</div></section>
<section class="band"><div class="container">
  <div class="section-head"><div><p class="eyebrow">${L('Classification', '분류')}</p><h2>${L('Seven kinds of the unseen', '보이지 않는 것의 일곱 갈래')}</h2></div><p>${L('Korean tradition rarely deals in “demons”. Most danger comes from the human dead, offended gods, or forces released by a careless act.', '한국의 전통에는 ‘악마’가 드뭅니다. 위험은 대개 사람의 죽은 넋, 노한 신, 혹은 부주의한 행동으로 풀려난 힘에서 옵니다.')}</p></div>
  <div class="chips">${CLASS_ORDER.map(k => `<a class="chip" href="${url.cls(k)}" style="${cvar(k)}"><span class="dot"></span>${esc(cls(k).plural)} <span class="muted">${counts[k]}</span></a>`).join('')}</div>
  <p style="margin-top:1.5rem"><a href="/classification/">${L('Read the classification guide →', '분류 안내 읽기 →')}</a></p>
</div></section>
<section class="band alt"><div class="container">
  <a class="map-teaser" href="/map/">
    <span class="mt-dots" aria-hidden="true">${[['18%', '30%', 'reapers'], ['42%', '22%', 'yogoe'], ['63%', '40%', 'gwisin'], ['78%', '28%', 'akgwi'], ['30%', '48%', 'cosmic']].map(([l, t, k]) => `<i style="left:${l};top:${t};${cvar(k)}"></i>`).join('')}</span>
    <div class="mt-body"><p class="eyebrow">${L('Interactive · 3D', '인터랙티브 · 3D')}</p><h2>${L('The Valley of the Unseen', '보이지 않는 것들의 계곡')}</h2><p class="lede">${L('Turn a moonlit valley, switch on spirit sight, and trace a journey’s route from the mountain shrine down to the western sea.', '달빛 비치는 계곡을 돌려 보고, 영안(靈眼)을 켜고, 산신당에서 서해까지 이어지는 여정의 길을 따라가 보세요.')}</p><span class="btn btn-primary">${L('Enter the valley', '계곡으로 들어가기')}</span></div>
  </a>
</div></section>
<section class="band"><div class="container">
  <div class="section-head"><div><p class="eyebrow">${L('Guided journeys', '안내 여정')}</p><h2>${L('Walk a route through the tradition', '전통 속의 길을 걷다')}</h2></div><p>${L('Each journey poses one question, stages a short scene at every stop, then separates the story from the documented record.', '각 여정은 하나의 질문을 던지고, 정거장마다 짧은 장면을 펼친 뒤, 이야기와 기록된 사실을 나누어 보여 줍니다.')}</p></div>
  <div class="journey-list">${journeys.map(journeyCard).join('')}</div>
</div></section>`;
  const A = SITE.author, home = `${SITE.url}${LANG === 'ko' ? '/ko' : ''}/`;
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebSite', '@id': `${home}#site`, url: home, name: siteName(), alternateName: [SITE.short, L(SITE.ko, SITE.name)], description: siteDesc(), inLanguage: L('en', 'ko'), isPartOf: { '@type': 'WebSite', name: SITE.network.name, url: SITE.network.url }, author: { '@id': `${SITE.url}/#author` }, publisher: { '@id': `${SITE.url}/#author` } },
    { '@type': 'Person', '@id': `${SITE.url}/#author`, name: A.name, alternateName: A.ko, jobTitle: L(A.role, A.roleKo), url: `${SITE.url}/about/#author`,
      address: { '@type': 'PostalAddress', addressLocality: A.city, addressCountry: A.country },
      sameAs: [A.writes.url],
      email: `mailto:${SITE.contact}`, knowsAbout: ['Cognitive psychology', 'Korean folklore', 'Experimental music'] },
  ] };
  const homeDesc = L(`${SITE.tagline}: an illustrated bilingual field guide with ${beings.length} entries, guided journeys and a 3D valley map.`, `${SITE.taglineKo}. ${beings.length}개 항목, 안내형 여정, 3D 골짜기 지도를 갖춘 영한 그림 도감.`);
  page('/', shell({ path: '/', description: homeDesc, body, bodyClass: 'home', head: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\u003c')}</script>` }));
}

/* ------------------------------------------------------------- archive */
{
  const dom = taxonomy.axes.domain;
  const body = `
<header class="page-header"><div class="container">${glyph(L('도감', '도감'))}${crumbs([[null, L('Archive', '아카이브')]])}<p class="eyebrow">${L('The Bestiary', '도감')}</p><h1>${L('The Archive', '아카이브')}</h1><p class="lede">${L('Every entry, filterable by class, domain and temperament. Search names in English or Korean, or by motif — try “tiger”, “water”, “han”, “불”.', '모든 항목을 분류·영역·성향으로 걸러 볼 수 있습니다. 한글이나 영어 이름, 혹은 모티프로 검색해 보세요 — “호랑이”, “물”, “한”, “불”.')}</p></div></header>
<div class="container site-content">
<main class="site-main">
  <form class="filter-bar" role="search" onsubmit="return false">
    <div class="search-field"><label class="screen-reader-text" for="q">${L('Search the archive', '아카이브 검색')}</label><input id="q" type="search" placeholder="${L('Search names, motifs, Korean…', '이름, 모티프, 영어 이름 검색…')}" autocomplete="off"></div>
    <div class="filter-row" data-filter="class"><span class="label">${L('Class', '분류')}</span><button type="button" class="chip" aria-pressed="true" data-value="">${L('All', '전체')}</button>${CLASS_ORDER.map(k => `<button type="button" class="chip" aria-pressed="false" data-value="${k}" style="${cvar(k)}"><span class="dot"></span>${esc(cls(k).name)}</button>`).join('')}</div>
    <div class="filter-row" data-filter="domain"><span class="label">${L('Domain', '영역')}</span><button type="button" class="chip" aria-pressed="true" data-value="">${L('Anywhere', '어디든')}</button>${Object.entries(dom).map(([k, v]) => `<button type="button" class="chip" aria-pressed="false" data-value="${k}">${esc(v)}</button>`).join('')}</div>
    <div class="filter-row" data-filter="disposition"><span class="label">${L('Temperament', '성향')}</span><button type="button" class="chip" aria-pressed="true" data-value="">${L('Any', '모두')}</button>${taxonomy.axes.disposition.map(v => `<button type="button" class="chip" aria-pressed="false" data-value="${v}">${esc(dispL(v))}</button>`).join('')}</div>
  </form>
  <p class="result-count" id="result-count" aria-live="polite">${L(`${beings.length} entries`, `${beings.length}개 항목`)}</p>
  <div class="cards" id="archive-cards">${beings.map(card).join('')}</div>
  <p id="no-results" hidden>${L('No entries match. Clear a filter or try a different word.', '일치하는 항목이 없습니다. 필터를 해제하거나 다른 단어로 검색해 보세요.')}</p>
  ${ad('inContent')}
</main>
</div>`;
  page('/archive/', shell({ title: L('Archive', '아카이브'), path: '/archive/', description: L(`Browse ${beings.length} Korean terrors: vengeful dead, demons, monsters, reapers, curses and cosmic horrors.`, `한국의 공포 ${beings.length}가지를 둘러보세요: 원귀, 악귀, 요괴, 저승사자, 저주, 하늘의 괴이.`), body, bodyClass: 'archive' }));
}

/* -------------------------------------------------------------- entity */
for (const e of entities) {
  const c = cls(e.class);
  const sib = entities.filter(x => x.class === e.class);
  const i = sib.indexOf(e);
  const prev = sib[i - 1], next = sib[i + 1];
  const facts = Object.entries(e.facts || {});
  const axisLabel = Object.fromEntries(taxonomy.axes.origin);
  const toc = (e.sections || []).map((s, k) => `<li><a href="#${secId(s, k)}">${esc(s.heading)}</a></li>`).join('');
  const sections = (e.sections || []).map((s, k) => `<section id="${secId(s, k)}"><h2><span class="n">${String(k + 1).padStart(2, '0')}</span>${esc(s.heading)}</h2>${s.paragraphs.map(p => `<p>${esc(p)}</p>`).join('')}</section>${k === 1 ? ad('inContent') : ''}`).join('');
  const js = journeysFor(e.id);
  const practice = ['lore', 'sorcery'].includes(e.class);
  const signsTitle = practice ? L('Elements & signs', '요소와 징조') : L('Signs in the tellings', '이야기 속의 징조');
  const respTitle = practice ? L('How it is worked & countered', '행하는 법과 막는 법') : L('What people do', '사람들이 하는 일');
  const body = `
<div class="container site-content has-sidebar">
<main class="site-main">
<article class="entry type-entity class-${e.class}" style="${cvar(e.class)}">
  <header class="entry-header">
    ${crumbs([[e.class === 'lore' ? '/rites/' : '/archive/', e.class === 'lore' ? L('Rites & Wards', '의례와 액막이') : L('Bestiary', '도감')], [url.cls(e.class), c.plural], [null, e.name]])}
    <a class="class-tag" href="${url.cls(e.class)}" style="${cvar(e.class)}">${esc(c.plural)} · ${esc(e.subtype)}</a>
    <h1 class="entry-title">${esc(e.name)}<span class="ko" lang="${L('ko', 'en')}">${esc(sub(e))}${LANG === 'ko' && e.ko !== e.name ? ` <span lang="ko">· ${esc(e.ko)}</span>` : ''}${e.hanja ? `<span class="hanja">${esc(e.hanja)}</span>` : ''}</span></h1>
    <p class="entry-tagline">${esc(e.tagline)}</p>
    <p class="lede">${esc(e.definition)}</p>
  </header>
  ${e.nightmare?.length ? `<aside class="nightmare" style="${cvar(e.class)}"><span class="tag">${L('Encounter · dramatised', '조우 · 각색')}</span>${e.nightmare.map(p => `<p>${esc(p)}</p>`).join('')}</aside>` : ''}
  <div class="entry-content">
    ${toc ? `<nav class="toc" aria-label="${L('Contents', '목차')}"><b>${L('Contents', '목차')}</b><ol>${toc}</ol></nav>` : ''}
    ${sections}
    <div class="two-up">
      ${e.signs?.length ? `<div class="callout" style="${cvar(e.class)}"><h3>${signsTitle}</h3><ul>${e.signs.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>` : ''}
      ${e.responses?.length ? `<div class="callout" style="--c:var(--c-rites)"><h3>${respTitle}</h3><ul>${e.responses.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>` : ''}
    </div>
    ${e.archive_note ? `<aside class="note-fiction"><strong>${L('Adaptation notes — not tradition', '각색 노트 — 전통이 아님')}</strong>${esc(e.archive_note)}</aside>` : ''}
  </div>
  <footer class="entry-footer">
    ${e.related.length ? `<h2>${L('Related entries', '관련 항목')}</h2><div class="cards">${e.related.map(id => card(byId.get(id))).join('')}</div>` : ''}
    ${e.sources?.length ? `<h2 style="margin-top:2.5rem">${L('Sources & further reading', '출처와 더 읽을거리')}</h2><ol class="sources-list">${e.sources.map(s => `<li>${s.url ? `<a href="${esc(s.url)}" rel="noopener">${esc(s.title)}</a>` : esc(s.title)}${s.publisher ? ` — ${esc(s.publisher)}` : ''}</li>`).join('')}</ol>` : ''}
    <nav class="post-navigation" aria-label="${L(`More in ${esc(c.plural)}`, `${esc(c.plural)} 더 보기`)}">${prev ? `<a class="prev" href="${url.entity(prev.id)}"><span>${L('← Previous in class', '← 같은 분류의 이전 항목')}</span><b>${esc(prev.name)}</b></a>` : ''}${next ? `<a class="next" href="${url.entity(next.id)}"><span>${L('Next in class →', '같은 분류의 다음 항목 →')}</span><b>${esc(next.name)}</b></a>` : ''}</nav>
  </footer>
</article>
</main>
<aside class="widget-area" aria-label="${L('Entry details', '항목 정보')}">
  ${plate(e, { big: true })}
  <section class="infobox" style="${cvar(e.class)}">
    <div class="infobox-head"><div class="name">${esc(e.name)}</div><div class="ko" lang="ko">${esc(LANG === 'ko' ? e.en : e.ko)} ${esc(e.hanja || '')}</div></div>
    <dl>
      <dt>${L('Class', '분류')}</dt><dd><a href="${url.cls(e.class)}">${esc(c.name)}</a></dd>
      <dt>${L('Type', '유형')}</dt><dd>${esc(e.subtype)}</dd>
      <dt>${L('Source', '전승')}</dt><dd>${esc(e.tradition)}</dd>
      <dt>${L('Origin', '기원')}</dt><dd>${esc(axisLabel[e.origin_axis] || e.origin_axis)}</dd>
      <dt>${L('Temper', '성향')}</dt><dd>${esc(dispL(e.disposition))}</dd>
      <dt>${L('Domain', '영역')}</dt><dd>${esc(taxonomy.axes.domain[e.domain] || e.domain)}</dd>
      ${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}
      <dt>${L('Danger', '위험도')}</dt><dd><div class="meter" aria-label="${dangerLabel(e.danger)}">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= e.danger ? 'on' : ''}"></i>`).join('')}</div></dd>
    </dl>
    ${e.motifs?.length ? `<div class="chips">${e.motifs.map(m => `<a class="chip" href="/archive/?q=${encodeURIComponent(m)}">${esc(m)}</a>`).join('')}</div>` : ''}
  </section>
  ${js.length ? `<section class="widget"><h2 class="widget-title">${L('Appears in journeys', '등장하는 여정')}</h2><ul>${js.map(j => `<li><a href="${url.journey(j.id)}">${j.number}. ${esc(j.title)}</a></li>`).join('')}</ul></section>` : ''}
  <section class="widget"><h2 class="widget-title">${L('Find it in the valley', '계곡에서 찾기')}</h2><p style="margin:0 0 .8rem;font-size:.92rem;color:var(--ink-2)">${L(`See where ${esc(e.name)} sits in the 3D Valley of the Unseen.`, `3D ‘보이지 않는 것들의 계곡’에서 ${esc(e.name)}의 자리를 확인하세요.`)}</p><a class="btn" href="/map/#${e.id}">${L('Show on the map →', '지도에서 보기 →')}</a></section>
  ${ad('sidebar')}
</aside>
</div>`;
  page(url.entity(e.id), shell({ title: `${e.name} (${sub(e)})`, path: url.entity(e.id), description: e.definition, body, bodyClass: 'single single-entity', image: hasImg(e.id) ? `/img/${e.id}.webp` : '/img/hero.webp' }));
}

/* ------------------------------------------------------- classification */
{
  const dom = taxonomy.axes.domain;
  const matrix = `<div class="table-wrap"><table class="data-table matrix"><thead><tr><th>${L('Domain', '영역')}</th>${CLASS_ORDER.map(k => `<th><span class="dot" style="${cvar(k)}"></span> ${esc(cls(k).name)}</th>`).join('')}</tr></thead><tbody>${Object.entries(dom).map(([dk, dl]) => `<tr><th scope="row" style="position:static">${esc(dl)}</th>${CLASS_ORDER.map(k => `<td>${beings.filter(e => e.domain === dk && e.class === k).map(e => `<a href="${url.entity(e.id)}">${esc(e.name)}</a>`).join('')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const axisLabel = Object.fromEntries(taxonomy.axes.origin);
  const heads = L(['Name', 'Korean', 'Class', 'Origin', 'Temperament', 'Danger', 'Domain', 'Source'], ['이름', '로마자', '분류', '기원', '성향', '위험도', '영역', '전승']);
  const table = `<div class="table-wrap"><table class="data-table" data-sortable><thead><tr>${heads.map((h, i) => `<th scope="col"${i === 0 ? ' aria-sort="ascending"' : ''}><button type="button">${h}</button></th>`).join('')}</tr></thead><tbody>${beings.slice().sort((a, b) => a.name.localeCompare(b.name, LANG)).map(e => `<tr><td><a href="${url.entity(e.id)}">${esc(e.name)}</a></td><td lang="${L('ko', 'en')}">${esc(sub(e))}</td><td data-v="${CLASS_ORDER.indexOf(e.class)}"><span class="dot" style="${cvar(e.class)}"></span> ${esc(cls(e.class).name)}</td><td>${esc(axisLabel[e.origin_axis] || '')}</td><td data-v="${taxonomy.axes.disposition.indexOf(e.disposition)}">${esc(dispL(e.disposition))}</td><td data-v="${e.danger}">${e.danger ? dangerPips(e.danger) : '—'}</td><td>${esc(dom[e.domain] || '')}</td><td>${esc(e.tradition)}</td></tr>`).join('')}</tbody></table></div>`;
  const body = `
<header class="page-header"><div class="container">${glyph('분류')}${crumbs([[null, L('Classification', '분류')]])}<p class="eyebrow">${L('Field guide', '현장 안내서')}</p><h1>${L('How Korean tradition sorts the unseen', '한국의 전통은 보이지 않는 것을 어떻게 나누는가')}</h1><p class="lede">${L('Western bestiaries divide the supernatural into angels and demons. Korean folk belief asks different questions: was it once human? Who or what does it guard? What was disturbed, and what does it want? These seven classes are this archive’s answer.', '서양의 괴물 도감은 초자연을 천사와 악마로 나눕니다. 한국의 민간신앙은 다른 질문을 던집니다. 한때 사람이었는가? 누구를, 무엇을 지키는가? 무엇이 건드려졌고, 그것은 무엇을 원하는가? 이 일곱 분류가 이 아카이브의 대답입니다.')}</p></div></header>
<div class="container site-content has-sidebar">
<main class="site-main">
  <section>
    <h2>${L('Three questions that decide a class', '분류를 정하는 세 가지 질문')}</h2>
    <div class="tree">
      ${L(`<div><h4>1 · Where did it come from?</h4><p>The human dead become <b>gwisin</b>. Gods and the deified become <b>sin</b>. Animals, made things and beasts are <b>yogoe</b>. Beings imported through Buddhism form the <b>demons</b> lens.</p></div>
      <div><h4>2 · Is it a being at all?</h4><p>Some dangers have no face: a sal attached to a date, the misfortune of disturbed ground, a curse sealed in a jar. These are <b>forces</b>.</p></div>
      <div><h4>3 · Is it something people do?</h4><p>Ropes, talismans and gut ceremonies are the human side of every encounter. They are <b>rites</b>. Inventions for this site are kept apart as <b>fiction</b>.</p></div>`,
      `<div><h4>1 · 어디에서 왔는가?</h4><p>사람의 죽은 넋은 <b>귀신</b>이 됩니다. 신과 신격화된 존재는 <b>신</b>입니다. 동물, 만들어진 물건, 짐승은 <b>요괴</b>입니다. 불교를 통해 들어온 존재들은 <b>악귀</b>의 관점으로 봅니다.</p></div>
      <div><h4>2 · 애초에 존재인가?</h4><p>어떤 위험에는 얼굴이 없습니다. 날짜에 붙은 살, 건드린 땅의 동티, 항아리에 봉인된 저주. 이것들은 <b>힘</b>입니다.</p></div>
      <div><h4>3 · 사람이 하는 일인가?</h4><p>금줄, 부적, 굿은 모든 조우의 인간 쪽 얼굴입니다. 이것들은 <b>의례</b>입니다. 이 사이트를 위해 지어낸 것은 <b>창작</b>으로 따로 둡니다.</p></div>`)}
    </div>
  </section>
  ${ad('inContent')}
  <section style="margin-top:3rem">
    <h2>${L('The seven classes', '일곱 분류')}</h2>
    <div class="class-grid">${CLASS_ORDER.map(k => { const c = cls(k); const m = entities.filter(e => e.class === k); return `<article class="class-card" style="${cvar(k)}"><span class="glyph" lang="ko" aria-hidden="true">${c.hanja}</span><span class="ko" lang="ko">${esc(c.ko)}</span><h3><a href="${url.cls(k)}">${esc(c.name)}</a></h3><div class="muted" style="font-size:.9rem">${esc(c.plural)}</div><p>${esc(c.lede)}</p><ul class="traits">${c.traits.map(t => `<li>${esc(t)}</li>`).join('')}</ul><div class="members">${m.map(e => `<a href="${url.entity(e.id)}">${esc(e.name)}</a>`).join('')}</div></article>`; }).join('')}</div>
  </section>
  <section style="margin-top:3.5rem">
    <h2>${L('Origin × temperament', '기원 × 성향')}</h2>
    <p class="muted">${L('Each dot is an entry. Read across to see how the same origin can produce guardians and predators alike; read down to see where the truly malevolent beings come from. Select a dot to open the entry.', '점 하나가 항목 하나입니다. 가로로 읽으면 같은 기원에서 수호자와 포식자가 함께 나오는 것을, 세로로 읽으면 진정 악한 존재들이 어디에서 오는지를 볼 수 있습니다. 점을 누르면 항목이 열립니다.')}</p>
    <div class="chart-wrap">${scatter()}<div class="legend">${CLASS_ORDER.map(k => `<span><i class="dot" style="${cvar(k)}"></i>${esc(cls(k).name)}</span>`).join('')}</div></div>
  </section>
  <section style="margin-top:3.5rem">
    <h2>${L('Where they are found', '어디에서 만나는가')}</h2>
    <p class="muted">${L('Korean belief maps the supernatural onto ordinary places: the ridge above the village, the river crossing, the beam of the house, the gate after a birth.', '한국의 믿음은 초자연을 일상의 장소에 겹쳐 놓습니다. 마을 위의 능선, 강나루, 집의 대들보, 아이가 태어난 집의 대문.')}</p>
    ${matrix}
  </section>
  <section style="margin-top:3.5rem">
    <h2>${L('All entries compared', '전체 항목 비교')}</h2>
    <p class="muted">${L('Select a column heading to sort.', '열 제목을 누르면 정렬됩니다.')}</p>
    ${table}
  </section>
  <section style="margin-top:3.5rem">
    <h2>${L('Glossary', '용어 풀이')}</h2>
    <dl class="glossary">${taxonomy.glossary.map(([t, k, d]) => `<div><dt>${esc(t)}<span lang="${L('ko', 'en')}">${esc(k)}</span></dt><dd>${esc(d)}</dd></div>`).join('')}</dl>
  </section>
</main>
<aside class="widget-area is-sticky">
  <section class="widget"><h2 class="widget-title">${L('Jump to a class', '분류로 이동')}</h2><ul>${CLASS_ORDER.map(k => `<li><a href="${url.cls(k)}"><span class="dot" style="${cvar(k)}"></span> ${esc(cls(k).plural)}</a></li>`).join('')}</ul></section>
  <section class="widget"><h2 class="widget-title">${L('A note on “demons”', '‘악마’에 관한 메모')}</h2><p style="margin:0;font-size:.92rem;color:var(--ink-2)">${L('Very little in Korean folk belief is evil by nature. The most dangerous figures are usually the wronged dead, neglected gods, or forces released by a careless act — which is why so many stories end in a hearing, a marriage or a rite instead of a banishment.', '한국의 민간신앙에서 본래부터 악한 것은 아주 적습니다. 가장 위험한 존재는 대개 억울하게 죽은 이, 소홀히 대접받은 신, 부주의한 행동으로 풀려난 힘입니다. 그래서 많은 이야기가 퇴치가 아니라 하소연을 들어 주거나, 혼인을 시키거나, 의례를 올리는 것으로 끝납니다.')}</p></section>
  ${ad('sidebar')}
</aside>
</div>`;
  page('/classification/', shell({ title: L('Classification', '분류'), path: '/classification/', description: L('How Korean folklore classifies ghosts, gods, monsters, demons, curses and rites — with charts and a glossary.', '한국 민속이 귀신, 신, 요괴, 악귀, 저주, 의례를 어떻게 분류하는지 — 도표와 용어 풀이와 함께.'), body, bodyClass: 'page page-classification' }));
}
for (const k of CLASS_ORDER) {
  const c = cls(k);
  const m = entities.filter(e => e.class === k);
  const body = `
<header class="page-header" style="${cvar(k)}"><div class="container">${glyph(String(c.ko || '').split(' · ')[0])}${crumbs([['/classification/', L('Classification', '분류')], [null, c.plural]])}<p class="eyebrow" style="color:var(--c)"><span lang="ko">${esc(c.ko)}</span> · ${L('Class', '분류')}</p><h1>${esc(c.plural)}</h1><p class="lede">${esc(c.lede)}</p></div></header>
<div class="container site-content has-sidebar">
<main class="site-main">
  <div class="page-content">${c.body.map(p => `<p>${esc(p)}</p>`).join('')}</div>
  <h2 style="margin-top:2.5rem">${L(`${m.length} ${m.length === 1 ? 'entry' : 'entries'} in this class`, `이 분류의 항목 ${m.length}개`)}</h2>
  <div class="cards">${m.map(card).join('')}</div>
  ${ad('inContent')}
</main>
<aside class="widget-area">
  <section class="widget" style="${cvar(k)}"><h2 class="widget-title">${L('Defining traits', '특징')}</h2><ul>${c.traits.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>
  <section class="widget"><h2 class="widget-title">${L('Other classes', '다른 분류')}</h2><ul>${CLASS_ORDER.filter(x => x !== k).map(x => `<li><a href="${url.cls(x)}"><span class="dot" style="${cvar(x)}"></span> ${esc(cls(x).plural)}</a></li>`).join('')}</ul></section>
  ${ad('sidebar')}
</aside>
</div>`;
  page(url.cls(k), shell({ title: c.plural, path: url.cls(k), description: c.lede, body, bodyClass: 'archive tax-class' }));
}

/* --------------------------------------------------------- rites & wards */
{
  const c = cls('lore');
  const body = `
<header class="page-header" style="${cvar('lore')}"><div class="container">${glyph(String(c.ko || '').split(' · ')[0])}${crumbs([[null, L('Rites & Wards', '의례와 액막이')]])}<p class="eyebrow" style="color:var(--c)"><span lang="ko">${esc(c.ko)}</span> · ${L('Not part of the bestiary', '도감에 속하지 않음')}</p><h1>${L('Rites, wards and guardians', '의례, 액막이, 수호신')}</h1><p class="lede">${esc(c.lede)}</p></div></header>
<div class="container site-content has-sidebar">
<main class="site-main">
  <div class="page-content">${c.body.map(p => `<p>${esc(p)}</p>`).join('')}</div>
  <div class="cards" style="margin-top:2rem">${rites.map(card).join('')}</div>
  ${ad('inContent')}
</main>
<aside class="widget-area"><section class="widget"><h2 class="widget-title">${L('The bestiary', '도감')}</h2><ul>${CLASS_ORDER.map(x => `<li><a href="${url.cls(x)}"><span class="dot" style="${cvar(x)}"></span> ${esc(cls(x).plural)}</a></li>`).join('')}</ul></section>${ad('sidebar')}</aside>
</div>`;
  page('/rites/', shell({ title: L('Rites & Wards', '의례와 액막이'), path: '/rites/', description: c.lede, body, bodyClass: 'archive tax-lore' }));
}

/* ------------------------------------------------------------ journeys */
{
  const lo = Math.min(...journeys.map(j => j.stops.length)), hi = Math.max(...journeys.map(j => j.stops.length));
  const body = `
<header class="page-header"><div class="container">${glyph('여정')}${crumbs([[null, L('Journeys', '여정')]])}<p class="eyebrow">${L('Guided journeys', '안내 여정')}</p><h1>${L('Walk a route through the tradition', '전통 속의 길을 걷다')}</h1><p class="lede">${L(`Each journey answers one question in ${lo}–${hi} stops. At every stop you first stand inside a short scene, then step out of it to read what the folklore actually records. At the end you get a summary of what you learned.`, `각 여정은 ${lo}–${hi}개의 정거장을 지나며 하나의 질문에 답합니다. 정거장마다 먼저 짧은 장면 안에 서 보고, 그 밖으로 나와 민속이 실제로 기록한 내용을 읽습니다. 끝에서는 배운 것을 정리해 드립니다.`)}</p></div></header>
<div class="container site-content">
<main class="site-main">
  <div class="two-up" style="margin-top:0">
    <div class="callout"><h3>${L('The scene', '장면')}</h3><p style="margin:0">${L('Written in the second person and marked with a white rule. It is atmosphere — a dramatisation built from the tradition, not a record of it.', '2인칭으로 쓰였고 흰 선으로 표시됩니다. 분위기를 위한 것 — 전통을 바탕으로 각색한 것이지, 전통의 기록이 아닙니다.')}</p></div>
    <div class="callout" style="--c:var(--c-rites)"><h3>${L('What the tradition records', '전통이 기록한 것')}</h3><p style="margin:0">${L('Marked in jade. Plain, hedged summary of the documented belief, with a link to the full entry and its sources.', '비취색으로 표시됩니다. 기록된 믿음을 담담하고 신중하게 요약하며, 전체 항목과 출처로 연결됩니다.')}</p></div>
  </div>
  <div class="journey-list">${journeys.map(journeyCard).join('')}</div>
  ${ad('inContent')}
</main>
</div>`;
  page('/journeys/', shell({ title: L('Guided journeys', '안내 여정'), path: '/journeys/', description: L('Narrated routes through Korean folklore that separate story from documented tradition.', '이야기와 기록된 전통을 구분해 보여 주는, 한국 민속 속의 해설 여정.'), body, bodyClass: 'page page-journeys' }));
}
for (const j of journeys) {
  const n = j.stops.length;
  const steps = [L('Introduction', '들어가며'), ...j.stops.map(s => byId.get(s.entity)?.name || s.entity), L('What you learned', '배운 것')];
  const bgOf = s => hasImg(s.entity) ? `/img/${s.entity}.webp` : null;
  const firstImg = j.stops.map(bgOf).find(Boolean) || '/img/hero.webp';
  const intro = `<section class="jx-chapter jx-intro" data-step="0" id="intro"><div class="bg" style="background-image:url(${firstImg})"></div><div class="container">
    ${crumbs([['/journeys/', L('Journeys', '여정')], [null, j.title]])}
    <p class="eyebrow">${L(`Journey ${j.number} of ${journeys.length} · ${esc(j.duration)} · ${n} stops`, `여정 ${j.number} / ${journeys.length} · ${esc(j.duration)} · 정거장 ${n}개`)}</p>
    <h1>${esc(j.title)}</h1><p class="ko muted" lang="${L('ko', 'en')}">${esc(LANG === 'ko' ? EN_JOURNEYS.find(x => x.id === j.id).title : (j.ko || ''))}</p>
    <p class="q">${esc(j.question)}</p>
    <div class="jx-brief">
      <div class="jx-box"><h2>${L('What you are about to experience', '앞으로 겪게 될 것')}</h2><p>${esc(j.summary)}</p><p>${esc(j.how_it_works)}</p><dl><dt>${L('Setting', '배경')}</dt><dd>${esc(j.setting)}</dd><dt>${L('Length', '분량')}</dt><dd>${L(`${n} stops · about ${esc(j.duration)}`, `정거장 ${n}개 · 약 ${esc(j.duration)}`)}</dd><dt>${L('Controls', '조작')}</dt><dd>${L('Next / Back buttons, or ← → keys', '다음 / 이전 버튼, 또는 ← → 키')}</dd></dl><div class="jx-legend"><span class="l-scene">${L('Scene — dramatised', '장면 — 각색')}</span><span class="l-lore">${L('Record — what tradition says', '기록 — 전통이 말하는 것')}</span></div></div>
      <div class="jx-box"><h2>${L('Your route', '여정 경로')}</h2><ol class="jx-route">${j.stops.map(s => `<li><b>${esc(byId.get(s.entity)?.name || s.entity)}</b><span>${esc(s.place)}</span></li>`).join('')}</ol></div>
    </div>
    <div class="jx-nav"><span></span><button class="btn btn-primary" data-go="1">${L('Begin the journey →', '여정 시작 →')}</button></div>
  </div></section>`;
  const stops = j.stops.map((s, i) => {
    const e = byId.get(s.entity);
    const c = e ? cls(e.class) : null;
    const thumb = e ? (hasImg(e.id) ? `<img src="/img/${e.id}.webp" alt="" loading="lazy">` : `<span class="mini-seal">${sealArt(e)}</span>`) : '';
    const nextName = i + 1 < n ? esc(byId.get(j.stops[i + 1].entity)?.name || '') : '';
    return `<section class="jx-chapter jx-stop" data-step="${i + 1}" id="stop-${i + 1}" style="${e ? cvar(e.class) : ''}">${bgOf(s) ? `<div class="bg" style="background-image:url(${bgOf(s)})"></div>` : ''}<div class="container">
      <div class="jx-where"><span>${L(`Stop ${i + 1} of ${n}`, `정거장 ${i + 1} / ${n}`)}</span><span class="pin">◆</span><span>${esc(s.place)}</span></div>
      <h2>${esc(s.title)}</h2>
      <div class="jx-stop-grid">
        <div class="jx-scene"><span class="tag">${L('The scene · dramatised', '장면 · 각색')}</span>${s.scene.map(p => `<p>${esc(p)}</p>`).join('')}</div>
        <div>
          <div class="jx-lore"><span class="tag">${L('What the tradition records', '전통이 기록한 것')}</span>${s.lore.map(p => `<p>${esc(p)}</p>`).join('')}
          ${e ? `<a class="entity-link" href="${url.entity(e.id)}">${thumb}<span><small>${esc(c.plural)}</small>${L('Read the full entry:', '전체 항목 읽기:')} ${esc(e.name)} <span lang="${L('ko', 'en')}" class="muted">${esc(sub(e))}</span></span></a>` : ''}</div>
          <div class="jx-take"><b>${L('Carry this forward', '기억해 둘 것')}</b>${esc(s.takeaway)}</div>
        </div>
      </div>
      <div class="jx-nav"><button class="btn" data-go="${i}">${L('← Back', '← 이전')}</button><span class="jx-kbd">${L('← → keys also work', '← → 키도 쓸 수 있습니다')}</span><button class="btn btn-primary" data-go="${i + 2}">${i + 1 === n ? L('Finish: what you learned →', '마치며: 배운 것 →') : L(`Next: ${nextName} →`, `다음: ${nextName} →`)}</button></div>
    </div></section>`;
  }).join('');
  const nexts = (j.next || []).map(id => journeys.find(x => x.id === id)).filter(Boolean);
  const outro = `<section class="jx-chapter" data-step="${n + 1}" id="learned"><div class="container">
    <p class="eyebrow">${L(`Journey ${j.number} complete`, `여정 ${j.number} 완료`)}</p><h2>${esc(j.conclusion.heading)}</h2>
    <div class="jx-stop-grid">
      <div class="page-content">${j.conclusion.paragraphs.map(p => `<p>${esc(p)}</p>`).join('')}</div>
      <div><h3>${L('What you learned', '배운 것')}</h3><ol class="jx-learned">${j.stops.map(s => `<li><span>${esc(s.takeaway)}<a href="${url.entity(s.entity)}">${esc(byId.get(s.entity)?.name || s.entity)} →</a></span></li>`).join('')}</ol></div>
    </div>
    ${ad('inContent')}
    ${nexts.length ? `<h3 style="margin-top:2.5rem">${L('Continue with', '이어서')}</h3><div class="journey-list">${nexts.map(journeyCard).join('')}</div>` : ''}
    <div class="jx-nav"><button class="btn" data-go="${n}">${L('← Back', '← 이전')}</button><button class="btn" data-go="0">${L('Start again', '처음부터 다시')}</button></div>
  </div></section>`;
  const body = `<div class="jx" data-journey="${j.id}">
  <div class="jx-progress" aria-label="${L('Journey progress', '여정 진행')}"><div class="container"><span class="jx-title">${j.number}. ${esc(j.title)}</span><ol class="jx-steps">${steps.map((t, i) => `<li><button type="button" data-go="${i}" title="${esc(t)}"><span class="lbl">${esc(t)}</span></button></li>`).join('')}</ol></div></div>
  ${intro}${stops}${outro}
</div>`;
  page(url.journey(j.id), shell({ title: j.title, path: url.journey(j.id), description: j.question, body, bodyClass: 'journey-mode single-journey' }));
}

/* ----------------------------------------------------------------- map */
{
  const body = `<div class="map-shell" id="valley">
  <div class="map-canvas" id="map-canvas"></div>
  <div class="map-labels" id="map-labels"></div>
  <div class="map-loading" id="map-loading"><div><div class="spin" lang="ko">山</div><p>${L('Raising the valley…', '계곡을 일으키는 중…')}</p></div></div>
  <div class="map-ui">
    <div class="map-title"><p class="eyebrow">${L('Interactive · 3D', '인터랙티브 · 3D')}</p><h1>${L('The Valley of the Unseen', '보이지 않는 것들의 계곡')}</h1><p>${L('The valley as a model on a board. Every entry has a place: drag to turn, right-drag to move, scroll to zoom, select a light to meet what lives there.', '판 위에 놓인 모형 계곡입니다. 모든 항목에는 자리가 있습니다. 끌어서 돌리고, 오른쪽 버튼으로 끌어 옮기고, 스크롤로 확대하고, 불빛을 누르면 그곳에 사는 것을 만납니다.')}</p></div>
    <section class="map-panel map-routes" aria-label="${L('Journey routes', '여정 경로')}"><h2>${L('Trace a journey', '여정 따라가기')}</h2><select id="route-select"><option value="">${L('Choose a journey…', '여정을 고르세요…')}</option>${journeys.map(j => `<option value="${j.id}">${j.number}. ${esc(j.title)}</option>`).join('')}</select><div class="row"><button class="btn" id="route-walk" disabled>${L('Walk it', '걸어 보기')}</button><button class="btn" id="route-reset">${L('Overview', '전체 보기')}</button></div><p class="route-note" id="route-note">${L('The route lights up across the valley; “Walk it” takes you stop to stop.', '경로가 계곡 위에 불을 밝힙니다. ‘걸어 보기’를 누르면 정거장마다 날아갑니다.')}</p></section>
    <section class="map-panel map-layers" aria-label="${L('Layers', '레이어')}"><h2>${L('Classes', '분류')}</h2>${[...CLASS_ORDER, 'lore'].map(k => `<label><input type="checkbox" data-layer="${k}" checked><span class="dot" style="${cvar(k)}"></span>${esc(cls(k).name)}<span class="count">${entities.filter(e => e.class === k).length}</span></label>`).join('')}
      <div class="map-toggles"><label><input type="checkbox" id="t-spirit" checked>${L('Spirit sight (wisps & dokkaebi fire)', '영안 (도깨비불과 혼불)')}</label><label><input type="checkbox" id="t-xray">${L('X-ray: underground &amp; underwater', '투시: 땅속과 물속')}</label><label><input type="checkbox" id="t-labels" checked>${L('Region names', '지역 이름')}</label><label><input type="checkbox" id="t-tilt" checked>${L('Miniature lens (tilt-shift)', '미니어처 렌즈 (틸트 시프트)')}</label></div></section>
    <figure class="map-figure" id="map-figure"><img alt="" decoding="async"><figcaption></figcaption></figure>
    <article class="map-panel map-card" id="map-card" aria-live="polite"></article>
    <div class="map-hint">${L('Drag to turn and tilt · right-drag or shift-drag to move · click the land to centre it · X for x-ray · scroll or +/− to zoom · double-click to centre · / to search', '끌어서 회전·기울이기 · 오른쪽/Shift 끌기로 이동 · 스크롤 또는 +/−로 확대 · 더블클릭으로 중앙 · / 키로 검색')}</div>
  </div>
  <noscript><div class="map-fallback container"><p>${L('The 3D valley needs JavaScript and WebGL. Browse the <a href="/archive/">archive</a> instead.', '3D 계곡에는 JavaScript와 WebGL이 필요합니다. 대신 <a href="/archive/">아카이브</a>를 둘러보세요.')}</p></div></noscript>
</div>`;
  page('/map/', shell({ title: L('The Valley of the Unseen (3D map)', '보이지 않는 것들의 계곡 (3D 지도)'), path: '/map/', description: L('An interactive 3D valley placing every Korean folklore entry in its landscape.', '한국 민속의 모든 항목을 제자리에 놓은 인터랙티브 3D 계곡.'), body, bodyClass: 'map-mode', scripts: `<script>window.KOA_LANG=${JSON.stringify(LANG)}</script><script type="module" src="/js/valley.js?v=${BUILD}"></script>` }));
  // local-only experiment (never built in CI): the same valley plus tools/scene_test props and SVG art
  if (LANG === 'en' && !process.env.CI && fs.existsSync(path.join(ROOT, 'static/models/test-assets.json')))
    page('/map-test/', shell({ title: 'The Valley of the Unseen (scene test)', path: '/map-test/', description: 'Local scene experiment.', body, bodyClass: 'map-mode', scripts: `<script>window.KOA_LANG='en';window.KOA_TEST=1</script><script type="module" src="/js/valley.js?v=${BUILD}"></script>` }));
  if (LANG === 'en' && !process.env.CI && fs.existsSync(path.join(ROOT, 'tools/scene_test/compare.html'))) { fs.mkdirSync(path.join(OUT, '_test'), { recursive: true }); for (const f of ['compare.html', 'shot.html']) fs.copyFileSync(path.join(ROOT, 'tools/scene_test', f), path.join(OUT, '_test', f)); }
}

/* ------------------------------------------------------- simple pages */
function simplePage(p, title, eyebrow, lede, html, gl = '기록') {
  gl = { '/about/': '소개', '/privacy/': '비밀', '/terms/': '약관', '/sources/': '출처', '/journal/': '글' }[p] || gl;
  const body = `<header class="page-header"><div class="container">${glyph(gl)}${crumbs([[null, title]])}<p class="eyebrow">${eyebrow}</p><h1>${esc(title)}</h1>${lede ? `<p class="lede">${esc(lede)}</p>` : ''}</div></header>
<div class="container site-content has-sidebar"><main class="site-main"><div class="page-content">${html}</div></main>
<aside class="widget-area"><section class="widget"><h2 class="widget-title">${L('Explore', '둘러보기')}</h2><ul><li><a href="/archive/">${L('The archive', '아카이브')}</a></li><li><a href="/classification/">${L('Classification', '분류')}</a></li><li><a href="/journeys/">${L('Guided journeys', '안내 여정')}</a></li><li><a href="/map/">${L('3D Valley', '3D 계곡')}</a></li></ul></section>${ad('sidebar')}</aside></div>`;
  page(p, shell({ title, path: p, description: lede || siteDesc(), body, bodyClass: 'page' }));
}
simplePage('/about/', L('About the archive', '아카이브 소개'), L('About', '소개'), L('What this site is, how entries are written, and how to read the illustrations.', '이 사이트가 무엇인지, 항목을 어떻게 쓰는지, 삽화를 어떻게 읽어야 하는지.'), L(`
<h2>What this is</h2><p>Koccult: Korean Occult Archive is an illustrated field guide to the supernatural in Korean folk belief, shamanic ritual, Buddhist tradition and modern legend. It is written for curious readers, writers and horror fans who want the real material behind the stories.</p>
<h2>Three kinds of material, kept apart</h2><p><b>Tradition</b> — what oral tellings, ritual practice and published folklore records describe, written in a hedged, encyclopedic voice with sources. <b>Modern legend and media</b> — internet legends, films and dramas, labelled as such. <b>Adaptation notes and original fiction</b> — ideas for storytellers, always boxed and labelled, and one class of wholly invented beings.</p>
<h2>About the illustrations</h2><p>Painted plates are imagined illustrations made for this archive, not historical artworks. Entries without a plate carry a procedurally drawn bujeok-style talisman unique to that entry. Neither should be taken as a traditional depiction.</p>
<h2 id="author">Who makes it</h2><p>The archive is made by Aditya Shukla (Adi), a cognitive psychologist, musician and artist working between Seoul and Pune. He writes <a href="https://www.cognitiontoday.com" rel="author">Cognition Today</a>, a cognitive psychology publication.</p><p>His work asks what stays distinctly human in a world run on AI productivity. The occult is one place to look: it holds a culture’s oldest fears and desires in forms that are still told, feared and performed. This archive is part of that search, an attempt to unearth latent human experience and keep its value in view.</p><p>He is also an experimental musician, working with synthetic and non-human vocalisations.</p>
<p>Koccult is part of <a href="https://toointothis.com">Too Into This</a>, a network of tools and archives for the fringes of familiar things. It is independently operated. The plates are AI-assisted images made under my direction; the entries, sources and fact-checks are written and checked by hand.</p>
<h2>Corrections and contact</h2><p>Folklore varies by region, teller and era. If you know a variant or a better source, corrections are welcome at <a href="mailto:hello@toointothis.com">hello@toointothis.com</a>.</p>`, `
<h2>이곳은 무엇인가</h2><p>Koccult(한국 오컬트 아카이브)는 한국의 민간신앙, 무속 의례, 불교 전통, 현대 전설 속 초자연을 담은 그림 도감입니다. 이야기 뒤에 있는 실제 자료를 알고 싶은 호기심 많은 독자, 작가, 공포물 애호가를 위해 썼습니다.</p>
<h2>세 종류의 자료를 나누어 둡니다</h2><p><b>전통</b> — 구전, 의례 관행, 출판된 민속 기록이 전하는 내용. 출처와 함께 신중한 백과사전식 문체로 씁니다. <b>현대 전설과 미디어</b> — 인터넷 괴담, 영화, 드라마. 그렇다고 밝혀 둡니다. <b>각색 노트와 창작</b> — 이야기꾼을 위한 아이디어. 언제나 상자에 넣어 표시하며, 완전히 지어낸 존재들은 별도의 분류 하나에 모았습니다.</p>
<h2>삽화에 대하여</h2><p>채색 도판은 이 아카이브를 위해 상상해 그린 삽화이며 역사적 미술품이 아닙니다. 도판이 없는 항목에는 그 항목만의 부적풍 문양을 절차적으로 그려 넣었습니다. 어느 쪽도 전통적인 묘사로 받아들여서는 안 됩니다.</p>
<h2 id="author">만드는 사람</h2><p>이 아카이브는 서울과 푸네를 오가며 활동하는 인지심리학자, 음악가, 예술가 아디티야 슈클라(Adi)가 만듭니다. 인지심리학 매체 <a href="https://www.cognitiontoday.com" rel="author">Cognition Today</a>를 쓰고 있습니다.</p><p>그의 작업은 AI 생산성이 이끄는 세계에서 무엇이 여전히 인간 고유의 것으로 남는지를 묻습니다. 오컬트는 그 답을 찾을 수 있는 자리 가운데 하나입니다. 한 문화의 가장 오래된 두려움과 욕망이, 지금도 이야기되고 두려워지고 의례로 행해지는 형태로 남아 있기 때문입니다. 이 아카이브는 그 탐색의 일부이며, 드러나지 않은 인간 경험을 발굴해 그 가치를 붙잡아 두려는 시도입니다.</p><p>그는 합성 음성과 비인간 발성을 다루는 실험 음악가이기도 합니다.</p>
<p>Koccult는 익숙한 분야의 가장자리를 위한 도구와 아카이브 모음인 <a href="https://toointothis.com">Too Into This</a>의 일부입니다. 독립적으로 운영됩니다. 도판은 제 방향 설정에 따라 AI의 도움을 받아 만든 이미지이며, 항목과 출처, 사실 확인은 직접 작성하고 검토했습니다.</p>
<h2>바로잡기와 문의</h2><p>민속은 지역과 화자와 시대에 따라 다릅니다. 다른 이본이나 더 나은 출처를 알고 계시다면 <a href="mailto:hello@toointothis.com">hello@toointothis.com</a>으로 알려 주세요.</p>`), '我');
/* Privacy and Terms: began as the portfolio core text, now edited here. Keep the facts (log retention, region,
   browser storage, third parties) in step with what the site really does, and change PRIVACY_DATE / LEGAL_DATE (terms) when they change. */
const LEGAL_DATE = { en: '30 December 2026', ko: '2026년 12월 30일' };
const PRIVACY_DATE = { en: '30 December 2026', ko: '2026년 12월 30일' };
const MAIL = `<a href="mailto:${SITE.contact}">${SITE.contact}</a>`;
simplePage('/privacy/', L('Privacy policy', '개인정보 처리방침'), L('Legal', '법적 고지'), '', L(`
<p>Effective date: ${PRIVACY_DATE.en}. Operator: Aditya Shukla. Contact: ${MAIL}.</p>
<h2>Age</h2><p>This service is intended for users aged 16 or older. Minors should use it with parental supervision and any legally required guardian consent. We do not knowingly solicit personal information from children below the applicable minimum age.</p>
<h2>What is processed</h2><p>We operate without accounts or persistent server-side user profiles. Our hosting provider, Railway, records request logs: IP address, browser information, time and page requested. We use these to deliver, secure and troubleshoot the service. Railway keeps them for up to 30 days.</p>
<p>Browser storage: the site saves your progress in your own browser, namely which spirits you have found, the last step you opened in a guided journey, and whether sound is on. This is never sent to our server. Clearing site data in your browser deletes it.</p>
<h2>Legal bases</h2><p>We use necessary processing to deliver and protect the service; optional analytics and advertising are subject to applicable consent requirements. Other lawful bases, where applicable, include legitimate interests and legal obligations.</p>
<h2>Analytics</h2><p>Pages load fonts from Google Fonts, and Google Tag Manager, which loads Google Analytics to measure visits: the pages opened, how visitors found the site, their browser and device, and their approximate location. Your browser contacts Google to do this, so Google receives your IP address and browser information.</p>
<p>In the European Economic Area, the United Kingdom and Switzerland, analytics cookies are switched off unless you agree in a consent message, and until then Google Analytics receives only measurement signals sent without cookies. Elsewhere, Google Analytics sets analytics cookies when you visit. To opt out, block cookies in your browser or use <a href="https://tools.google.com/dlpage/gaoptout" rel="noopener">Google’s opt-out add-on</a>.</p>
<h2>Advertising</h2><p>Where ads appear on this site, they are served by Google AdSense and the ad networks that work with it. Third-party vendors, including Google, use cookies to serve ads based on your prior visits to this website or other websites. Google’s use of advertising cookies enables it and its partners to serve ads to you based on your visits to this site and/or other sites on the Internet.</p>
<p>To deliver ads, limit how often you see the same one, measure results and detect fraud, these vendors may also use web beacons, your IP address, your approximate location, and browser or device identifiers. Google lists its <a href="https://support.google.com/adsense/answer/9012903" rel="noopener">ad technology providers</a>, with links to their own policies, and explains <a href="https://policies.google.com/technologies/partner-sites" rel="noopener">how it uses information from sites that use its services</a>.</p>
<p>In the European Economic Area, the United Kingdom and Switzerland, advertising cookies are set, and your data is used to personalise ads, only if you agree in a consent message. If you do not agree, any ads you see are not personalised. You can withdraw consent at any time through the privacy settings link that comes with the consent message, or by clearing this site’s cookies. Elsewhere, Google and other vendors may set advertising cookies when you visit, unless you block cookies in your browser.</p>
<p>Wherever you live, you can turn off personalised ads in <a href="https://adssettings.google.com" rel="noopener">Google Ads Settings</a>, or opt out of many other vendors at <a href="https://www.aboutads.info/choices/" rel="noopener">aboutads.info</a> or, in Europe, <a href="https://www.youronlinechoices.eu/" rel="noopener">youronlinechoices.eu</a>. You can also block cookies in your browser. You may still see ads, but they will be less tailored to you.</p>
<h2>US state privacy rights</h2><p>We do not sell personal information for money. Some US state laws, including California’s, may treat sending identifiers to ad vendors for personalised ads as a “sale”, “sharing” or “targeted advertising”. You can opt out with the links above, or with the “Do Not Sell or Share” link where one is shown. We will not treat you differently for doing so.</p>
<h2>How long data is kept</h2><p>Google Analytics keeps user-level data for no more than 14 months. Ad vendors keep data for the periods set out in their own policies. We keep emails you send us only as long as needed to deal with them, or as the law requires.</p>
<h2>International processing</h2><p>The site runs on Railway servers in Amsterdam, the Netherlands. Railway and Google are based in the United States, so the data described above may be processed there or in other countries where they operate. Google describes the safeguards it uses for international transfers in its <a href="https://policies.google.com/privacy/frameworks" rel="noopener">data transfer frameworks</a>.</p>
<h2>Your rights</h2><p>Depending on applicable law, you may request access, correction, deletion, restriction, portability, objection or withdrawal of consent, and complain to your competent supervisory authority. Contact ${MAIL}. Withdrawal does not affect prior lawful processing. We may need to verify your request. You can also block or clear site storage in your browser settings.</p>
<h2>Changes</h2><p>We update this notice when processing changes and change the date at the top. External services have their own privacy policies.</p>`, `
<p>시행일: ${PRIVACY_DATE.ko}. 운영자: Aditya Shukla. 문의: ${MAIL}.</p>
<h2>이용 연령</h2><p>본 서비스는 만 16세 이상을 대상으로 합니다. 미성년자는 보호자의 감독 및 법령상 필요한 동의 하에 이용해야 합니다. 적용 법령상 최소 연령 미만 아동의 개인정보를 의도적으로 수집하지 않습니다.</p>
<h2>처리하는 정보</h2><p>회원 계정이나 서버에 지속적으로 저장되는 이용자 프로필은 운영하지 않습니다. 다만 호스팅 제공자인 Railway가 IP 주소, 브라우저 정보, 접속 시간, 요청한 페이지를 접속 기록으로 남깁니다. 서비스 제공, 보안 및 장애 대응에 이용하며, Railway는 이 기록을 최대 30일 동안 보관합니다.</p>
<p>브라우저 저장소: 찾아낸 존재의 목록, 안내 여정에서 마지막으로 연 단계, 소리 켜짐 여부가 이용자의 브라우저에 저장됩니다. 이 정보는 서버로 전송되지 않으며, 브라우저에서 사이트 데이터를 삭제하면 함께 삭제됩니다.</p>
<h2>처리 근거</h2><p>서비스 제공과 보안에 필요한 처리를 수행하며 선택적 분석 및 광고는 적용 법령에 따른 동의를 받습니다. 해당되는 경우 정당한 이익 및 법적 의무도 처리 근거가 됩니다.</p>
<h2>분석</h2><p>페이지는 Google Tag Manager와 Google Fonts의 글꼴을 불러오며, Google Tag Manager는 방문을 측정하는 Google Analytics를 불러옵니다. 열어 본 페이지, 유입 경로, 브라우저와 기기, 대략적인 위치를 측정합니다. 이때 브라우저가 Google에 접속하므로 Google이 IP 주소와 브라우저 정보를 받습니다.</p>
<p>유럽경제지역(EEA), 영국, 스위스에서는 동의 메시지에서 동의하지 않는 한 분석 쿠키가 꺼져 있으며, 그 전까지 Google Analytics는 쿠키 없이 전송되는 측정 신호만 받습니다. 그 밖의 지역에서는 방문할 때 Google Analytics가 분석 쿠키를 설정합니다. 원하지 않으면 브라우저에서 쿠키를 차단하거나 <a href="https://tools.google.com/dlpage/gaoptout" rel="noopener">Google의 차단 부가기능</a>을 이용할 수 있습니다.</p>
<h2>광고</h2><p>이 사이트에 표시되는 광고는 Google 애드센스와 협력 광고 네트워크가 제공합니다. Google을 포함한 제3자 공급업체는 이용자가 이 웹사이트나 다른 웹사이트를 이전에 방문한 기록을 바탕으로 광고를 게재하기 위해 쿠키를 사용합니다. Google은 광고 쿠키를 사용해 이 사이트 및 인터넷의 다른 사이트 방문 기록을 바탕으로 Google과 파트너가 광고를 게재할 수 있게 합니다.</p>
<p>공급업체는 광고 게재, 같은 광고의 노출 횟수 제한, 성과 측정, 부정행위 탐지를 위해 웹 비콘, IP 주소, 대략적인 위치, 브라우저 또는 기기 식별자를 함께 이용할 수 있습니다. Google은 각 업체의 방침 링크가 포함된 <a href="https://support.google.com/adsense/answer/9012903" rel="noopener">광고 기술 제공업체 목록</a>과 <a href="https://policies.google.com/technologies/partner-sites" rel="noopener">Google 서비스를 이용하는 사이트의 정보를 사용하는 방법</a>을 공개합니다.</p>
<p>유럽경제지역(EEA), 영국, 스위스에서는 동의 메시지에서 동의한 경우에만 광고 쿠키를 설정하고 맞춤 광고에 정보를 이용합니다. 동의하지 않으면 표시되는 광고는 맞춤 광고가 아닙니다. 동의 메시지와 함께 제공되는 개인정보 설정 링크를 이용하거나 이 사이트의 쿠키를 삭제하여 언제든지 동의를 철회할 수 있습니다. 그 밖의 지역에서는 브라우저에서 쿠키를 차단하지 않는 한 방문할 때 Google과 다른 공급업체가 광고 쿠키를 설정할 수 있습니다.</p>
<p>어느 지역에서든 <a href="https://adssettings.google.com" rel="noopener">Google 광고 설정</a>에서 맞춤 광고를 끌 수 있으며, <a href="https://www.aboutads.info/choices/" rel="noopener">aboutads.info</a> 또는 유럽의 경우 <a href="https://www.youronlinechoices.eu/" rel="noopener">youronlinechoices.eu</a>에서 다른 여러 공급업체의 맞춤 광고를 거부할 수 있습니다. 브라우저에서 쿠키를 차단할 수도 있습니다. 광고는 계속 보일 수 있지만 맞춤 정도는 낮아집니다.</p>
<h2>미국 주별 개인정보 권리</h2><p>개인정보를 금전을 받고 판매하지 않습니다. 캘리포니아주를 비롯한 미국 일부 주의 법은 맞춤 광고를 위해 광고 공급업체에 식별자를 전달하는 것을 ‘판매’, ‘공유’ 또는 ‘표적 광고’로 볼 수 있습니다. 위의 링크나, 표시되는 경우 ‘Do Not Sell or Share’ 링크로 거부할 수 있습니다. 거부하더라도 불이익은 없습니다.</p>
<h2>보관 기간</h2><p>Google Analytics는 이용자 수준 데이터를 최대 14개월 동안 보관합니다. 광고 공급업체는 각자의 방침에서 정한 기간 동안 정보를 보관합니다. 보내 주신 이메일은 처리에 필요한 기간 또는 법령이 요구하는 기간에만 보관합니다.</p>
<h2>국외 처리</h2><p>이 사이트는 네덜란드 암스테르담에 있는 Railway 서버에서 운영됩니다. Railway와 Google은 미국에 본사를 둔 회사이므로 위에서 설명한 정보가 미국이나 이들이 사업을 운영하는 다른 국가에서 처리될 수 있습니다. Google은 국외 이전에 적용하는 보호조치를 <a href="https://policies.google.com/privacy/frameworks" rel="noopener">데이터 이전 체계</a> 페이지에서 설명합니다.</p>
<h2>이용자의 권리</h2><p>적용 법령에 따라 열람, 정정, 삭제, 처리 제한, 이동, 반대 및 동의 철회를 요청하거나 관할 감독기관에 민원을 제기할 수 있습니다. 문의: ${MAIL}. 동의 철회는 이전의 적법한 처리에 영향을 주지 않습니다. 본인 확인이 필요할 수 있습니다. 브라우저 설정에서 사이트 저장소를 차단하거나 삭제할 수도 있습니다.</p>
<h2>변경</h2><p>처리 내용이 변경되면 본 방침을 갱신하고 상단의 날짜를 바꿉니다. 외부 서비스에는 각 서비스의 개인정보 처리방침이 적용됩니다.</p>`), '私');
simplePage('/terms/', L('Terms of service', '이용약관'), L('Legal', '법적 고지'), '', L(`
<p>Effective date: ${LEGAL_DATE.en}. Operator: Aditya Shukla. Contact: ${MAIL}.</p>
<p>By using this site, you agree to these terms. If you do not agree, please do not use it.</p>
<h2>Age and content</h2><p>Intended for ages 16+; minors require parental supervision and legally required consent. Contains supernatural and horror themes.</p>
<h2>What this is</h2><p>The service is provided for education, exploration and entertainment. It is not professional advice. AI-assisted illustrations and software reflect creative choices, not authoritative historical, scientific or cultural representations. Results may be inaccurate; independently verify important information.</p>
<h2>Reusing content</h2><p>Original site content may be reused non-commercially with attribution to the creator and source, to the extent we hold rights. Commercial reuse of original site content and redistribution of application code require permission, except where law or applicable licenses permit otherwise. Statutory exceptions including fair use remain unaffected. AI-generated material may not qualify for copyright protection.</p>
<h2>Acceptable use</h2><p>Do not abuse the service, bypass limits, extract credentials, disrupt availability, or submit unlawful or sensitive personal data.</p>
<h2>Advertising and links</h2><p>The site may show ads served by Google AdSense and other third parties, and may link to other websites. Those services choose the ads. An ad or a link is not our endorsement, and we do not control or take responsibility for third-party products, content or practices. Any dealings you have with an advertiser are between you and them. Do not click ads repeatedly or artificially, or use automated tools to generate ad views or clicks. The privacy policy explains the cookies involved.</p>
<h2>Copyright complaints</h2><p>If you believe something on this site infringes your rights, email ${MAIL} with a description of the work, the address of the page, your contact details, and a statement that you have the right to make the complaint and make it in good faith. We will review it and remove or correct the material where justified.</p>
<h2>Availability and liability</h2><p>The service may change or become unavailable. To the extent permitted by law, it is provided as available without warranties of accuracy or uninterrupted operation. To the extent permitted by law, the operator is not liable for indirect, incidental or consequential loss, or for loss of data or profit, arising from your use of the site, or for third-party ads and websites. Nothing excludes mandatory consumer rights or liability that cannot lawfully be excluded. Applicable mandatory local law and competent courts remain unaffected. Contact ${MAIL} for questions or rights requests.</p>
<h2>Changes and other terms</h2><p>We may limit or block access for anyone who breaks these terms. We may update the terms and will change the date at the top when we do; continuing to use the site means you accept the updated version. If part of these terms cannot be enforced, the rest still applies.</p>`, `
<p>시행일: ${LEGAL_DATE.ko}. 운영자: Aditya Shukla. 문의: ${MAIL}.</p>
<p>이 사이트를 이용하면 본 약관에 동의하는 것으로 봅니다. 동의하지 않으면 이용을 중단해 주십시오.</p>
<h2>이용 연령과 내용</h2><p>만 16세 이상을 대상으로 하며 미성년자는 보호자의 감독 및 법령상 필요한 동의 하에 이용해야 합니다. 초자연적 소재와 공포 테마가 포함됩니다.</p>
<h2>서비스의 성격</h2><p>본 서비스는 교육, 탐구 및 오락 목적이며 전문적인 조언을 제공하지 않습니다. AI를 활용한 이미지 및 소프트웨어는 창작자의 예술적 판단을 반영하며 역사적, 과학적 또는 문화적 권위를 보장하지 않습니다. 결과에 오류가 있을 수 있으므로 중요한 정보는 별도로 확인하십시오.</p>
<h2>콘텐츠 재사용</h2><p>운영자가 권리를 보유한 사이트의 독창적 콘텐츠는 창작자와 출처를 표시하여 비상업적으로 재사용할 수 있습니다. 법령 또는 적용 라이선스가 허용하는 경우를 제외하고 원본 콘텐츠의 상업적 이용 및 프로그램 코드 재배포에는 허락이 필요합니다. 공정 이용 등 법정 예외는 제한하지 않습니다. AI 생성물은 저작권 보호 대상이 아닐 수 있습니다.</p>
<h2>금지 행위</h2><p>서비스 남용, 제한 우회, 인증정보 탈취, 서비스 방해 및 불법 정보나 민감한 개인정보 제출을 금지합니다.</p>
<h2>광고와 링크</h2><p>이 사이트에는 Google 애드센스 등 제3자가 제공하는 광고와 다른 웹사이트로 연결되는 링크가 있을 수 있습니다. 광고는 해당 서비스가 선정합니다. 광고나 링크는 운영자의 추천이 아니며, 운영자는 제3자의 상품, 콘텐츠, 관행을 통제하거나 책임지지 않습니다. 광고주와의 거래는 이용자와 광고주 사이의 일입니다. 광고를 반복적 또는 인위적으로 클릭하거나 자동화 도구로 광고 조회나 클릭을 발생시켜서는 안 됩니다. 관련 쿠키는 개인정보 처리방침에서 설명합니다.</p>
<h2>저작권 침해 신고</h2><p>이 사이트의 자료가 권리를 침해한다고 생각하면 해당 저작물에 대한 설명, 페이지 주소, 연락처, 그리고 신고할 권한이 있으며 선의로 신고한다는 내용을 ${MAIL}로 보내 주십시오. 검토 후 정당한 경우 자료를 삭제하거나 수정합니다.</p>
<h2>서비스 제공과 책임</h2><p>서비스는 변경되거나 중단될 수 있습니다. 법령이 허용하는 범위에서 현 상태로 제공되며 정확성이나 무중단 운영을 보장하지 않습니다. 법령이 허용하는 범위에서 운영자는 사이트 이용으로 발생한 간접적, 부수적, 결과적 손해나 데이터 또는 이익의 손실, 제3자 광고와 웹사이트에 대해 책임지지 않습니다. 강행법규상 소비자 권리 및 배제할 수 없는 책임은 제한하지 않습니다. 적용되는 강행법규와 관할 법원의 권한은 유지됩니다. 문의 및 권리 행사: ${MAIL}.</p>
<h2>변경 및 기타</h2><p>본 약관을 위반한 이용자의 접속을 제한하거나 차단할 수 있습니다. 약관을 변경할 수 있으며 변경 시 상단의 날짜를 바꿉니다. 변경 후 계속 이용하면 변경된 약관에 동의하는 것으로 봅니다. 약관의 일부를 집행할 수 없더라도 나머지는 계속 적용됩니다.</p>`), '約');
{
  const all = entities.flatMap(e => (e.sources || []).map(s => ({ ...s, e })));
  simplePage('/sources/', L('Sources & reading', '출처와 읽을거리'), L('Bibliography', '참고 문헌'), L('The published accounts, encyclopedias and studies behind the entries.', '항목의 바탕이 된 출판 기록, 백과사전, 연구.'), CLASS_ORDER.map(k => {
    const list = all.filter(s => s.e.class === k);
    return list.length ? `<h2>${esc(cls(k).plural)}</h2><ul class="sources-list">${list.map(s => `<li><a href="${url.entity(s.e.id)}">${esc(s.e.name)}</a>: ${s.url ? `<a href="${esc(s.url)}" rel="noopener">${esc(s.title)}</a>` : esc(s.title)}${s.publisher ? ` — ${esc(s.publisher)}` : ''}</li>`).join('')}</ul>` : '';
  }).join(''), '書');
}
/* Journal */
{
  const art = L(`<p class="dropcap">Two Korean tales make the same ordinary assumption dangerous. If you know the voice, you think you know who is calling.</p>
<h2>Someone you know</h2><p>In the <a href="/entries/changgwi/">Changgwi</a> account, the call comes from a person the next victim may actually know. The tiger has already killed them and put them to work. Knowing the caller gives the listener a reason to follow.</p>
<figure class="plate" style="margin:2rem 0"><div class="plate-inner"><img src="/img/changgwi.webp" alt="Human ghost beside a striped tiger" loading="lazy"></div><figcaption><b>Changgwi</b>The ghost and the predator are two beings in the Changgwi tale.</figcaption></figure>
<h2>A voice without its owner</h2><p>In the modern <a href="/entries/jangsanbeom/">Jangsanbeom</a> legend, the animal can carry a voice without the person it belongs to. The terror comes from how ordinary the call can sound. In both tales the mountain makes it difficult to see who is speaking, and a familiar voice does the work that sight usually would.</p>
<p>Want the full experience? <a href="/journeys/called-off-the-path/">Journey 1 — Called Off the Path</a> walks this route stop by stop.</p>
<h2>Sources</h2>`, `<p class="dropcap">두 편의 한국 이야기는 같은 평범한 믿음을 위험한 것으로 만듭니다. 목소리를 알아들으면, 누가 부르는지도 안다고 생각하게 된다는 믿음입니다.</p>
<h2>아는 사람</h2><p><a href="/entries/changgwi/">창귀</a> 이야기에서 부르는 소리는 다음 희생자가 실제로 알고 지냈을지도 모르는 사람에게서 옵니다. 호랑이는 이미 그를 죽여 부리고 있습니다. 부르는 이를 안다는 사실이 듣는 이에게 따라갈 이유가 됩니다.</p>
<figure class="plate" style="margin:2rem 0"><div class="plate-inner"><img src="/img/changgwi.webp" alt="줄무늬 호랑이 곁에 선 사람의 혼령" loading="lazy"></div><figcaption><b>창귀</b>창귀 이야기에서 혼령과 포식자는 서로 다른 두 존재입니다.</figcaption></figure>
<h2>주인 없는 목소리</h2><p>현대의 <a href="/entries/jangsanbeom/">장산범</a> 전설에서 짐승은 주인 없이 목소리만 가져올 수 있습니다. 공포는 그 부름이 얼마나 평범하게 들릴 수 있는지에서 옵니다. 두 이야기 모두에서 산은 누가 말하는지 보기 어렵게 만들고, 평소라면 눈이 할 일을 익숙한 목소리가 대신합니다.</p>
<p>온전히 겪어 보고 싶다면 <a href="/journeys/called-off-the-path/">여정 1 — 길 밖에서 부르는 소리</a>가 이 길을 정거장마다 따라 걷습니다.</p>
<h2>출처</h2>`) + `<ul class="sources-list"><li><a href="https://folkency.nfm.go.kr/en/topic/detail/10291">Changgwi · National Folk Museum of Korea</a></li><li><a href="https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=ART002335450">Lee So-yun · Study of Urban Horror Stories</a></li></ul>`;
  const t = L('Voices in the mountain', '산속의 목소리'), q = L('Why the most frightening sound in a Korean mountain tale is a familiar one.', '한국의 산 이야기에서 가장 무서운 소리가 왜 익숙한 소리인가.');
  simplePage('/journal/mountain-voices/', t, L('Journal · Essay', '저널 · 에세이'), q, art, '소리');
  simplePage('/journal/', L('Journal', '저널'), L('Essays', '에세이'), L('Longer essays on themes that cut across the archive.', '아카이브 전체를 가로지르는 주제에 관한 긴 글.'), `<div class="journey-list" style="max-width:none"><a class="journey-card" href="/journal/mountain-voices/"><div class="jc-media" style="background-image:url(/img/jangsanbeom.webp)"></div><div class="jc-body"><div class="journey-meta"><span>${L('Essay', '에세이')}</span><span>${L('4 min', '4분')}</span></div><h3>${t}</h3><p class="q">${q}</p><p>${L('Changgwi and Jangsanbeom, two tales a century apart, share the same trap.', '한 세기를 사이에 둔 두 이야기, 창귀와 장산범은 같은 덫을 공유합니다.')}</p></div></a></div>`, '誌');
}
if (LANG === 'en') page('/404.html', shell({ title: 'Not found', path: '/404.html', body: `<header class="page-header"><div class="container">${glyph('없음')}<p class="eyebrow">404</p><h1>Nothing answers here. <span lang="ko" class="muted">아무것도 대답하지 않습니다.</span></h1><p class="lede">The page you followed has gone quiet. Try the <a href="/archive/">archive</a> · <a href="/ko/archive/" lang="ko">아카이브</a>.</p></div></header>` }));
}

/* ------------------------------------------------------- classification chart */
function scatter() {
  const origins = taxonomy.axes.origin, disp = taxonomy.axes.disposition;
  const W = 980, Lm = 190, T = 40, R = 30, B = 60, LINE = 22;
  const cw = (W - Lm - R) / disp.length;
  const groups = {};
  for (const e of beings) { const k = e.origin_axis + '|' + e.disposition; (groups[k] ||= []).push(e); }
  const rowH = origins.map(([o]) => Math.max(40, Math.max(0, ...disp.map(d => (groups[o + '|' + d] || []).length)) * LINE + 18));
  const rowY = rowH.map((_, i) => T + rowH.slice(0, i).reduce((a, b) => a + b, 0));
  const H = T + rowH.reduce((a, b) => a + b, 0) + B;
  let g = '';
  origins.forEach(([k, label], r) => { const y = rowY[r]; g += `<rect x="${Lm}" y="${y}" width="${W - Lm - R}" height="${rowH[r]}" fill="${r % 2 ? '#ffffff05' : 'transparent'}"/><text class="axis" x="${Lm - 14}" y="${y + rowH[r] / 2 + 4}" text-anchor="end">${esc(label)}</text>`; });
  disp.forEach((d, c) => { const x = Lm + c * cw; g += `<line x1="${x}" x2="${x}" y1="${T}" y2="${H - B}" stroke="#2c3a33"/><text class="axis" x="${x + cw / 2}" y="${H - B + 22}" text-anchor="middle">${esc(dispL(d))}</text>`; });
  g += `<text class="axis-title" x="${Lm + (W - Lm - R) / 2}" y="${H - 10}" text-anchor="middle">${L('Temperament →', '성향 →')}</text><text class="axis-title" x="16" y="${T - 16}">${L('Origin ↓', '기원 ↓')}</text>`;
  for (const [k, list] of Object.entries(groups)) {
    const [o, d] = k.split('|');
    const r = origins.findIndex(x => x[0] === o), c = disp.indexOf(d);
    if (r < 0 || c < 0) continue;
    list.forEach((e, n) => {
      const x = Lm + c * cw + 22;
      const y = rowY[r] + rowH[r] / 2 + (n - (list.length - 1) / 2) * LINE;
      const color = cls(e.class).color;
      g += `<a class="pt" href="${url.entity(e.id)}" aria-label="${esc(e.name)}"><circle cx="${x}" cy="${y}" r="12" fill="${color}" opacity=".12"/><circle class="core" cx="${x}" cy="${y}" r="6" fill="${color}"/><text x="${x + 12}" y="${y + 4}">${esc(e.name)}</text></a>`;
    });
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${L('Chart placing each entry by origin and temperament', '각 항목을 기원과 성향에 따라 배치한 도표')}">${g}</svg>`;
}

/* ---------------------------------------------------- data for the map */
function mapModule() {
  const mapData = entities.map(e => ({ id: e.id, name: e.name, ko: sub(e), class: e.class, color: cls(e.class).color, className: cls(e.class).name, subtype: e.subtype, tagline: e.tagline, summary: e.summary, facts: e.facts, tradition: e.tradition, related: e.related, motifs: e.motifs, domain: e.domain, danger: e.danger, img: hasImg(e.id) ? `/img/${e.id}.webp` : null, sprite: SPRITES.has(e.id) ? `/img/sprite-${e.id}.webp?v=${Math.round(fs.statSync(path.join(ROOT, 'static/img', `sprite-${e.id}.webp`)).mtimeMs)}` : null, seal: hasImg(e.id) ? null : sealArt(e) }));
  const journeyData = journeys.map(j => ({ id: j.id, number: j.number, title: j.title, stops: j.stops.map(s => s.entity) }));
  const mapKo = overlay(LANG, 'map.json') || {};
  const UI = {
    noWebgl: L('Your browser could not start WebGL, so the 3D valley is unavailable.', '브라우저에서 WebGL을 시작할 수 없어 3D 계곡을 볼 수 없습니다.'),
    browseArchive: L('Browse the archive instead', '대신 아카이브 둘러보기'),
    underwater: L('underwater', '물속'), underground: L('underground', '땅속'), sky: L('sky', '하늘'),
    viewControls: L('View controls', '보기 조작'), turnLeft: L('Turn the board left', '판을 왼쪽으로 돌리기'), turnRight: L('Turn the board right', '판을 오른쪽으로 돌리기'), faceNorth: L('Put north at the top', '북쪽을 위로'),
    xrayOn: L('Show below ground (X)', '땅속 보기 (X)'),
    xrayOff: L('Hide below ground (X)', '땅속 숨기기 (X)'),
    modelsFailed: L('The valley’s models could not be loaded. Check your connection and reload.', '계곡 모형을 불러오지 못했습니다. 연결을 확인하고 새로고침하세요.'),
    zoomIn: L('Zoom in', '확대'), zoomOut: L('Zoom out', '축소'), wholeValley: L('Show the whole valley', '계곡 전체 보기'),
    refocus: L('Recenter on selected creature', '선택한 존재를 중앙에 보기'),
    journeyStop: L('Journey {n} · Stop {i} of {total}', '여정 {n} · 정거장 {i} / {total}'), prev: L('Prev', '이전'), finish: L('Finish', '마치기'), nextStop: L('Next stop', '다음 정거장'),
    close: L('Close', '닫기'), readEntry: L('Read the entry', '항목 읽기'),
    routeNote: L('The route lights up across the valley; “Walk it” takes you stop to stop.', '경로가 계곡 위에 불을 밝힙니다. ‘걸어 보기’를 누르면 정거장마다 날아갑니다.'),
    nStops: L('{n} stops', '정거장 {n}개'), readJourney: L('Read the journey', '여정 읽기'),
    routeComplete: L('Route complete', '경로 완주'),
    routeDone: L('You have walked every stop of Journey {n} across the valley. The guided version tells each stop as a scene and then shows what the tradition records.', '계곡을 가로질러 여정 {n}의 모든 정거장을 걸었습니다. 안내 여정에서는 정거장마다 장면을 펼친 뒤 전통이 기록한 내용을 보여 줍니다.'),
    takeJourney: L('Take the guided journey', '안내 여정 떠나기')
  };
  return `export const ENTITIES = ${JSON.stringify(mapData)};\nexport const JOURNEYS = ${JSON.stringify(journeyData)};\nexport const UI = ${JSON.stringify(UI)};\nexport const P = ${JSON.stringify((process.env.BASE || '').replace(/\/$/, '') + (LANG === 'ko' ? '/ko' : ''))};\nexport const PLACE_NAMES = ${JSON.stringify(mapKo.places || {})};\nexport const REGION_NAMES = ${LANG === 'ko' ? 'true' : 'false'};\n`;
}

/* ------------------------------------------------------------- write */
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'static'), OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'img/favicon.svg'), hanMark(9, 'fav', '#e4d3ad').replace('class="fav" ', 'xmlns="http://www.w3.org/2000/svg" ').replace('<g ', '<rect x="-6" y="-6" width="112" height="112" rx="18" fill="#0d1210"/><g '));
let total = 0; const indexed = new Map();   // path → languages, for the sitemap
for (const lang of LANGS) {
  setLang(lang);
  pages = [];
  renderPages();
  const pre = lang === 'en' ? '' : `/${lang}`;
  fs.mkdirSync(path.join(OUT, 'js', pre), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'js', lang === 'en' ? 'valley-data.js' : `valley-data-${lang}.js`), mapModule());
  for (let [p, html] of pages) {
    if (pre) html = html.replace(/(href=")\/(?!\/|img\/|css\/|js\/|vendor\/|favicon\.ico|site\.webmanifest|@@)/g, `$1${pre}/`);
    html = html.split(EN_MARK).join('');
    const file = p.endsWith('.html') ? path.join(OUT, pre, p) : path.join(OUT, pre, p, 'index.html');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, html);
    if (!p.endsWith('.html') && !p.startsWith('/map-test')) indexed.set(p, [...(indexed.get(p) || []), lang]);
  }
  total += pages.length;
}
fs.rmSync(path.join(OUT, 'js', 'ko'), { recursive: true, force: true });
{ /* valley.js picks its data module by page language */
  const vp = path.join(OUT, 'js/valley.js');
  fs.writeFileSync(vp, fs.readFileSync(vp, 'utf8').replace("import { ENTITIES, JOURNEYS, UI, P, PLACE_NAMES, REGION_NAMES } from './valley-data.js';",
    `const { ENTITIES, JOURNEYS, UI, P, PLACE_NAMES, REGION_NAMES } = await import(window.KOA_LANG === 'ko' ? './valley-data-ko.js?v=${BUILD}' : './valley-data.js?v=${BUILD}');`));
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
/* ------------------------------------------------------------- production files */
{
  const site = SITE.url.replace(/\/$/, ''), day = new Date().toISOString().slice(0, 10), w = (f, t) => fs.writeFileSync(path.join(OUT, f), t);
  const loc = (p, lang) => `${site}${lang === 'en' ? '' : '/' + lang}${p}`;
  const aiBots = ['GPTBot', 'Google-Extended', 'ClaudeBot', 'CCBot', 'Applebot-Extended', 'Bytespider'];
  w('robots.txt', `# ${SITE.name} · part of ${SITE.network.name} (${SITE.network.url})\nUser-agent: *\nAllow: /\nDisallow: ${BASE}/map-test/\nDisallow: ${BASE}/_test/\n\n# AI training crawlers (portfolio core rule)\n${aiBots.map(b => `User-agent: ${b}\nDisallow: /\n`).join('\n')}\nSitemap: ${site}/sitemap.xml\n`);
  w('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    [...indexed].flatMap(([p, langs]) => langs.map(lang => `  <url><loc>${loc(p, lang)}</loc><lastmod>${day}</lastmod>` +
      langs.map(l => `<xhtml:link rel="alternate" hreflang="${l}" href="${loc(p, l)}"/>`).join('') +
      `<xhtml:link rel="alternate" hreflang="x-default" href="${loc(p, 'en')}"/><priority>${p === '/' ? '1.0' : p.split('/').length > 3 ? '0.6' : '0.8'}</priority></url>`)).join('\n') + '\n</urlset>\n');
  w('site.webmanifest', JSON.stringify({
    name: SITE.name, short_name: SITE.short, description: SITE.description, lang: 'en', start_url: `${BASE}/`, scope: `${BASE}/`,
    display: 'standalone', background_color: '#0d1210', theme_color: '#0d1210',
    icons: [{ src: `${BASE}/img/icons/icon-192.png`, sizes: '192x192', type: 'image/png' }, { src: `${BASE}/img/icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
            { src: `${BASE}/img/icons/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' }, { src: `${BASE}/img/favicon.svg`, sizes: 'any', type: 'image/svg+xml' }],
  }, null, 2));
  const A = SITE.author;
  w('humans.txt', `/* TEAM */\n  Author: ${A.name} (Adi) (${A.ko})\n  Contact: ${SITE.contact}\n  Role: ${A.role}; writes ${A.writes.name} (${A.writes.url})\n  Also: experimental musician working with synthetic and non-human vocalisations\n  Location: ${A.city}, South Korea\n\n/* SITE */\n  Name: ${SITE.name}\n  Part of: ${SITE.network.name} (${SITE.network.url})\n  Last update: ${day}\n  Languages: English, Korean\n  Standards: HTML5, CSS3, WebGL (three.js)\n  Type: Hahmlet, Inter\n`);
  if (SITE.ads.base) w('ads.txt', `google.com, ${SITE.ads.client.replace('ca-', '')}, DIRECT, f08c47fec0942fa0
`);
  w('.nojekyll', '');   // GitHub Pages: serve every file as is
  // Apache hosts only (GitHub Pages ignores it): error page, types, compression, caching, security headers, HTTPS
  w('.htaccess', `# ${SITE.name} — Apache configuration (ignored by GitHub Pages)
Options -Indexes
DirectoryIndex index.html
ErrorDocument 404 ${BASE}/404.html
AddDefaultCharset utf-8

<IfModule mod_rewrite.c>
  RewriteEngine On
  # HTTPS only
  RewriteCond %{HTTPS} !=on
  RewriteCond %{HTTP:X-Forwarded-Proto} !https
  RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
  # one host: drop www
  RewriteCond %{HTTP_HOST} ^www\.(.+)$ [NC]
  RewriteRule ^ https://%1%{REQUEST_URI} [L,R=301]
  # folders without a trailing slash
  RewriteCond %{REQUEST_FILENAME} -d
  RewriteRule [^/]$ %{REQUEST_URI}/ [L,R=301]
</IfModule>

<IfModule mod_mime.c>
  AddType image/webp .webp
  AddType image/svg+xml .svg
  AddType application/manifest+json .webmanifest
  AddType text/javascript .js .mjs
  AddType application/octet-stream .bin
  AddType text/plain .txt
</IfModule>

<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/css text/javascript application/javascript application/json application/manifest+json image/svg+xml text/plain application/xml application/octet-stream
</IfModule>

<IfModule mod_expires.c>
  ExpiresActive On
  ExpiresDefault "access plus 1 hour"
  ExpiresByType text/html "access plus 0 seconds"
  ExpiresByType text/css "access plus 1 year"
  ExpiresByType text/javascript "access plus 1 year"
  ExpiresByType image/webp "access plus 1 month"
  ExpiresByType image/jpeg "access plus 1 month"
  ExpiresByType image/png "access plus 1 month"
  ExpiresByType image/svg+xml "access plus 1 month"
  ExpiresByType application/octet-stream "access plus 1 month"
</IfModule>

<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()"
  Header always set Strict-Transport-Security "max-age=31536000"
  # CSS/JS carry a ?v= build stamp, so they can be cached for good; pages are always revalidated
  <FilesMatch "\.(css|js)$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
  <FilesMatch "\.html$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
</IfModule>

<FilesMatch "^\.">
  Require all denied
</FilesMatch>
`);
}
/* Moving host: REDIRECT_TO=https://koccult.toointothis.com turns every page into a redirect stub pointing at the
   same path on the new host (canonical + meta refresh + JS). For the old GitHub Pages copy, which cannot send 301s. */
const REDIRECT_TO = (process.env.REDIRECT_TO || '').trim().replace(/\/$/, '');
if (REDIRECT_TO) {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? walk(path.join(d, f.name)) : [path.join(d, f.name)]);
  let n = 0;
  for (const f of walk(OUT).filter(f => f.endsWith('.html') && !f.endsWith('404.html'))) {
    const rel = '/' + path.relative(OUT, f).split(path.sep).join('/').replace(/index\.html$/, '');
    const to = REDIRECT_TO + rel;
    fs.writeFileSync(f, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Moved to ${esc(REDIRECT_TO)}</title><link rel="canonical" href="${esc(to)}"><meta http-equiv="refresh" content="0; url=${esc(to)}"><script>location.replace(${JSON.stringify(to)}+location.search+location.hash)</script></head><body><p>Koccult has moved to <a href="${esc(to)}">${esc(to)}</a>.</p></body></html>\n`);
    n++;
  }
  fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${REDIRECT_TO}/sitemap.xml\n`);
  fs.rmSync(path.join(OUT, 'sitemap.xml'), { force: true });
  console.log(`Redirect mode: ${n} pages now point to ${REDIRECT_TO}`);
}
console.log(`Built ${total} pages (${LANGS.join(' + ')}) · ${EN_ENTITIES.length} entities · ${EN_JOURNEYS.length} journeys → dist/`);
