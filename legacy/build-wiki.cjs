const fs = require('node:fs');
const vm = require('node:vm');
const entries = vm.runInNewContext(fs.readFileSync('dist/lore.js','utf8')+'\nentries');
const labels = {
  ghosts:'Ghosts of the dead', spirits:'Spirits and deities', demons:'Demonic beings',
  monsters:'Monsters and uncanny animals', practices:'Rites, objects and beliefs', fiction:'Original fiction'
};
const groups = {
  changgwi:'ghosts',arang:'ghosts',myeongdu:'spirits',sansin:'spirits',bari:'spirits',yacha:'demons',
  jangsanbeom:'monsters',bulgasari:'monsters','golden-pig':'monsters','layered-spirit':'fiction'
};
const definitions = {
  changgwi:'A changgwi is the ghost of a person killed and eaten by a tiger, bound to help the animal find its next victim.',
  jangsanbeom:'Jangsanbeom is a pale, long-haired creature from a modern Korean urban legend that lures people with familiar voices.',
  bulgasari:'Bulgasari is an iron-eating monster in Korean folklore that grows with every piece of metal it swallows.',
  arang:'Arang is the ghost of a murdered young woman in a Miryang legend who returns to expose her killer.'
};
const features = {
  changgwi:{subtype:'Bound ghost',motifs:['Lures travelers','Tigers'],caption:'A human ghost alongside the tiger it serves. Illustrated from the National Folk Museum’s account.',sections:[
    ['The tiger’s next victim','A tiger has already eaten the person you hear calling. Death has bound them to the animal, and the only way out is for someone else to take their place. The ghost seeks out neighbors and friends, using the relationships it had in life to bring the tiger another meal. In the museum’s account, the next victim inherits the same task.'],
    ['The weeping guide','The changgwi weeps and sings mournfully. The account associates unexplained crying and sad singing with the ghost’s presence. It also records a peculiar weakness: sour plums and conch can distract the ghost from guiding the tiger.'],
    ['The grave people left alone','The museum describes a burial tradition involving a stone mound and a siru, an earthenware steamer. The burial marks an effort to break the cycle at the grave. The mound was treated as a place to leave undisturbed.']
  ]},
  jangsanbeom:{subtype:'Mountain mimic',motifs:['Lures travelers','Familiar voices'],caption:'A glimpse of a pale, long-haired figure on a wooded slope. Illustrated from accounts of the modern legend.',sections:[
    ['A voice on Jangsan','In the voice-mimic versions, a call in the hills sounds familiar enough to follow. The encounter turns when the sound and its apparent source stop making sense together. The long white hair is one of the creature’s recurring visual features.'],
    ['A legend made online','The creature is associated with Jangsan in Busan. Folklorist Lee So-yun studies how people circulated and reshaped the story in new media. Online accounts, webtoons and film give readers and viewers different versions of what waits on the mountain.'],
    ['A related mountain encounter','In the Changgwi account, an actual acquaintance calls to the next victim. In Jangsanbeom stories, the listener recognizes a voice without being able to trust who is speaking.']
  ]},
  bulgasari:{subtype:'Iron-eating beast',motifs:['Transformation','Iron'],caption:'A pig-shaped imagining of the beast, one of the forms recorded by the Academy of Korean Studies.',extra:'https://encykorea.aks.ac.kr/Article/E0030766',sections:[
    ['An appetite for iron','The beast begins small. It eats metal and grows until the appetite that seemed manageable becomes destructive. The Academy of Korean Studies records tellings associated with periods of upheaval in Goryeo and Joseon.'],
    ['A beast with many forms','The creature can take the form of a pig, a mouse, a horse, an ant or another insect, depending on the telling. The iron-eating is the detail that lets a reader recognize the beast across these changes.'],
    ['Does fire kill it?','One rendering of the name emphasizes how hard the creature is to kill. Another name, Hwagasari (화가사리), points to a version where fire can kill it. The disagreement belongs to the stories and is worth keeping visible.']
  ]},
  arang:{subtype:'Wronged spirit',motifs:['Unsolved death','Testimony'],caption:'Arang at night near Yeongnamnu, the pavilion named in Miryang’s local account.',sections:[
    ['The night at Yeongnamnu','Miryang’s local telling places Arang at Yeongnamnu pavilion after dark. A local official approaches her after her companion disappears. Arang is killed and her death goes unaccounted for.'],
    ['The magistrate who hears her','Arang returns after death. A magistrate listens long enough to learn what happened, identifies the man responsible and obtains a confession. The haunting gives Arang the opportunity to make her death known.'],
    ['What the ghost wants','The story moves from the secluded pavilion to the magistrate’s hearing. Each setting gives Arang a different relationship to the living. In the first, she is isolated and vulnerable. In the second, she has a witness with the power to act.']
  ]}
};
Object.assign(definitions,{
  'golden-pig':'The Golden Pig is a mountain animal credited in a Boeun legend with fathering the scholar Choe Chiwon.',
  sansin:'A sansin is a mountain deity worshipped as the guardian of a particular mountain and its community.'
});
features['golden-pig']={subtype:'Mountain animal',motifs:['Ancestry','Mountains'],caption:'The Golden Pig in a mountain hollow. The Boeun account locates it on Geumdansan, rendered here as an imagined landscape.',sections:[
  ['How the mountain got its name','On March 20, 2015, collectors in Boeun asked Noh Yeong-il how Geumdansan got its name. He answered that a golden pig once lived there. The question about local geography brought out another memory: elders had told him that the scholar Choe Chiwon was the animal’s son.'],
  ['A scholar in the landscape','Noh located Choe’s studies at Sinseonbong. In his telling the mountain holds two memories, one of the pig and one of the son. The published transcript preserves his hesitations and laughter as he recalls what older people told him. The recording and transcript are linked below.']
]};
features.sansin={subtype:'Mountain guardian',motifs:['Mountains','Tigers'],caption:'An imagined mountain guardian with a tiger, following a familiar Sansin image.',sections:[
  ['A mountain with its own guardian','In mountain worship, a particular summit or range can have its own guardian. A community’s relationship to the mountain gives the spirit a local identity. The Academy of Korean Studies describes traditions in which the guardian appears as an elder or as a tiger.'],
  ['The tiger in the shrine','A sansingak is a shrine to a mountain deity. In Buddhist temple compounds, a painting may show an elder beside a tiger. Looking at that pair tells a different story from the Changgwi tradition: here the human-looking figure can be the guardian of the mountain itself.']
],extra:'https://encykorea.aks.ac.kr/Article/E0026265'};
features.bulgasari.sections=[
  ['The monk in the cupboard','In a late-Goryeo telling, a woman hides her brother, a fugitive monk, and secretly brings him food. He rolls the grains of cooked rice into the shape of a little animal. When she proposes claiming the reward for turning him in, her husband kills her and frees the monk. The little animal stays behind.'],
  ['From a needle to a burning town','First it eats needles. Then the household loses its implements, farmers lose their tools, and the creature moves across the country. Arrows and blades fail. Officials set the beast alight. It runs through the settlements carrying fire on its body, spreading the very disaster meant to destroy it.'],
  ['Other endings','In one variant the monk waves his staff and the creature disgorges its hoard of metal. In another a talisman ends its rampage. A dynastic telling lets the monster disappear when Goryeo falls. These endings place responsibility in quite different hands.'],
  ['A beast on the chimney','Bulgasari also appears as a protective image. A relief on the Jagyeongjeon chimney is a surviving example. The animal that carries fire through a story could guard a household against it in decorative art.']
];
features.jangsanbeom.sections.push(['From sightings to a name','A Korea Heritage Agency account traces the legend to reports circulating around 2010 about a tiger-like creature with long white hair near Jangsan in Haeundae. A request for sightings invited strangers to add their own encounters. Later a smartphone app collected accounts, a webtoon visualized the creature, and a 2017 film gave its voice-mimicry a wider audience.']);
features.jangsanbeom.extra='https://www.kh.or.kr/brd/board/741/L/menu/740?bbIdx=112291&brdType=R';
features.arang.sections.splice(1,1,['Why the post stood vacant','In Miryang’s telling Arang’s name is Yun Dong-ok. After Baek kills her and leaves her in bamboo by the river, her father concludes that she ran away. He resigns and returns to Hanyang. Each new magistrate dies after the ghost visits him on his first night. Eventually the town has to ask for a volunteer.'],['Reading by candlelight','The volunteer is reading when a woman appears with loose hair and a blade in her neck. He stays seated and hears her plea. At daybreak he summons Baek and obtains a confession. The story gives the guesthouse a precise ending: subsequent magistrates sleep there undisturbed.']);
features.changgwi.sections.push(['What the family placed on the grave','Cheon Jinki records a steamer laid over the mound and an iron spindle skewer set into the grave. His account associates the round steamer with the sky and the iron with thunder. A spinning wheel turns while staying in place: a striking image for the family’s wish to hold the wandering ghost at the grave.']);
const shell = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · Korean Occult Archive</title><link rel="stylesheet" href="/style.css"></head><body><header class="top"><a class="brand" href="/">◈ KOREAN OCCULT ARCHIVE</a><nav aria-label="Main"><a href="/#archive">Browse</a><a href="/journal/mountain-voices/">Journal</a><a href="/#map">Lore map</a></nav></header>${body}</body></html>`;
const link = id => `/entries/${id}/`;
const asset = id => `/img/${id}.webp`;
function save(path, body) {
  fs.mkdirSync(path,{recursive:true});
  fs.writeFileSync(path+'/index.html',body);
}
for (const [id,name,ko,,type,,body,,source,related] of entries) {
  const feature = features[id];
  const label=labels[groups[id] || 'practices'];
  const opening=definitions[id] || body;
  save('dist'+link(id),shell(name,`<main class="wiki wrap"><p class="tag">${label}${feature ? ' · '+feature.subtype : ''}</p><h1>${name} <small lang="ko">${ko}</small></h1><p class="opening">${opening}</p>${`<figure><img src="${asset(id)}" alt="${feature?.caption || name+' · editorial illustration'}"><figcaption>${feature?.caption || name+' · editorial illustration'}</figcaption></figure>`}<div class="wiki-body">${feature ? `<p class="motifs">${feature.motifs.map(motif=>`<a href="/?q=${encodeURIComponent(motif)}#archive">${motif}</a>`).join('')}</p>${feature.sections.map(([heading,copy])=>`<section><h2>${heading}</h2><p>${copy}</p></section>`).join('')}` : ''}<section><h2>Related entries</h2><ul>${related.split(',').map(next=>`<li><a href="${link(next)}">${entries.find(row=>row[0]===next)[1]}</a></li>`).join('')}</ul></section>${source ? `<section><h2>Sources</h2><ul><li><a href="${source}">${name} · ${type}</a></li>${feature?.extra ? `<li><a href="${feature.extra}">Further reading on this account</a></li>` : ''}</ul></section>` : ''}</div></main>`));
}
save('dist/journal/mountain-voices',shell('Voices in the mountain',`<main class="wiki wrap"><p class="tag">Journal</p><h1>Voices in the mountain</h1><p class="opening">Two Korean tales make the same ordinary assumption dangerous. If you know the voice, you think you know who is calling.</p><figure><img src="/img/hero.webp" alt="Forested Korean mountainside under a crescent moon"><figcaption>A mountain landscape sets the scene for two different stories of being called off the path.</figcaption></figure><div class="wiki-body"><h2>Someone you know</h2><p>In the <a href="${link('changgwi')}">Changgwi</a> account, the call comes from a person the next victim may actually know. The tiger has already killed them and put them to work. Knowing the caller gives the listener a reason to follow.</p><figure><img loading="lazy" src="${asset('changgwi')}" alt="Human ghost beside a striped tiger"><figcaption>The ghost and the predator are two beings in the Changgwi tale.</figcaption></figure><h2>A voice without its owner</h2><p>In the modern <a href="${link('jangsanbeom')}">Jangsanbeom</a> legend, the animal can carry a voice without the person it belongs to. The terror comes from how ordinary the call can sound. In both tales the mountain makes it difficult to see who is speaking, and a familiar voice does the work that sight usually would.</p><figure><img loading="lazy" src="${asset('jangsanbeom')}" alt="Pale shaggy figure glimpsed on a wooded slope"><figcaption>Jangsanbeom as a half-seen figure in the modern mountain legend.</figcaption></figure><h2>Sources</h2><ul><li><a href="https://folkency.nfm.go.kr/en/topic/detail/10291">Changgwi · National Folk Museum of Korea</a></li><li><a href="https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=ART002335450">Lee So-yun · Study of Urban Horror Stories</a></li></ul></div></main>`));
fs.writeFileSync('dist/wiki-data.js','const wiki = '+JSON.stringify({groups,labels,definitions,features})+';\n');
