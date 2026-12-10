#!/usr/bin/env python3
"""Validate all realm JSON files, image assets, bounds, and portal links."""

import json
import re
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REALMS_DIR = ROOT / "src" / "data" / "realms"
PUBLIC_DIR = ROOT / "public"


def get_image_dimensions(path: Path) -> tuple[int, int]:
    suffix = path.suffix.lower()
    if suffix == ".svg":
        text = path.read_text(encoding="utf-8", errors="ignore")
        w_match = re.search(r'\bwidth=["\'](\d+(?:\.\d+)?)', text)
        h_match = re.search(r'\bheight=["\'](\d+(?:\.\d+)?)', text)
        if w_match and h_match:
            return int(float(w_match.group(1))), int(float(h_match.group(1)))
        vb_match = re.search(
            r'\bviewBox=["\']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)', text
        )
        if vb_match:
            return int(float(vb_match.group(1))), int(float(vb_match.group(2)))
        raise ValueError(f"Could not parse SVG dimensions for {path}")

    with path.open("rb") as f:
        head = f.read(32)

    if suffix == ".png" and head[:8] == b"\x89PNG\r\n\x1a\n":
        w, h = struct.unpack(">II", head[16:24])
        return w, h

    if suffix == ".webp" and head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        chunk = head[12:16]
        if chunk == b"VP8X":
            w = 1 + int.from_bytes(head[24:27], "little")
            h = 1 + int.from_bytes(head[27:30], "little")
            return w, h
        if chunk == b"VP8 ":
            with path.open("rb") as f:
                data = f.read(40)
            w = struct.unpack("<H", data[26:28])[0] & 0x3FFF
            h = struct.unpack("<H", data[28:30])[0] & 0x3FFF
            return w, h
        if chunk == b"VP8L":
            bits = int.from_bytes(head[21:25], "little")
            w = (bits & 0x3FFF) + 1
            h = ((bits >> 14) & 0x3FFF) + 1
            return w, h

    # Fallback to Pillow if available
    try:
        from PIL import Image  # type: ignore

        with Image.open(path) as img:
            return img.size
    except Exception as exc:
        raise ValueError(f"Unsupported or unreadable image {path}: {exc}") from exc


def main() -> int:
    errors: list[str] = []
    seen_pin_ids: set[str] = set()

    json_files = sorted(REALMS_DIR.glob("*.json"))
    if not json_files:
        print("ERROR: No realm JSON files found.", file=sys.stderr)
        return 1

    for json_path in json_files:
        try:
            realm = json.loads(json_path.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"{json_path.name}: invalid JSON ({exc})")
            continue

        maps = realm.get("maps", [])
        map_ids = {m.get("id") for m in maps if m.get("id")}
        default_map_id = realm.get("defaultMapId")
        if default_map_id not in map_ids:
            errors.append(
                f"{json_path.name}: defaultMapId '{default_map_id}' not found in maps"
            )

        for sub_map in maps:
            map_id = sub_map.get("id", "<unknown>")
            rel_img = sub_map.get("imagePath", "").lstrip("/")
            img_path = PUBLIC_DIR / rel_img
            if not rel_img or not img_path.is_file():
                errors.append(
                    f"{json_path.name} ({map_id}): missing imagePath '{sub_map.get('imagePath')}'"
                )
                continue

            dims = sub_map.get("dimensions", [])
            if len(dims) != 2:
                errors.append(f"{json_path.name} ({map_id}): invalid dimensions {dims}")
                continue
            width, height = int(dims[0]), int(dims[1])

            try:
                actual_w, actual_h = get_image_dimensions(img_path)
                if (actual_w, actual_h) != (width, height):
                    errors.append(
                        f"{json_path.name} ({map_id}): dimensions [{width}, {height}] "
                        f"mismatch actual image [{actual_w}, {actual_h}]"
                    )
            except Exception as exc:
                errors.append(f"{json_path.name} ({map_id}): {exc}")

            for pin in sub_map.get("pins", []):
                pin_id = pin.get("id", "<missing>")
                if pin_id in seen_pin_ids:
                    errors.append(f"{json_path.name} ({map_id}): duplicate pin ID '{pin_id}'")
                seen_pin_ids.add(pin_id)

                status = pin.get("coordStatus", "unplaced")
                coords = pin.get("coords", [0, 0])
                if status != "unplaced":
                    x, y = coords[0], coords[1]
                    if not (0 <= x <= width and 0 <= y <= height):
                        errors.append(
                            f"{json_path.name} ({map_id}): pin '{pin_id}' coords {coords} "
                            f"outside bounds [0..{width}, 0..{height}]"
                        )

                if pin.get("type") == "portal":
                    target = pin.get("targetMapId")
                    if not target or target not in map_ids:
                        errors.append(
                            f"{json_path.name} ({map_id}): portal '{pin_id}' "
                            f"has broken targetMapId '{target}'"
                        )

                hint = pin.get("hint", "")
                hygiene_patterns = [
                    (r"  +", "double spaces"),
                    (r"\(\s*\)", "empty parentheses '()'"),
                    (r"\b(?:a|an|the)\s+(?:and|or)\b", "empty template gap ('a/an/the and/or')"),
                    (r"\b(?:a|an|the)\s*[.,]", "dangling article before punctuation"),
                    (r"\boffers the Expression\b", "missing emote name ('offers the Expression')"),
                ]
                for pat, desc in hygiene_patterns:
                    if re.search(pat, hint, re.I):
                        errors.append(
                            f"{json_path.name} ({map_id}): pin '{pin_id}' hint hygiene issue ({desc}): {hint[:90]}"
                        )

    if errors:
        print("VALIDATION FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(f"Validation passed ({len(json_files)} realms, {len(seen_pin_ids)} pins).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
