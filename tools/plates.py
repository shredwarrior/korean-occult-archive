"""Bestiary plates via the OpenAI Responses API (image_generation tool), with Batch for bulk runs.

Commands (run from the project folder):
  py tools/plates.py one <id>                    render one plate now (synchronous) — for testing a prompt
  py tools/plates.py submit [ids...]             queue plates as one Batch job (default: every prompt not yet rendered)
  py tools/plates.py sprites <ids...>            queue transparent cut-out map figures, drawn from each plate
  py tools/plates.py figures [ids...]           narrative map figures from content/sprite-prompts.json, generated now in parallel
  py tools/plates.py collect                     check pending batches; save finished plates
  py tools/plates.py retry                       resubmit only rejected plates, with archive context + permission to rework the scene
  py tools/plates.py refine <id> "<instruction>" iterate on an existing plate ("make the tiger larger, lose the lantern")
  py tools/plates.py history <id>                show the prompt/refinement chain for a plate

Prompts: content/image-prompts.json  [{"id": ..., "prompt": ...}]
Output:  static/img/<id>.webp (the previous plate is kept in static/img/legacy/ or static/img/versions/)
State:   tools/plates-state.json — every plate's response ids, so refinements continue the same thread.
Key:     OPENAI_API_KEY in .env
"""
import base64, json, pathlib, re, shutil, sys, time

ROOT = pathlib.Path(__file__).resolve().parent.parent
PROMPTS = ROOT / "content" / "image-prompts.json"
IMG = ROOT / "static" / "img"
STATE = ROOT / "tools" / "plates-state.json"
WORK = ROOT / "tools" / "batches"

TEXT_MODEL = "gpt-5.4-mini"   # orchestrates the call; the picture itself comes from IMAGE_MODEL
IMAGE_MODEL = "gpt-image-2"
TOOL = {"type": "image_generation", "model": IMAGE_MODEL, "size": "1024x1024", "quality": "high",
        "output_format": "webp", "moderation": "low"}

STYLE = (
    "Dark Korean folk-horror plate in the manner of a Joseon-era ink-wash painting (sumukhwa) on aged, stained hanji paper. "
    "Deep ink blacks and smoky greys with restrained mineral pigments: cinnabar red, dull ochre, faded malachite. "
    "Night, mist, heavy negative space, a sense of dread and something wrong. Painterly brushwork, visible paper grain. "
    "Square composition, the creature or omen is the clear subject. No text, no letters, no calligraphy, no seal, no signature, no border, no frame. "
    "Subject: "
)


def client():
    from openai import OpenAI
    t = (ROOT / ".env").read_text(encoding="utf-8-sig")
    m = re.search(r'OPENAI_API_KEY\s*=\s*"?([^\s"]+)', t)
    if not m:
        sys.exit("OPENAI_API_KEY not found in .env")
    return OpenAI(api_key=m.group(1))


def load(p, default):
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else default


def save_state(s):
    STATE.write_text(json.dumps(s, indent=2), encoding="utf-8")


def prompts():
    return {p["id"]: p["prompt"] for p in load(PROMPTS, [])}


RETRY_CONTEXT = (
    "You are illustrating plates for the Korean Occult Archive, an encyclopedia of Korean folklore, shamanic ritual and "
    "historical curse beliefs. Each plate must be faithful to the documented lore so readers can recognise the being or omen. "
    "A previous attempt at this plate was declined by the image system. Rework the scene so it can be generated while staying "
    "true to the folklore: for example replace a child with a doll or a pair of small shoes, imply an injury instead of showing it, "
    "show a silhouette, a shadow or the aftermath, or move the threat just out of frame. Keep the setting, period details, mood "
    "and the defining motif. Do not add text to the image. Then call the image_generation tool with your reworked description."
)


def body(prompt_text, previous=None, retry=False):
    b = {"model": TEXT_MODEL, "tools": [TOOL], "tool_choice": {"type": "image_generation"}, "store": True}
    if retry:
        b["instructions"] = RETRY_CONTEXT
        b["input"] = STYLE + prompt_text
        return b
    if previous:
        b["previous_response_id"] = previous
        b["input"] = prompt_text
    else:
        b["input"] = "Generate this image exactly as described. " + STYLE + prompt_text
    return b


