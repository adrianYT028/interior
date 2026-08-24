#!/usr/bin/env python3
"""Download and process every image the AVM Interiors site needs.

Two sources, both CC0 (public domain, no attribution required, commercial use OK):

  * rawpixel.com public-domain photos, discovered through the Openverse API.
    Used for the page photography. Delivered at max 1300px, so they are
    resized/encoded once and written to assets/img/.
  * polyhaven.com CC0 HDRI panoramas (tonemapped JPG). Used for the 360 tours.
    Downsized to 4096x2048 equirectangular, plus a rectilinear crop for the
    tour cards on the Our Work page.

Run:  python3 scripts/fetch_assets.py [--only photos|panos|cards]

These are placeholders. Replace anything in assets/img/ with AVM's own project
photography, keeping the same filenames, and the site picks it up with no code
changes.
"""
from __future__ import annotations

import argparse
import math
import os
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO

from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None

UA = {"User-Agent": "avm-interiors-asset-fetch/1.0"}
IMG_DIR = "assets/img"
PANO_DIR = "assets/img/pano"
CACHE_DIR = "_work/cache"

# --------------------------------------------------------------------------- #
# Page photography — slot -> rawpixel asset id
# --------------------------------------------------------------------------- #
PHOTOS: dict[str, str] = {
    # Home — the 0% -> 100% transformation frames, revealed left to right as you
    # scroll. Ordered raw shell -> drywall -> finished shell -> furnished -> styled.
    "stage-0": "czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvdXB3azYxOTA3ODE0LXdpa2ltZWRpYS1pbWFnZS1rb3dvbmd3Yi5qcGc",
    "stage-25": "cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTExL2ZsNDk5NDI3NjgxODItaW1hZ2UuanBn",
    "stage-50": "czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHg5Njk4ODUtaW1hZ2Uta3d5bnc5aGEuanBn",
    "stage-75": "cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA1L2ZsMTk2ODk3Mjc5MjItaW1hZ2Uta3liZW5oaDQuanBn",
    "stage-100": "czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvZmwxOTY3MDM3MzQ5Ni1pbWFnZS1reWNqdWdlci5qcGc",
    # About
    "about-hero": "czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHgxMzc0NDc3LWltYWdlLWt3dnh6dHM3LWt3dnlueHV1LmpwZw",
    "about-hero-2": "czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHgxMDY3MjM1LWltYWdlLWt3dndkamgzLmpwZw",
    "about-hero-3": "cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL2lzMTU3NjAtaW1hZ2Uta3d2d3ZwcGsuanBn",
    "about-hero-4": "czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHgxMjczNjAzLWltYWdlLWt3dnkwOHJnLmpwZw",
    "about-who": "czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvZmwxOTY3MDY2MjI3Ni1pbWFnZS1reWJlbXM2Yy5qcGc",
    "about-client": "czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHgxMjg2OTA0LWltYWdlLWt3eXFxeHQyLmpwZw",
    "about-closing": "czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHg5OTQwNTYtaW1hZ2Uta3d2eDg2MGouanBn",
    # Our Work
    "work-hero": "czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvZmwxOTUxMDA3MzUwOS1pbWFnZS1reWNqdXlvbS5qcGc",
    "work-planning": "czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvZnJsaXZpbmdfcm9vbV93b29kX2Zsb29yLWltYWdlLWt5Y2dmbHgzLmpwZw",
    "work-interior": "czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHgxMDY3MjM3LWltYWdlLWt3dnk0NHJsLmpwZw",
    "work-3d": "czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHUyMzM1MTgwLWltYWdlLWt3dndpYmE1LmpwZw",
    "work-valuers": "cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL2ZsMzY0NjY1NzIzNDQtaW1hZ2Uta3liZWk2d3cuanBn",
    "work-landscape": "czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvZmwzNjkwNDA3NTkyMC1pbWFnZS1reWJlam5xYS5qcGc",
}

# --------------------------------------------------------------------------- #
# 360 tours — poly haven HDRI slugs, and which one fronts each tour card
# --------------------------------------------------------------------------- #
PANOS = [
    # Tour 1 — Residential Lounge
    "wooden_lounge",
    "glasshouse_interior",
    "kiara_interior",
    # Tour 2 — Restaurant & Cafe (warm_restaurant ships a real night exposure too)
    "warm_restaurant",
    "warm_restaurant_night",
    "comfy_cafe",
    # Tour 3 — Heritage Hall
    "mirrored_hall",
    "ballroom",
    "entrance_hall",
]

# tour card slug -> (panorama, yaw degrees, pitch degrees)
TOUR_CARDS = {
    "tour-residential-lounge": ("wooden_lounge", 180, -4),
    "tour-restaurant-cafe": ("warm_restaurant", 180, -4),
    "tour-heritage-hall": ("mirrored_hall", 180, -4),
}

PANO_W, PANO_H = 4096, 2048
PHOTO_MAX_W = 1600


