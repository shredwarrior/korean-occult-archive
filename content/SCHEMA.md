# Content schema — Korean Occult Archive

All site content lives in `content/` as JSON. `build.cjs` turns it into static HTML in `dist/`.
Write plain text only (no HTML, no Markdown). Curly quotes and em dashes are fine. Files must be valid UTF-8 JSON.

## Editorial rules

- Encyclopedic but vivid. Write for a curious adult reader who knows nothing about Korea.
- Be accurate. Distinguish clearly between (a) what traditional tellings / ritual practice say, (b) regional or textual variants, (c) modern media and internet legend. Say "in some tellings", "one recorded version" etc. where it applies. Never present an invention as tradition.
- Ideas that are horror-fiction extensions (several already exist in `dist/lore.js`, column 8) go ONLY in `archive_note`, labelled as adaptation ideas.
- Do not copy source text; paraphrase. Do not invent quotations, dates, scholars, or page numbers.
- Sources: keep every existing source URL from `dist/lore.js` / `build-wiki.cjs` for that entity. Add a new URL only if you have verified it loads and says what you cite (WebFetch/WebSearch). Otherwise cite a well-known work by title and publisher with `"url": ""`. Fewer, real sources beat many guessed ones.
- Romanize with Revised Romanization; give Korean (hangul) and hanja where they exist.

## Entity file: `content/entities/<id>.json`

```json
{
  "id": "dokkaebi",
  "name": "Dokkaebi",
  "ko": "도깨비",
  "hanja": "",
  "class": "yogoe",
  "subtype": "Goblin and trickster",
  "tagline": "Hook line, at most 10 words.",
  "definition": "One encyclopedic sentence: what it is.",
  "summary": "Two sentences for archive cards, at most 45 words.",
  "tradition": "Oral tradition",
  "origin_axis": "object",
  "disposition": "Ambivalent",
  "danger": 2,
  "domain": "village",
  "facts": {
    "Also called": "…",
    "Era": "…",
    "Region": "…",
    "Haunts": "…",
    "Appearance": "…",
    "Wards & remedies": "…"
  },
  "motifs": ["Tricksters", "Fire", "Wealth"],
  "sections": [
    { "heading": "Section heading", "paragraphs": ["…", "…"] }
  ],
  "signs": ["How its presence shows up in the tellings (3–4 short items)"],
  "responses": ["What people in the tellings / practice do about it (2–4 short items)"],
  "archive_note": "",
  "related": ["gumiho", "bujeok"],
  "sources": [{ "title": "…", "publisher": "…", "url": "…" }],
  "caption": "Caption for the entry illustration."
}
```

Field notes
- `class` — one of: `gwisin` (ghosts of the human dead), `sin` (gods and guardian spirits), `yogoe` (monsters, shapeshifters and sacred beasts), `demons` (demonic beings from Buddhist / foreign tradition), `forces` (sal, taboo, curses, land — impersonal forces and tale-types), `rites` (rites, wards and ritual objects), `fiction` (original fiction).
- `tradition` — short source-type label, e.g. Oral tradition, Folk belief, Ritual tradition, Buddhist tradition, Modern legend, Geomancy, Historical curse belief, Ritual narrative, Original fiction.
- `origin_axis` — where the being comes from: `human-dead`, `divine`, `animal`, `object` (made or transformed things), `foreign` (imported through Buddhism etc.), `impersonal` (a force, not a being), `practice` (a rite/object people perform or make), `invented`.
- `disposition` — `Protective`, `Ambivalent`, `Malevolent`, or `Neutral` (for practices/forces where it does not apply).
- `danger` — 0–5 integer (0 for rites/protective practices).
- `domain` — one of `mountain`, `water`, `house`, `village`, `road`, `underworld`, `land`, `body`.
- `facts` — 5–7 key/value pairs; choose keys that fit (beings: Also called, Era, Region, Haunts, Appearance, Wards & remedies; rites: Performed by, When, Region, Key objects, Purpose…). Values short (under ~20 words).
- `sections` — 4–6 sections, 550–850 words total. Good spines for beings: the core tale → appearance & signs → behaviour / what it wants → variants & regional differences → how people respond (ritual, wards) → in modern culture. For rites: what it is for → how it unfolds → objects & symbols → who performs it → today. Headings should be specific and evocative, not generic ("The monk in the cupboard", not "Origins").
- `caption` — describe the illustration as an imagined plate, e.g. "An imagined plate: …".

## Journey file: `content/journeys/<id>.json`

Journeys are guided, chaptered reading experiences. The reader must always know what they are experiencing: what question the journey answers, where they are, what is story vs. what is the documented tradition, and what they learned.

```json
{
  "id": "called-off-the-path",
  "number": 1,
  "title": "Called Off the Path",
  "ko": "길 밖에서 부르는 소리",
  "question": "Why do Korean mountain tales make a familiar voice the most dangerous sound?",
  "summary": "Two to three sentences: what you will experience and learn.",
  "duration": "8 min",
  "setting": "One line: where/when the journey is staged.",
  "how_it_works": "One or two sentences telling the reader the format (each stop = a short scene in your shoes, then what the folklore actually records).",
  "stops": [
    {
      "entity": "changgwi",
      "place": "A pine path below the ridge, dusk",
      "title": "Stop heading",
      "scene": ["Second-person, present-tense scene, 90–150 words total across 1–2 paragraphs. Atmospheric, consistent with the tradition."],
      "lore": ["What the tradition actually records, 70–120 words, factual, hedged."],
      "takeaway": "One sentence the reader should carry forward."
    }
  ],
  "conclusion": { "heading": "…", "paragraphs": ["…", "…"] },
  "next": ["what-the-earth-remembers"]
}
```

4–5 stops per journey.

## v2 direction (supersedes earlier tone notes)

The archive is a bestiary of terror: monsters, demons, the vengeful dead, reapers, curses, black arts and cosmic horrors. It is NOT a guide to worship, faith or wellbeing.

Tone
- Lead with menace: what it does to people, how it hunts, kills, possesses, curses, what its victims looked like afterwards, why people were afraid. Concrete, sensory, unsentimental. Think folk-horror field notes, not heritage brochure.
- Cut consoling framings ("ways communities made grief speakable", "a gentle reminder", "protects the family"). Where a being has a protective side, state it briefly as the price, the bargain, or the thing that fails.
- Accuracy is non-negotiable. The content in content/entities was just fact-checked (logs in content/factcheck/). Do NOT reintroduce removed claims or change corrected facts. Darkness comes from emphasis, selection and framing — and from the dramatised `nightmare` field — never from inventing tradition.
- Section order for beings: the horror (core tale) → how it hunts / signs of it → what it leaves behind (victims, aftermath) → variants → how people fought it (wards) → in modern horror.

Classes (bestiary — beings and black arts only)
- `gwisin` The vengeful dead · `akgwi` Demons and devourers · `yogoe` Monsters and shapeshifters · `reapers` Reapers and wrathful powers (underworld messengers, plague gods, wrathful mountain lords) · `cosmic` Cosmic horrors (sky, eclipse, world-scale omens) · `sorcery` Curses and black arts (gu poison, curse objects, sacrificial lore, sal, dongti) · `fiction`
- `lore` = Rites, wards and guardians: human practices and protective figures. Never a bestiary class.

New field
- `nightmare`: array of 1–2 paragraphs, 90–150 words total, second person, present tense: a short dramatised encounter consistent with the tradition. Rendered with a "Dramatised" label. Required for every non-`lore` entity.
