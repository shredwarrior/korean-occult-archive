Korean Occult Archive — v2
===========================

Run locally
  node build.cjs
  py -m http.server 8000 --bind 127.0.0.1 --directory dist
  open http://localhost:8000/

Deploy: upload the contents of dist/ to the domain root (links are root-relative).

Layout of the project
  content/            All writing, as JSON (edit here, then rebuild)
    SCHEMA.md         Field reference + editorial rules (tradition vs. legend vs. fiction)
    classes.json      The 7 classes, axes (origin / temperament / domain), glossary
    entities/*.json   30 entries
    journeys/*.json   4 guided journeys
  static/             Copied verbatim into dist/
    css/site.css      One stylesheet, WordPress-style class names
    js/site.js        Menu, archive filters, sortable table, journey stepper
    js/valley.js      The three.js 3D map (WebGL)
    img/, vendor/     Plates, map sprites, three.js
  build.cjs           Generator: templates for every page type + procedural talismans
  dist/               Generated site (do not edit by hand)
  legacy/             The v1 prototype, kept for reference

Page templates (in build.cjs) and their WordPress equivalents
  shell()            header.php + footer.php   (.site-header / .site-content / .site-main / .widget-area / .site-footer)
  home               front-page.php
  /archive/          archive.php               (static cards, JS filtering is an enhancement)
  /entries/<id>/     single.php                (main column + sidebar widgets: plate, infobox)
  /classification/   page-classification.php
  /classification/<class>/  taxonomy.php / category.php
  /journeys/<id>/    single-journey.php        (sophisticated: chaptered stepper)
  /map/              page-map.php              (sophisticated: full-bleed WebGL)
  about, sources, privacy, journal → page.php / single.php

AdSense
  Ad slots are already placed (leaderboard, in-content after section 2, sidebar).
  They render as dashed placeholders. In build.cjs set SITE.ads.enabled = true and
  fill in client + slot ids; the loader script and <ins> tags are emitted
  automatically. A privacy-policy template lives at /privacy/ (review before launch).
  Also set SITE.url for canonical / Open Graph tags.

Plates (illustrations) — OpenAI Responses API + Batch API
  Key: OPENAI_API_KEY in .env (git-ignored). Prompts: content/image-prompts.json.
  py tools/plates.py one <id>                     render one plate now (test a prompt)
  py tools/plates.py submit [ids...]              queue all unrendered plates as one Batch job
  py tools/plates.py collect                      save plates from finished batches
  py tools/plates.py refine <id> "<instruction>"  iterate on a plate in the same Responses thread
  py tools/plates.py history <id>                 see a plate's prompt/refinement chain
  Then: node build.cjs. Old art is kept in static/img/legacy/ and static/img/versions/.

PUBLISHING (GitHub Pages)
  Live site: https://shredwarrior.github.io/korean-occult-archive/
  Every push to main rebuilds and redeploys automatically (.github/workflows/pages.yml).
  The workflow builds with BASE=/korean-occult-archive so links work under the repo sub-path,
  and SITE_URL for canonical/OG tags. Locally, plain `node build.cjs` still builds for the root.
  To publish changes:  git add -A  &&  git commit -m "..."  &&  git push
  .env, tools/batches/ and dist/ are git-ignored: never commit the API key.

KOREAN VERSION (/ko/)
  Every page is also built in Korean under /ko/; the EN / 한국어 switch in the header
  jumps to the same page in the other language.
  Translations live in content/ko/ as overlays with the same shape as the English files
  (entities/<id>.json, journeys/<id>.json, classes.json, map.json for 3D-map place names).
  Only translated fields need to be present; anything missing falls back to English.
  Interface strings are written inline in build.cjs as L('English', '한국어').

3D VALLEY ASSETS (Blender)
  The map's buildings, trees, rocks, gates, bridge and props are modelled procedurally in Blender:
    tools/blender/valley_assets.py  ->  static/models/valley-assets.json + valley-assets.bin
  Rebuild them (Blender 5.3; the last argument is an optional contact-sheet render):
    "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P tools/blender/valley_assets.py -- static/models preview.png
  then run `node build.cjs`. static/js/valley.js loads the kit with no extra libraries.
  View: a diorama on a cut board. Drag turns and tilts it, right-drag (or shift-drag) pans, the wheel zooms toward the pointer
  (the default tilt lowers as you zoom in), Q/E or ⟲ ⟳ turn it in quarter steps, N resets north and tilt, Home shows everything.
  Click empty land to centre it (double-click also zooms in). X toggles x-ray; x-ray switched on by picking an underground or
  water creature switches itself off when the card closes. The world is laid out in design units spread by WS (valley.js):
  use placeD()/lamp() with design coordinates. New map figures: content/sprite-prompts.json, then py tools/plates.py figures [ids].
  Every entry has a map figure (static/img/sprite-<id>.webp); the selected one also stands in the left column beside the card.
  The imugi is a Blender mesh (tools/blender/creatures.py -> static/models/creatures.*) bent along its swim path each frame.