def fetch(url: str, cache_key: str) -> bytes:
    os.makedirs(CACHE_DIR, exist_ok=True)
    path = os.path.join(CACHE_DIR, cache_key)
    if os.path.exists(path) and os.path.getsize(path) > 1024:
        return open(path, "rb").read()
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=600) as r:
        data = r.read()
    with open(path, "wb") as fh:
        fh.write(data)
    return data


def do_photo(item: tuple[str, str]) -> str:
    """rawpixel's only watermark-free delivery preset is `editor_1024`, so every
    photo arrives at 1024px and is upscaled once with a light unsharp pass —
    that reads better than letting the browser stretch it."""
    slot, asset_id = item
    out = os.path.join(IMG_DIR, f"{slot}.jpg")
    try:
        raw = fetch(f"https://images.rawpixel.com/editor_1024/{asset_id}.jpg", f"rp-{slot}.jpg")
        img = Image.open(BytesIO(raw)).convert("RGB")
        if img.width != PHOTO_MAX_W:
            img = img.resize((PHOTO_MAX_W, round(img.height * PHOTO_MAX_W / img.width)), Image.LANCZOS)
            img = img.filter(ImageFilter.UnsharpMask(radius=1.2, percent=85, threshold=3))
        img.save(out, "JPEG", quality=80, optimize=True, progressive=True)
        return f"  ok  {out}  {img.width}x{img.height}"
    except Exception as exc:  # noqa: BLE001
        return f"  !!  {out}: {exc}"


def do_pano(slug: str) -> str:
    out = os.path.join(PANO_DIR, f"{slug}.jpg")
    try:
        url = f"https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/{slug}.jpg"
        raw = fetch(url, f"ph-{slug}.jpg")
        img = Image.open(BytesIO(raw)).convert("RGB").resize((PANO_W, PANO_H), Image.LANCZOS)
        img.save(out, "JPEG", quality=72, optimize=True, progressive=True)
        return f"  ok  {out}  {PANO_W}x{PANO_H}  ({len(raw) // 1024}KB source)"
    except Exception as exc:  # noqa: BLE001
        return f"  !!  {out}: {exc}"


def equirect_to_perspective(pano: Image.Image, yaw_deg: float, pitch_deg: float,
                            fov_deg: float, w: int, h: int) -> Image.Image:
    """Reproject an equirectangular panorama into a normal rectilinear view.

    Used so the tour cards show an undistorted still of the first location
    rather than a stretched slice of the panorama.
    """
    src = pano.load()
    sw, sh = pano.size
    out = Image.new("RGB", (w, h))
    dst = out.load()

    f = (w / 2) / math.tan(math.radians(fov_deg) / 2)
    yaw, pitch = math.radians(yaw_deg), math.radians(pitch_deg)
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)

    for py in range(h):
        vy = (py - h / 2)
        for px in range(w):
            vx = (px - w / 2)
            # Camera-space ray, then pitch then yaw.
            x, y, z = vx, vy, f
            y2, z2 = y * cp - z * sp, y * sp + z * cp
            x3, z3 = x * cy + z2 * sy, -x * sy + z2 * cy
            n = math.sqrt(x3 * x3 + y2 * y2 + z3 * z3)
            x3, y2, z3 = x3 / n, y2 / n, z3 / n
            u = (math.atan2(x3, z3) / (2 * math.pi) + 0.5) * (sw - 1)
            v = (math.asin(max(-1.0, min(1.0, y2))) / math.pi + 0.5) * (sh - 1)
            dst[px, py] = src[int(u), int(v)]
    return out


def do_card(item) -> str:
    slug, (pano_slug, yaw, pitch) = item
    out = os.path.join(IMG_DIR, f"{slug}.jpg")
    src = os.path.join(PANO_DIR, f"{pano_slug}.jpg")
    try:
        pano = Image.open(src).convert("RGB")
        view = equirect_to_perspective(pano, yaw, pitch, 80, 1280, 800)
        view.save(out, "JPEG", quality=82, optimize=True, progressive=True)
        return f"  ok  {out}  1280x800  (from {pano_slug})"
    except Exception as exc:  # noqa: BLE001
        return f"  !!  {out}: {exc}"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=["photos", "panos", "cards"], action="append")
    args = ap.parse_args()
    steps = args.only or ["photos", "panos", "cards"]

    os.makedirs(IMG_DIR, exist_ok=True)
    os.makedirs(PANO_DIR, exist_ok=True)

    if "photos" in steps:
        print(f"photos ({len(PHOTOS)}) -> {IMG_DIR}")
        with ThreadPoolExecutor(max_workers=6) as ex:
            for line in ex.map(do_photo, PHOTOS.items()):
                print(line)

    if "panos" in steps:
        print(f"\npanoramas ({len(PANOS)}) -> {PANO_DIR}")
        with ThreadPoolExecutor(max_workers=4) as ex:
            for line in ex.map(do_pano, PANOS):
                print(line)

    if "cards" in steps:
        print(f"\ntour cards ({len(TOUR_CARDS)}) -> {IMG_DIR}")
        with ThreadPoolExecutor(max_workers=4) as ex:
            for line in ex.map(do_card, TOUR_CARDS.items()):
                print(line)

    return 0


if __name__ == "__main__":
    sys.exit(main())