def extract(resp_dict):
    """Return (base64 image, image_call_id) from a Responses payload (dict)."""
    for item in resp_dict.get("output", []):
        if item.get("type") == "image_generation_call" and item.get("result"):
            return item["result"], item.get("id")
    return None, None


SPRITE_ASK = (
    "Using the attached plate as the reference for this creature's look, paint ONLY the creature (or figure) itself as a "
    "single full-body cut-out for use as a standing figure in a 3D map: the same ink-wash painting style, palette and details, "
    "whole figure visible from head to feet, standing or crouching on nothing, centred, facing three-quarters toward the viewer. "
    "Place the figure on a perfectly flat, uniform, pure magenta background (#FF00FF) filling the whole frame: no gradient, no paper texture, "
    "no ground, no scenery, no cast shadow, no border, no text. Do not use magenta or pink anywhere on the figure itself. "
)
SPRITE_TOOL = {**TOOL, "background": "opaque", "output_format": "png"}  # gpt-image-2 has no transparency: chroma-keyed locally


def cmd_sprites(ids):
    """Queue cut-out map figures (transparent background) for ids, using each entity's current plate as the reference."""
    if not ids:
        sys.exit("Give the ids to make map figures for.")
    WORK.mkdir(exist_ok=True)
    lines = []
    for i in ids:
        img = base64.b64encode((IMG / f"{i}.webp").read_bytes()).decode()
        b = {"model": TEXT_MODEL, "tools": [SPRITE_TOOL], "tool_choice": {"type": "image_generation"}, "store": True,
             "input": [{"role": "user", "content": [{"type": "input_text", "text": SPRITE_ASK + "Creature: " + i.replace('-', ' ')},
                                                    {"type": "input_image", "image_url": f"data:image/webp;base64,{img}"}]}]}
        lines.append(json.dumps({"custom_id": f"sprite:{i}", "method": "POST", "url": "/v1/responses", "body": b}))
    f = WORK / f"sprites-{int(time.time())}.jsonl"; f.write_text("\n".join(lines), encoding="utf-8")
    c = client()
    up = c.files.create(file=open(f, "rb"), purpose="batch")
    bt = c.batches.create(input_file_id=up.id, endpoint="/v1/responses", completion_window="24h", metadata={"project": "korean-occult-archive", "kind": "sprites"})
    pend = load(WORK / "pending.json", []); pend.append({"batch": bt.id, "ids": [f"sprite:{i}" for i in ids], "file": f.name}); (WORK / "pending.json").write_text(json.dumps(pend, indent=2))
    print(f"submitted {len(ids)} map figure(s) as batch {bt.id}")


def cmd_figures(ids):
    """Narrative map figures from content/sprite-prompts.json, run now in parallel (Responses API) for quick iteration.
    Each entry: {id, ref (plate id used as style reference), prompt}. Writes static/img/sprite-<id>.webp."""
    import concurrent.futures as cf
    spec = {s["id"]: s for s in json.loads((ROOT / "content" / "sprite-prompts.json").read_text(encoding="utf-8"))}
    ids = ids or list(spec)
    state, c = load(STATE, {}), client()

    def run(i):
        s = spec[i]; content = [{"type": "input_text", "text": SPRITE_ASK + "Subject (follow this description exactly): " + s["prompt"]}]
        ref = IMG / f"{s.get('ref', i)}.webp"
        if ref.exists():
            content.append({"type": "input_image", "image_url": "data:image/webp;base64," + base64.b64encode(ref.read_bytes()).decode()})
        r = c.responses.create(model=TEXT_MODEL, tools=[SPRITE_TOOL], tool_choice={"type": "image_generation"}, store=True,
                               input=[{"role": "user", "content": content}]).model_dump()
        b64, _ = extract(r)
        if not b64:
            return i, None, json.dumps(r.get("output"))[:300]
        write_plate(f"sprite:{i}", b64)
        return i, r["id"], None

    with cf.ThreadPoolExecutor(6) as ex:
        for f in cf.as_completed([ex.submit(run, i) for i in ids]):
            try:
                i, rid, err = f.result()
            except Exception as e:
                print("FAIL", repr(e)[:300], flush=True); continue
            if rid:
                record(state, f"sprite:{i}", rid, "figure from sprite-prompts.json"); save_state(state); print("ok", i, flush=True)
            else:
                print("REJECTED", i, err, flush=True)


