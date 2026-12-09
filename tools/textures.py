"""Ground textures for the 3D valley: seamless detail maps the terrain shader multiplies into its baked colours.

  py tools/textures.py [names...]        generate (OpenAI image API), make seamless, derive normal maps
  py tools/textures.py --only-post       redo the seamless/normal step on existing raw images

Writes static/textures/<name>.webp (grey-balanced detail, 512px) and <name>_n.webp (tangent-space normal map).
The albedo is re-centred to mid-grey so it adds texture without shifting the map's colour palette, which stays in the bake.
"""
import sys, io, base64, pathlib, concurrent.futures as cf
import numpy as np
from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "static" / "textures"; RAW = ROOT / "tools" / "batches" / "textures"
sys.path.insert(0, str(ROOT / "tools"))

ASK = ("A perfectly seamless, tileable, top-down orthographic photo texture of {what}. Flat, even, overcast lighting with no shadows "
       "cast across it, no vignette, no perspective, no objects, no text, no border; fine natural detail filling the whole square evenly.")
TEX = {
    "grass": "short wild meadow grass and clover on a Korean mountain valley floor, dense blades, a few dry stems",
    "rock": "weathered grey granite cliff rock with cracks, lichen spots and mineral streaks",
    "earth": "packed dry earth footpath with small pebbles, fine soil and a few dry pine needles",
    "mud": "wet dark river mud and fine silt with small stones, damp sheen, a few reed fragments",
    "forest": "forest floor of fallen pine needles, moss patches, twigs and dark humus",
}


def gen(name):
    from plates import client
    r = client().images.generate(model="gpt-image-2", prompt=ASK.format(what=TEX[name]), size="1024x1024", quality="high")
    RAW.mkdir(parents=True, exist_ok=True)
    (RAW / f"{name}.png").write_bytes(base64.b64decode(r.data[0].b64_json))
    return name


def seamless(a):
    """Wrap-around cross-fade: blend the image with its half-offset copy using a mask that is 1 at the centre and 0 at the edges."""
    h, w = a.shape[:2]
    sh = np.roll(np.roll(a, h // 2, 0), w // 2, 1)
    y, x = np.mgrid[0:h, 0:w]
    m = (1 - np.abs(x / (w - 1) * 2 - 1)) * (1 - np.abs(y / (h - 1) * 2 - 1))
    m = np.clip(m * 2.2, 0, 1)[..., None] ** .8
    return a * m + sh * (1 - m)


def post(name):
    a = np.asarray(Image.open(RAW / f"{name}.png").convert("RGB")).astype(np.float32) / 255
    a = seamless(a)
    a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255   # 512 is plenty at map scale; keeps the set ~1 MB
    blur = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(32))).astype(np.float32) / 255
    a = np.clip(a - blur + blur.mean((0, 1)), 0, 1)                     # remove large-scale light/colour drift
    a = np.clip((a / a.mean((0, 1))) * .5, 0, 1)                        # centre on mid-grey: the shader does colour * detail * 2
    OUT.mkdir(parents=True, exist_ok=True)
    Image.fromarray((a * 255).astype(np.uint8)).save(OUT / f"{name}.webp", quality=80)
    g = a.mean(2); s = 2.0                                              # height from luminance → normals (wrap-around gradients)
    dx = (np.roll(g, -1, 1) - np.roll(g, 1, 1)) * s; dy = (np.roll(g, -1, 0) - np.roll(g, 1, 0)) * s
    n = np.stack([-dx, -dy, np.ones_like(g)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray(((n * .5 + .5) * 255).astype(np.uint8)).save(OUT / f"{name}_n.webp", quality=82)
    print("ok", name, flush=True)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    names = args or list(TEX)
    if "--only-post" not in sys.argv:
        with cf.ThreadPoolExecutor(5) as ex:
            for f in cf.as_completed([ex.submit(gen, n) for n in names]):
                try: print("generated", f.result(), flush=True)
                except Exception as e: print("FAIL", repr(e)[:300], flush=True)
    for n in names:
        if (RAW / f"{n}.png").exists(): post(n)
