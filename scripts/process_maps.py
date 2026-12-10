#!/usr/bin/env python3
"""Convert downloaded raw maps into optimized WebP assets (<=4096px) and sync realm JSON dimensions."""

import argparse
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW_MAPS_DIR = ROOT / "raw-data" / "maps"
PUBLIC_MAPS_DIR = ROOT / "public" / "maps"
REALMS_DIR = ROOT / "src" / "data" / "realms"
MAX_DIM = 4096


def process_realm_maps(realm_id: str) -> None:
    realm_json_path = REALMS_DIR / f"{realm_id}.json"
    if not realm_json_path.exists():
        print(f"[process_maps] Skipping {realm_id}: no JSON at {realm_json_path}")
        return

    realm = json.loads(realm_json_path.read_text(encoding="utf-8"))
    PUBLIC_MAPS_DIR.mkdir(parents=True, exist_ok=True)
    changed = False

    for sub_map in realm.get("maps", []):
        map_id = sub_map["id"]
        # Look for raw image matching map_id.* in raw-data/maps/<realm_id>/
        realm_raw_dir = RAW_MAPS_DIR / realm_id
        candidates = list(realm_raw_dir.glob(f"{map_id}.*")) if realm_raw_dir.exists() else []
        if not candidates:
            print(f"[process_maps] No raw map found for {realm_id}/{map_id}, keeping existing {sub_map['imagePath']}")
            continue

        raw_path = candidates[0]
        out_path = PUBLIC_MAPS_DIR / f"{map_id}.webp"

        with Image.open(raw_path) as img:
            if img.mode not in ("RGB", "RGBA"):
                img = img.convert("RGBA")
            w, h = img.size
            if max(w, h) > MAX_DIM:
                scale = MAX_DIM / max(w, h)
                new_w = round(w * scale)
                new_h = round(h * scale)
                img = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
                w, h = new_w, new_h

            img.save(out_path, format="WEBP", quality=88, method=6)

        sub_map["imagePath"] = f"/maps/{map_id}.webp"
        sub_map["dimensions"] = [w, h]
        changed = True
        print(f"[process_maps] {map_id}: {raw_path.name} -> {out_path.name} ({w}x{h})")

    if changed:
        realm_json_path.write_text(
            json.dumps(realm, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        print(f"[process_maps] Updated {realm_json_path.name}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--realm", help="Realm ID to process (e.g. isle)")
    parser.add_argument("--all", action="store_true", help="Process all realms")
    args = parser.parse_args()

    if args.realm:
        process_realm_maps(args.realm)
    elif args.all:
        for p in sorted(REALMS_DIR.glob("*.json")):
            process_realm_maps(p.stem)
    else:
        parser.error("Specify --realm <id> or --all")


if __name__ == "__main__":
    main()
