Koccult: Korean Occult Archive — v3
====================================
Part of Too Into This (https://toointothis.com). Production URL: https://koccult.toointothis.com
Contact: hello@toointothis.com

Run locally
  node build.cjs
  py -m http.server 8000 --bind 127.0.0.1 --directory dist
  open http://localhost:8000/

Deploy: upload the contents of dist/ to the domain root (links are root-relative).

Layout of the project
  content/            All writing, as JSON (edit here, then rebuild)
    SCHEMA.md         Field reference + editorial rules (tradition vs. legend vs. fiction)
    classes.json      The 7 classes, axes (origin / temperament / domain), glossary
    entities/*.json   35 entries + lore pages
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
  about, sources, privacy, terms, journal → page.php / single.php

AdSense
  Ad slots are already placed (leaderboard, in-content after section 2, sidebar).
  They render as dashed placeholders. In build.cjs set SITE.ads.enabled = true and
  fill in client + slot ids; the loader script and <ins> tags are emitted
  automatically. Privacy (/privacy/) and Terms (/terms/) are edited in build.cjs; update
  PRIVACY_DATE / LEGAL_DATE there whenever the text changes (switching ads on, adding a consent banner, moving host).
  SITE_URL sets canonical / Open Graph / sitemap host (default https://koccult.toointothis.com).
  Google Tag Manager GTM-THCX982N is on every page (GTM_ID overrides; GTM_ID=off removes it).
  Configure GA4 inside GTM. Consent mode: ads and analytics granted, except in the EEA, UK and
  Switzerland (CONSENT_REGIONS in build.cjs), where both stay denied until a consent banner grants them.
  GSC_VERIFICATION=<token> adds the Search Console meta tag (or verify toointothis.com by DNS).

Plates (illustrations) — OpenAI Responses API + Batch API
  Key: OPENAI_API_KEY in .env (git-ignored). Prompts: content/image-prompts.json.
  py tools/plates.py one <id>                     render one plate now (test a prompt)
  py tools/plates.py submit [ids...]              queue all unrendered plates as one Batch job
  py tools/plates.py collect                      save plates from finished batches
  py tools/plates.py refine <id> "<instruction>"  iterate on a plate in the same Responses thread
  py tools/plates.py history <id>                 see a plate's prompt/refinement chain
  Then: node build.cjs. Old art is kept in static/img/legacy/ and static/img/versions/.

RAILWAY (production: https://koccult.toointothis.com)
  Railway builds the Dockerfile (railway.json): `node build.cjs`, then `node server.cjs` serves dist/
  on $PORT with directory index, trailing-slash and www redirects, the 404 page, gzip, caching and
  security headers (same rules as the generated .htaccess). Health check: GET /.
  Local check:  npm run serve   (or: node build.cjs && node server.cjs) → http://localhost:8080/
  1. Railway → New project → Deploy from GitHub repo → shredwarrior/korean-occult-archive, branch main.
     Rename the service to `koccult`.
  2. Variables (all optional; read at build time, so redeploy after changing them):
       SITE_URL=https://koccult.toointothis.com   (default)
       GTM_ID=GTM-THCX982N                        (default; GTM_ID=off removes GTM)
       GSC_VERIFICATION=                          (only if not verifying toointothis.com by DNS)
       ADSENSE_CLIENT=ca-pub-3543566244103973    (default; ADSENSE_CLIENT=off removes AdSense)
       ADSENSE_SLOTS=                             (ad unit ids, once they exist)
  3. Settings → Networking → Generate Domain (test on *.up.railway.app), then + Custom Domain:
     koccult.toointothis.com, keeping the target port Railway detects (the server listens on $PORT).
     Railway shows a CNAME and a TXT record.
  4. At whoever hosts DNS for toointothis.com (Bluehost if it is registered there): add both records exactly as shown
     (CNAME host `koccult` → the *.up.railway.app target; TXT for verification). Wait for the green check;
     SSL is issued automatically.
  5. Done 21 Dec 2026: the Pages workflow forwards every github.io URL to the same path on the new host
     (override with the GitHub repository variable REDIRECT_TO).
     Later, turn GitHub Pages off.

PUBLISHING (GitHub Pages, being retired)
  Current live site: https://shredwarrior.github.io/korean-occult-archive/
  (moving to Railway at https://koccult.toointothis.com)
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

3D VALLEY — PHASE 1 LOOK (local test, /map-test/ only)
  static/js/valley-hq.js    render pipeline: depth AO, bloom chain, moon shafts, focus blur on the selected
                            creature (or the tilt-shift band), FXAA, display-space grading, grain.
                            No MSAA with the depth texture: on ANGLE/D3D11 that combination renders lit
                            surfaces black. Grade only after converting to display space (linear contrast crushes the night).
  static/js/valley-look.js  textured terrain (splat weights from the bake) and the new water: planar
                            reflection, flow along the river, depth tint, shore lace, moon glint.
  tools/textures.py         ground detail textures (gpt-image-2) → static/textures/*.webp + normal maps.
                            `py tools/textures.py --only-post` redoes the seamless/normal step only.
  tools/bake_terrain.mjs    now also writes 4 splat weights per vertex (rock, path, mud, forest floor).
  static/js/valley-life.js  phase 2: wind on trees and reeds (gusts roll across the valley), ~68k instanced grass
                            tufts on the bake's grassy ground (coloured from it, fade out beyond ~200 units,
                            cleared round each figure), contact shadows and a slow breath for the painted figures.
                            Frame hooks (onFrame) now run last in the loop, just before rendering.
  static/js/valley-play.js  interaction phase: autofocus while zooming (lens focuses on the depth under the pointer),
                            eased arc flights to a picked creature (any drag/wheel takes over), hover glow (HDR colour
                            into the bloom) and figure picking, focus dimming of everything else while a card is open,
                            search ("/" — name, Korean, class, place), minimap with the camera's view (click/drag to go),
                            synthesized ambient sound (wind, water near the river, insects up close, a bell), off by default.
                            Hooks it uses in valley.js: HOOKS.preCam / onSelect / onClose / pick.
  Debug switches on /map-test/: ?noplay ?nolife ?nograss ?notex ?nowater ?norefl ?nohq ?hqdbg=1 (raw scene) 2 (AO) 3 (bloom) 4 (depth)
  Captures: node tools/scene_test/cdp_shot.mjs out.png "http://localhost:8000/map-test/?shot" ["<view js>"] [settle ms]
            waits for the first frame, pins the fire-dog eclipse clear, prints fps and console errors.
            View js gets K = { want, cur, target, camera, PLACES, WS, select, snap }; return a value to print it,
            set K.noSnap = true to leave the camera moving. The screenshot is taken before the fps sample.

ASSET PIPELINE (for anyone experimenting)
  Requirements: Node 20+ (site build, terrain bake, captures), Python 3.11+ with
  `pip install -r requirements.txt` (image tools), Blender 4+ (creature models, optional),
  Microsoft Edge or Chrome (captures, icons). Copy .env.example to .env and add an OpenAI key
  only if you want to generate new art; everything else runs without one.

  What                  Script                               Output
  Plates/sprites/figs   py tools/plates.py …                 static/img/plates, sprites, figures
                        (state in tools/plates-state.json keeps each plate's Responses thread for `refine`)
  Ground textures       py tools/textures.py [--only-post]   static/textures/*.webp (+ normal maps)
  Terrain mesh          node tools/bake_terrain.mjs [step]   static/models/terrain.json + terrain.bin
                        (heights, colours and splat weights sampled from valley.js; rerun after editing it)
  Creature models       blender -b --factory-startup -P tools/blender/creatures.py -- static/models
  Valley props          tools/blender/valley_assets.py (Blender), tools/scene_test/props_gen.py → props.sculta
                        → props.glb (Sculta) → node tools/scene_test/glb2kit.cjs … static/models/test-assets
  Brand raster assets   py tools/brand_assets.py             favicon.ico, img/icons/*, img/og.jpg (build first)
  Screenshots           node tools/scene_test/cdp_shot.mjs out.png <url> [js] [ms]
                        env CDP_W, CDP_H, CDP_MOBILE=1, CDP_FULL=1 (full page)

  Ignored on purpose: .env, dist/, tools/batches/ (≈70 MB of raw Batch API results; regenerate with
  plates.py submit/collect), tools/render-log.json.

ADS AND ANALYTICS (placeholders until IDs are set)
  Build-time environment variables; on GitHub set them as repository variables
  (Settings → Secrets and variables → Actions → Variables) and the Pages workflow passes them in.
    ADSENSE_CLIENT=ca-pub-…        (default ca-pub-3543566244103973) AdSense base loader in every <head> + /ads.txt (site verification, Auto ads)
    ADSENSE_SLOTS=a,b,c,d          leaderboard,inContent,sidebar,footer unit ids: dashed slots become live units
    GTM_ID=GTM-…                   Google Tag Manager container (default GTM-THCX982N; GA4 lives in GTM)
  Unset = HTML comments only, no third-party requests. Review /privacy/ before switching either on.
