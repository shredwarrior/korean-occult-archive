const featured = Object.keys(wiki.features);
const byId = new Map(entries.map(entry => [entry[0],entry]));
const ordered = [...featured.map(id => byId.get(id)), ...entries.filter(entry => !featured.includes(entry[0]))];
const cards = document.querySelector('#cards');
const filters = document.querySelector('#filters');
const search = document.querySelector('#search');
let selected = '';
search.value = new URLSearchParams(location.search).get('q') || '';
function render() {
  const terms = search.value.trim().toLowerCase().split(/\s+/);
  const visible = ordered.filter(entry => {
    const group=wiki.groups[entry[0]] || 'practices';
    const searchable = [...entry.slice(1,7),...wiki.features[entry[0]]?.motifs || [],wiki.labels[group]].join(' ').toLowerCase();
    return (!selected || group===selected) && terms.every(term => searchable.includes(term));
  });
  document.querySelector('#count').textContent = visible.length + (visible.length === 1 ? ' entry' : ' entries');
  cards.innerHTML = visible.map(([id,name,ko,,type,summary]) => {
    const classLabel=wiki.labels[wiki.groups[id] || 'practices'];
    return `<article class="card"><a href="/entries/${id}/">${byId.has(id) ? `<img class="card-art" loading="lazy" src="/img/${id}.webp" alt="">` : ''}<div class="card-copy"><p class="tag">${classLabel} · ${type}</p><h3>${name}</h3><p class="han" lang="ko">${ko}</p><p>${wiki.definitions[id] || summary}</p><span class="read">Read entry</span></div></a></article>`;
  }).join('') || '<p>No matches. Try a different name or clear the category filter.</p>';
}
for (const [id,label] of [['','All entries'],...Object.entries(wiki.labels)]) {
  const button = document.createElement('button');
  button.textContent = label;
  button.setAttribute('aria-pressed',String(!id));
  button.onclick = () => {
    selected=id;
    for (const filter of filters.children) filter.setAttribute('aria-pressed',String(filter===button));
    render();
  };
  filters.append(button);
}
search.addEventListener('input',render);
document.querySelector('#references').innerHTML = entries.filter(entry => entry[8]).map(entry =>
  `<li><a href="${entry[8]}">${entry[1]} <span lang="ko">${entry[2]}</span></a></li>`
).join('');
if (location.hash.startsWith('#entry/') && byId.has(location.hash.slice(7))) location.replace('/entries/'+location.hash.slice(7)+'/');
document.querySelector('#load-map').addEventListener('click', async event => {
  const button = event.currentTarget;
  const status = document.querySelector('#map-status');
  button.disabled=true;
  status.textContent='Loading map…';
  try {
    const {mount} = await import('./map.js');
    const host = document.querySelector('#scene');
    host.hidden=false;
    mount(host);
    status.textContent='';
    button.hidden=true;
  } catch {
    document.querySelector('#scene').hidden=true;
    status.textContent='The 3D map could not load. The same entries are linked below.';
    button.disabled=false;
  }
});
render();
