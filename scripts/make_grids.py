#!/usr/bin/env python3
"""Generate temporary gridded PNG overlays in tmp/ for visual coordinate placement."""

import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
REALMS_DIR = ROOT / "src" / "data" / "realms"
PUBLIC_DIR = ROOT / "public"
TMP_DIR = ROOT / "tmp"


def make_grid_for_realm(realm_id: str) -> None:
    realm_path = REALMS_DIR / f"{realm_id}.json"
    if not realm_path.exists():
        print(f"[make_grids] Missing {realm_path}")
        return

    realm = json.loads(realm_path.read_text(encoding="utf-8"))
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    font = ImageFont.load_default()

    for sub_map in realm.get("maps", []):
        map_id = sub_map["id"]
        rel_img = sub_map["imagePath"].lstrip("/")
        img_path = PUBLIC_DIR / rel_img
        if not img_path.exists() or img_path.suffix.lower() == ".svg":
            print(f"[make_grids] Skipping {map_id} (missing or SVG placeholder: {img_path})")
            continue

        with Image.open(img_path).convert("RGBA") as base:
            w, h = base.size
            overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
            draw = ImageDraw.Draw(overlay)

            # 50px subtle ticks
            for x in range(0, w, 50):
                if x % 100 != 0:
                    draw.line([(x, 0), (x, h)], fill=(255, 255, 255, 24), width=1)
            for y in range(0, h, 50):
                if y % 100 != 0:
                    draw.line([(0, y), (w, y)], fill=(255, 255, 255, 24), width=1)

            # 100px translucent grid lines
            for x in range(0, w, 100):
                alpha = 95 if x % 200 == 0 else 50
                draw.line([(x, 0), (x, h)], fill=(56, 189, 248, alpha), width=1)
            for y in range(0, h, 100):
                alpha = 95 if y % 200 == 0 else 50
                draw.line([(0, y), (w, y)], fill=(56, 189, 248, alpha), width=1)

            # Explicit (x, y) intersection labels every 200px
            for x in range(0, w, 200):
                for y in range(0, h, 200):
                    label = f"({x},{y})"
                    draw.rectangle(
                        [(x + 2, y + 2), (x + 68, y + 15)],
                        fill=(9, 9, 11, 195),
                    )
                    draw.text((x + 4, y + 3), label, fill=(245, 158, 11, 240), font=font)

            combined = Image.alpha_composite(base, overlay).convert("RGB")
            out_path = TMP_DIR / f"grid_{map_id}.png"
            combined.save(out_path, format="PNG")
            print(f"[make_grids] Wrote {out_path} ({w}x{h})")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--realm", help="Realm ID (e.g. isle)")
    parser.add_argument("--all", action="store_true", help="Generate for all realms")
    args = parser.parse_args()

    if args.realm:
        make_grid_for_realm(args.realm)
    elif args.all:
        for p in sorted(REALMS_DIR.glob("*.json")):
            make_grid_for_realm(p.stem)
    else:
        parser.error("Specify --realm <id> or --all")


if __name__ == "__main__":
    main()