def chroma_key(raw):
    """Cut a figure out of a flat magenta background: soft alpha edge, magenta spill removed everywhere, cropped and padded."""
    import io
    import numpy as np
    from PIL import Image, ImageFilter
    im = np.asarray(Image.open(io.BytesIO(raw)).convert("RGB")).astype(np.float32)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    magenta = np.minimum(r, b) - g                       # high on the backdrop; ink, grey and ochre stay low
    alpha = np.clip((120 - magenta) / (120 - 30), 0, 1)
    spill = np.clip(magenta, 0, None)                    # remove any pink cast, even inside the figure's edges
    rgb = np.stack([r - spill, g, b - spill], -1).clip(0, 255)
    a_img = Image.fromarray((alpha * 255).astype(np.uint8), "L").filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.6))
    out = Image.fromarray(rgb.astype(np.uint8), "RGB"); out.putalpha(a_img)
    box = out.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
    if box:
        out = out.crop(box)
    side = max(out.size) + 24
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(out, ((side - out.width) // 2, side - out.height - 12), out)  # feet near the bottom edge
    buf = io.BytesIO(); canvas.resize((512, 512), Image.LANCZOS).save(buf, "WEBP", quality=90); return buf.getvalue()


def write_plate(i, b64):
    out = IMG / f"{i.replace('sprite:', 'sprite-')}.webp"
    if out.exists():
        legacy = IMG / "legacy" / out.name
        if not legacy.exists():  # first replacement: keep the original prototype art
            legacy.parent.mkdir(exist_ok=True)
            shutil.move(str(out), legacy)
        else:                    # later replacements: keep numbered versions
            vdir = IMG / "versions"; vdir.mkdir(exist_ok=True)
            shutil.move(str(out), vdir / f"{out.stem}.{int(time.time())}.webp")   # out.stem: no ":" (Windows reads it as a stream)
    raw = base64.b64decode(b64)
    if i.startswith("sprite:"):
        raw = chroma_key(raw)
    out.write_bytes(raw)


def record(state, i, resp_id, note):
    e = state.setdefault(i, {"history": []})
    e["status"], e["response_id"] = "ok", resp_id
    e["history"].append({"response_id": resp_id, "note": note, "at": time.strftime("%Y-%m-%d %H:%M")})


def cmd_one(i):
    p = prompts()
    if i not in p:
        sys.exit(f"No prompt for {i}")
    state = load(STATE, {})
    t0 = time.time()
    r = client().responses.create(**body(p[i])).model_dump()
    b64, _ = extract(r)
    if not b64:
        sys.exit(f"No image returned: {json.dumps(r.get('output'))[:600]}")
    write_plate(i, b64); record(state, i, r["id"], "initial (sync)"); save_state(state)
    print(f"ok {i} in {time.time() - t0:.0f}s  response={r['id']}")


def cmd_retry():
    """Resubmit only the plates whose last attempt errored, with archive context and permission to rework the scene."""
    state = load(STATE, {})
    bad = [i for i, e in state.items() if e.get("status") == "error"]
    if not bad:
        return print("No rejected plates.")
    print("Retrying with context:", ", ".join(bad))
    cmd_submit(bad, retry=True)


def cmd_submit(ids, retry=False):
    p, state = prompts(), load(STATE, {})
    todo = ids or [i for i in p if state.get(i, {}).get("status") != "ok"]
    missing = [i for i in todo if i not in p]
    if missing:
        sys.exit(f"No prompt for: {missing}")
    if not todo:
        return print("Nothing to submit.")
    WORK.mkdir(exist_ok=True)
    f = WORK / f"batch-{int(time.time())}.jsonl"
    f.write_text("\n".join(json.dumps({"custom_id": i, "method": "POST", "url": "/v1/responses", "body": body(p[i], retry=retry)}) for i in todo), encoding="utf-8")
    c = client()
    up = c.files.create(file=open(f, "rb"), purpose="batch")
    b = c.batches.create(input_file_id=up.id, endpoint="/v1/responses", completion_window="24h",
                         metadata={"project": "korean-occult-archive", "kind": "plates"})
    for i in todo:
        state.setdefault(i, {"history": []})["status"] = f"queued:{b.id}"
    save_state(state)
    pend = load(WORK / "pending.json", []); pend.append({"batch": b.id, "ids": todo, "file": f.name}); (WORK / "pending.json").write_text(json.dumps(pend, indent=2))
    print(f"submitted {len(todo)} plate(s) as batch {b.id}: {', '.join(todo)}")


def cmd_collect():
    c, state = client(), load(STATE, {})
    pend = load(WORK / "pending.json", [])
    still = []
    for job in pend:
        b = c.batches.retrieve(job["batch"])
        rc = b.request_counts
        print(f"batch {b.id}: {b.status}  ({rc.completed if rc else '?'}/{rc.total if rc else '?'} done, {rc.failed if rc else '?'} failed)")
        if b.status in ("validating", "in_progress", "finalizing"):
            still.append(job); continue
        for fid in (b.output_file_id, b.error_file_id):
            if not fid:
                continue
            for line in c.files.content(fid).text.splitlines():
                row = json.loads(line); i = row["custom_id"]
                resp = (row.get("response") or {}).get("body") or {}
                b64, _ = extract(resp)
                if b64:
                    write_plate(i, b64); record(state, i, resp.get("id"), f"initial (batch {b.id})")
                    print(f"  ok   {i}")
                else:
                    err = row.get("error") or resp.get("error") or resp.get("output")
                    state.setdefault(i, {"history": []}).update(status="error", error=json.dumps(err)[:500])
                    print(f"  FAIL {i}: {json.dumps(err)[:200]}")
        save_state(state)
    (WORK / "pending.json").write_text(json.dumps(still, indent=2))
    if still:
        print(f"{len(still)} batch(es) still running — run collect again later.")


def cmd_refine(i, instruction):
    state = load(STATE, {})
    prev = state.get(i, {}).get("response_id")
    c = client()
    if prev:
        r = c.responses.create(**body("Revise the previous image. Keep the same style and composition unless told otherwise. " + instruction, previous=prev)).model_dump()
    else:  # plate made outside the Responses flow: send the current image as the starting point
        img = base64.b64encode((IMG / f"{i}.webp").read_bytes()).decode()
        b = body(""); b["input"] = [{"role": "user", "content": [
            {"type": "input_text", "text": "Revise this image. Keep the same style and composition unless told otherwise. " + instruction},
            {"type": "input_image", "image_url": f"data:image/webp;base64,{img}"}]}]
        r = c.responses.create(**b).model_dump()
    b64, _ = extract(r)
    if not b64:
        sys.exit(f"No image returned: {json.dumps(r.get('output'))[:600]}")
    write_plate(i, b64); record(state, i, r["id"], f"refine: {instruction}"); save_state(state)
    print(f"ok {i} refined  response={r['id']}")


def cmd_history(i):
    for h in load(STATE, {}).get(i, {}).get("history", []):
        print(f"{h['at']}  {h['response_id']}  {h['note']}")


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__)
    {"one": lambda: cmd_one(a[1]), "submit": lambda: cmd_submit(a[1:]), "sprites": lambda: cmd_sprites(a[1:]), "figures": lambda: cmd_figures(a[1:]), "collect": cmd_collect,
     "retry": cmd_retry, "refine": lambda: cmd_refine(a[1], a[2]), "history": lambda: cmd_history(a[1])}.get(a[0], lambda: sys.exit(__doc__))()
