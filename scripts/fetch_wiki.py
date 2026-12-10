#!/usr/bin/env python3
"""
Fetch Sky: Children of the Light wiki pages & map images via MediaWiki API.
Caches all responses in raw-data/ with 1s rate limiting and exponential backoff.
Parses Children_of_Light, Regular_Spirits, and realm spirit pages via mwparserfromhell
without overwriting any existing "verified" pin coordinates.
"""

import argparse
import json
import re
import time
from pathlib import Path
from typing import Any
from urllib.parse import quote

import mwparserfromhell
import requests

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "raw-data"
PAGES_CACHE_DIR = RAW_DIR / "pages"
IMAGEINFO_CACHE_DIR = RAW_DIR / "imageinfo"
RAW_MAPS_DIR = RAW_DIR / "maps"
REALMS_DIR = ROOT / "src" / "data" / "realms"

API_URL = "https://sky-children-of-the-light.fandom.com/api.php"
WIKI_BASE = "https://sky-children-of-the-light.fandom.com/wiki/"
HEADERS = {
    "User-Agent": "SkyAtlasBuilder/1.0 (Static Interactive Map Project; polite 1rps)"
}

REALM_CONFIG: dict[str, dict[str, Any]] = {
    "isle": {
        "name": "Isle of Dawn",
        "order": 1,
        "wiki_page": "Isle_of_Dawn",
        "map_page": "Map:Isle of Dawn",
        "default_map_id": "isle_main",
        "wl_section": "Isle of Dawn",
        "regular_aliases": ["Isle of Dawn", "Isle"],
    },
    "prairie": {
        "name": "Daylight Prairie",
        "order": 2,
        "wiki_page": "Daylight_Prairie",
        "map_page": "Map:Daylight Prairie",
        "default_map_id": "prairie_main",
        "wl_section": "Daylight Prairie",
        "regular_aliases": ["Daylight Prairie", "Prairie"],
    },
    "forest": {
        "name": "Hidden Forest",
        "order": 3,
        "wiki_page": "Hidden_Forest",
        "map_page": "Map:Hidden Forest",
        "default_map_id": "forest_main",
        "wl_section": "Hidden Forest",
        "regular_aliases": ["Hidden Forest", "Forest"],
    },
    "valley": {
        "name": "Valley of Triumph",
        "order": 4,
        "wiki_page": "Valley_of_Triumph",
        "map_page": "Map:Valley of Triumph",
        "default_map_id": "valley_main",
        "wl_section": "Valley of Triumph",
        "regular_aliases": ["Valley of Triumph", "Valley"],
    },
    "wasteland": {
        "name": "Golden Wasteland",
        "order": 5,
        "wiki_page": "Golden_Wasteland",
        "map_page": "Map:Golden Wasteland",
        "default_map_id": "wasteland_main",
        "wl_section": "Golden Wasteland",
        "regular_aliases": ["Golden Wasteland", "Wasteland"],
    },
    "vault": {
        "name": "Vault of Knowledge",
        "order": 6,
        "wiki_page": "Vault_of_Knowledge",
        "map_page": "Map:Vault of Knowledge",
        "default_map_id": "vault_main",
        "wl_section": "Vault of Knowledge",
        "regular_aliases": ["Vault of Knowledge", "Vault"],
    },
    "eden": {
        "name": "Eye of Eden",
        "order": 7,
        "wiki_page": "Eye_of_Eden",
        "map_page": "Map:Eye of Eden",
        "default_map_id": "eden_main",
        "wl_section": "Eye of Eden",
        "regular_aliases": ["Eye of Eden", "Eden"],
    },
}

_last_request_ts = 0.0


def rate_limited_get(
    params: dict[str, str] | None = None, url: str = API_URL
) -> requests.Response:
    global _last_request_ts
    max_retries = 4
    for attempt in range(max_retries):
        elapsed = time.monotonic() - _last_request_ts
        if elapsed < 1.0:
            time.sleep(1.0 - elapsed)
        _last_request_ts = time.monotonic()

        try:
            resp = requests.get(url, params=params, headers=HEADERS, timeout=25)
            if resp.status_code in (429, 500, 502, 503, 504):
                wait = 2 ** (attempt + 1)
                print(f"[wiki] HTTP {resp.status_code}, retrying in {wait}s...")
                time.sleep(wait)
                continue
            resp.raise_for_status()
            return resp
        except requests.RequestException as exc:
            if attempt == max_retries - 1:
                raise
            wait = 2 ** (attempt + 1)
            print(f"[wiki] Request error ({exc}), retrying in {wait}s...")
            time.sleep(wait)
    raise RuntimeError("Unreachable")


def fetch_page(page_title: str, refresh: bool = False) -> dict[str, Any]:
    PAGES_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    safe_name = re.sub(r"[^A-Za-z0-9._-]+", "_", page_title)
    cache_path = PAGES_CACHE_DIR / f"{safe_name}.json"

    if cache_path.exists() and not refresh:
        return json.loads(cache_path.read_text(encoding="utf-8"))

    print(f"[wiki] Fetching page: {page_title}")
    resp = rate_limited_get(
        {
            "action": "parse",
            "page": page_title,
            "prop": "wikitext|images",
            "format": "json",
            "redirects": "1",
        }
    )
    data = resp.json()
    if "error" in data:
        raise RuntimeError(f"Wiki API error for {page_title}: {data['error']}")
    cache_path.write_text(
        json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return data


def resolve_image_url(filename: str, refresh: bool = False) -> str | None:
    IMAGEINFO_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    safe_name = re.sub(r"[^A-Za-z0-9._-]+", "_", filename)
    cache_path = IMAGEINFO_CACHE_DIR / f"{safe_name}.json"

    if cache_path.exists() and not refresh:
        data = json.loads(cache_path.read_text(encoding="utf-8"))
    else:
        print(f"[wiki] Resolving imageinfo: {filename}")
        resp = rate_limited_get(
            {
                "action": "query",
                "titles": f"File:{filename}",
                "prop": "imageinfo",
                "iiprop": "url",
                "format": "json",
            }
        )
        data = resp.json()
        cache_path.write_text(
            json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8"
        )

    pages = data.get("query", {}).get("pages", {})
    for page in pages.values():
        info = page.get("imageinfo", [])
        if info and "url" in info[0]:
            return info[0]["url"]
    return None


def download_image(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        return
    print(f"[wiki] Downloading map image -> {dest.resolve().relative_to(ROOT)}")
    resp = rate_limited_get(url=url)
    dest.write_bytes(resp.content)


def _template_replacement(tpl: mwparserfromhell.nodes.Template) -> str | None:
    name = tpl.name.strip().lower()

    if name.startswith("#"):
        return ""

    def get_param(key: str | int) -> str:
        if tpl.has(key):
            return str(tpl.get(key).value).strip()
        return ""

    if name == "emote":
        return get_param("label") or get_param(1) or "Emote"
    if name == "spirit item":
        return get_param("label") or get_param(2) or get_param(1) or "Item"
    if name == "spirit":
        return get_param("label") or get_param(1)
    if name == "season icon":
        return get_param("label") or get_param(1)
    if name == "music sheet":
        return get_param("label") or f"Music Sheet {get_param(1)}".strip()
    if name == "icon":
        return get_param("label") or ""
    if name == "cost":
        val = get_param(1)
        cur = get_param(2)
        return f"{val} {cur}".strip()
    if name in ("v", "version"):
        return get_param(1)
    return None


def clean_wikitext(text: str) -> str:
    # Remove <ref>...</ref> and <ref .../> and stray <div>/</div>
    text = re.sub(r"<ref[^>]*>.*?</ref>", "", text, flags=re.S)
    text = re.sub(r"<ref[^>]*/\s*>", "", text)
    text = re.sub(r"</?div[^>]*>", "", text, flags=re.I)
    # Remove parser functions like {{#var:...}} or {{#ev:...}}
    text = re.sub(r"\{\{#[^}]+\}\}", "", text)

    # Resolve inline templates before strip_code()
    for _ in range(3):
        code = mwparserfromhell.parse(text)
        replaced = False
        for tpl in code.filter_templates(recursive=False):
            rep = _template_replacement(tpl)
            if rep is not None:
                code.replace(tpl, rep)
                replaced = True
        text = str(code)
        if not replaced:
            break

    parsed = mwparserfromhell.parse(text)
    stripped = parsed.strip_code().strip()
    stripped = re.sub(r"\(\s*\)", "", stripped)
    stripped = re.sub(r"\s+", " ", stripped).strip()
    stripped = re.sub(r"\s+([.,;:])", r"\1", stripped)
    return stripped


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")


def wiki_url_for(title: str) -> str:
    return WIKI_BASE + quote(title.replace(" ", "_"))


def parse_wl_for_realm(col_page: dict[str, Any], realm_id: str, section_title: str) -> list[dict[str, Any]]:
    wt = col_page.get("parse", {}).get("wikitext", {}).get("*", "")
    code = mwparserfromhell.parse(wt)

    target_section = None
    for sec in code.get_sections(levels=[2]):
        headings = sec.filter_headings()
        if headings and section_title.lower() in clean_wikitext(str(headings[0].title)).lower():
            target_section = sec
            break

    if target_section is None:
        return []

    pins: list[dict[str, Any]] = []
    current_subarea = section_title

    for sub in target_section.get_sections(levels=[2, 3], include_lead=True):
        headings = sub.filter_headings()
        if headings:
            h_text = clean_wikitext(str(headings[0].title))
            # Strip trailing () from template placeholders like "Dawn Circle ()"
            h_text = re.sub(r"\(\s*\)$", "", h_text).strip()
            if h_text and h_text.lower() != section_title.lower():
                current_subarea = h_text
        else:
            current_subarea = section_title

        for line in str(sub).splitlines():
            m = re.match(r"^\*\s*'''([^']+)'''\s*:?\s*(.+)$", line.strip())
            if not m:
                continue
            label = clean_wikitext(m.group(1))
            if "WL" not in label and "Child of Light" not in label:
                continue
            hint = clean_wikitext(m.group(2))
            num_m = re.search(r"(\d+)", label)
            num_str = f"{int(num_m.group(1)):02d}" if num_m else slugify(label)
            pin_id = f"{realm_id}_wl_{num_str}"

            pins.append(
                {
                    "id": pin_id,
                    "type": "winged_light",
                    "subArea": current_subarea,
                    "name": label,
                    "coords": [0, 0],
                    "coordStatus": "unplaced",
                    "hint": hint,
                    "wikiUrl": wiki_url_for("Children_of_Light") + f"#{quote(section_title.replace(' ', '_'))}",
                }
            )

    # Deduplicate in case lead/sub-sections overlap
    dedup: dict[str, dict[str, Any]] = {}
    for p in pins:
        dedup[p["id"]] = p
    return list(dedup.values())


def parse_regular_spirits(reg_page: dict[str, Any], aliases: list[str]) -> dict[str, dict[str, str]]:
    wt = reg_page.get("parse", {}).get("wikitext", {}).get("*", "")
    code = mwparserfromhell.parse(wt)
    results: dict[str, dict[str, str]] = {}

    alias_lower = {a.lower() for a in aliases}

    for tbl in code.filter_tags(matches=lambda t: t.tag == "table"):
        pass

    # Parse wikitable rows manually via mwparserfromhell nodes
    for line in wt.splitlines():
        if line.startswith("|-") or line.startswith("{|") or line.startswith("|}") or line.startswith("!"):
            continue

    # Split into rows by |-
    rows = re.split(r"\n\|-[^\n]*\n", wt)
    for row in rows:
        cells = [c.strip() for c in re.split(r"\n[|!]\s*", "\n" + row) if c.strip()]
        if len(cells) < 4:
            continue
        name = clean_wikitext(cells[0])
        realm_cell = clean_wikitext(cells[1])
        if not name or name.lower() == "subtotal":
            continue
        if realm_cell.lower() not in alias_lower:
            continue
        expr_type = clean_wikitext(cells[3]) if len(cells) > 3 else ""
        results[name] = {
            "name": name,
            "exprType": expr_type,
        }

    return results


def fetch_spirit_details(spirit_name: str, default_subarea: str, refresh: bool = False) -> dict[str, str]:
    page = fetch_page(spirit_name.replace(" ", "_"), refresh=refresh)
    wt = page.get("parse", {}).get("wikitext", {}).get("*", "")
    code = mwparserfromhell.parse(wt)

    season = ""
    location = default_subarea
    spirit_type = ""
    emote_name = ""

    for tpl in code.filter_templates():
        tpl_name = tpl.name.strip().lower()
        if tpl_name == "spirit infobox":
            if tpl.has("season"):
                season = clean_wikitext(str(tpl.get("season").value))
            if tpl.has("location"):
                loc_val = clean_wikitext(str(tpl.get("location").value))
                if loc_val:
                    location = loc_val
            if tpl.has("type"):
                spirit_type = clean_wikitext(str(tpl.get("type").value))
        elif tpl_name == "emote" and not emote_name:
            if tpl.has(1):
                emote_name = clean_wikitext(str(tpl.get(1).value))

    hint = ""
    mem_m = re.search(r"==\s*Memory\s*==\s*(.*?)(?=\n==)", wt, re.S)
    if mem_m:
        raw_mem = clean_wikitext(mem_m.group(1))
        # Strip leading video guide label if present
        raw_mem = re.sub(r"^(?:Video Guide\s*)+", "", raw_mem, flags=re.I).strip()
        # Keep first 2-3 sentences focused on physical location
        sentences = re.split(r"(?<=[.!?])\s+", raw_mem)
        loc_sentences = [
            s for s in sentences
            if s and "collectible" not in s.lower() and "offered by this spirit" not in s.lower()
        ]
        hint = " ".join(loc_sentences[:3]).strip()

    if not hint:
        sum_m = re.search(r'<section begin="Summary"\s*/>(.*?)<section end="Summary"\s*/>', wt, re.S)
        if sum_m:
            raw_sum = clean_wikitext(sum_m.group(1))
            sentences = re.split(r"(?<=[.!?])\s+", raw_sum)
            loc_sentences = [
                s for s in sentences
                if s
                and "collectible" not in s.lower()
                and "offered by this spirit" not in s.lower()
            ]
            hint = " ".join(loc_sentences).strip()

    return {
        "season": season,
        "location": location,
        "type": spirit_type,
        "emote": emote_name or spirit_name,
        "hint": hint,
    }


def extract_realm_spirits(
    realm_id: str,
    realm_page: dict[str, Any],
    regular_map: dict[str, dict[str, str]],
    default_subarea: str,
    refresh: bool = False,
) -> list[dict[str, Any]]:
    wt = realm_page.get("parse", {}).get("wikitext", {}).get("*", "")
    seen_names: list[str] = []

    def add_name(raw_name: str) -> None:
        sp_name = raw_name.split("|", 1)[0].strip()
        if sp_name and sp_name not in seen_names:
            seen_names.append(sp_name)

    for m in re.finditer(r"\{\{Spirit\|([^}|]+)", wt):
        add_name(m.group(1))

    # Also parse bulleted lists like "* 4 [[Seasonal Spirits]] ({{Emote|Anxious Angler}}[[Anxious Angler]], ...)"
    for line in wt.splitlines():
        if re.search(r"^\*\s*\d+\s*\[\[(?:Regular|Seasonal) Spirits?\]\]", line.strip(), re.I):
            for m in re.finditer(r"\{\{Emote\|([^}|]+)", line):
                add_name(m.group(1))
            for m in re.finditer(r"\[\[([^\]|#]+)(?:\|[^\]]+)?\]\]", line):
                cand = m.group(1).strip()
                if "spirit" not in cand.lower():
                    add_name(cand)

    pins: list[dict[str, Any]] = []
    for sp_name in seen_names:
        details = fetch_spirit_details(sp_name, default_subarea, refresh=refresh)
        is_regular = sp_name in regular_map or details["type"].lower() == "regular"
        pin_type = "regular_spirit" if is_regular else "seasonal_spirit"
        pin_id = f"{realm_id}_sp_{slugify(sp_name)}"

        pin: dict[str, Any] = {
            "id": pin_id,
            "type": pin_type,
            "subArea": details["location"] or default_subarea,
            "name": sp_name,
            "coords": [0, 0],
            "coordStatus": "unplaced",
            "hint": details["hint"] or f"Found in {default_subarea}.",
            "emote": details["emote"],
            "wikiUrl": wiki_url_for(sp_name),
        }
        if not is_regular and details["season"]:
            pin["season"] = details["season"]
        pins.append(pin)

    return pins


def merge_preserving_verified(
    existing_realm: dict[str, Any] | None,
    new_pins: list[dict[str, Any]],
    realm_id: str,
    cfg: dict[str, Any],
) -> dict[str, Any]:
    existing_by_id: dict[str, tuple[str, dict[str, Any]]] = {}
    existing_maps = existing_realm.get("maps", []) if existing_realm else []
    for m in existing_maps:
        for p in m.get("pins", []):
            existing_by_id[p["id"]] = (m["id"], p)

    default_map_id = cfg["default_map_id"]
    pins_by_map: dict[str, list[dict[str, Any]]] = {}
    for m in existing_maps:
        pins_by_map[m["id"]] = []
    if default_map_id not in pins_by_map:
        pins_by_map[default_map_id] = []

    seen_new_ids: set[str] = set()
    for pin in new_pins:
        seen_new_ids.add(pin["id"])
        prev_entry = existing_by_id.get(pin["id"])
        target_map_id = default_map_id
        if prev_entry:
            prev_map_id, prev = prev_entry
            target_map_id = prev_map_id
            if prev.get("coordStatus") in ("verified", "vision_draft"):
                pin["coords"] = prev["coords"]
                pin["coordStatus"] = prev["coordStatus"]
        pins_by_map.setdefault(target_map_id, []).append(pin)

    # Preserve any custom/portal pins not from wiki
    for m in existing_maps:
        for p in m.get("pins", []):
            if p["id"] not in seen_new_ids and (
                p.get("type") == "portal" or "_custom_" in p["id"]
            ):
                pins_by_map[m["id"]].append(p)

    if existing_maps:
        out_maps = []
        for m in existing_maps:
            out_maps.append({**m, "pins": pins_by_map.get(m["id"], [])})
    else:
        out_maps = [
            {
                "id": default_map_id,
                "label": cfg["name"],
                "imagePath": f"/maps/placeholder_{realm_id}.svg",
                "dimensions": [1600, 1200],
                "pins": pins_by_map[default_map_id],
            }
        ]

    return {
        "id": realm_id,
        "name": cfg["name"],
        "order": cfg["order"],
        "defaultMapId": existing_realm.get("defaultMapId", default_map_id)
        if existing_realm
        else default_map_id,
        "maps": out_maps,
    }


def download_realm_base_map(realm_id: str, cfg: dict[str, Any], refresh: bool = False) -> None:
    map_page = fetch_page(cfg["map_page"], refresh=refresh)
    wt = map_page.get("parse", {}).get("wikitext", {}).get("*", "")
    try:
        map_json = json.loads(wt)
        map_image_name = map_json.get("mapImage")
    except json.JSONDecodeError:
        m = re.search(r'"mapImage"\s*:\s*"([^"]+)"', wt)
        map_image_name = m.group(1) if m else None

    if not map_image_name:
        print(f"[wiki] Warning: no mapImage found in {cfg['map_page']}")
        return

    url = resolve_image_url(map_image_name, refresh=refresh)
    if not url:
        print(f"[wiki] Warning: could not resolve URL for {map_image_name}")
        return

    ext = Path(map_image_name).suffix.lower() or ".jpg"
    dest = RAW_MAPS_DIR / realm_id / f"{cfg['default_map_id']}{ext}"
    download_image(url, dest)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--realm", help="Realm ID (e.g. isle)")
    parser.add_argument("--all", action="store_true", help="Fetch all 7 realms")
    parser.add_argument("--refresh", action="store_true", help="Ignore cache")
    args = parser.parse_args()

    if not args.realm and not args.all:
        parser.error("Specify --realm <id> or --all")

    col_page = fetch_page("Children_of_Light", refresh=args.refresh)
    reg_page = fetch_page("Regular_Spirits", refresh=args.refresh)
    fetch_page("Seasonal_Spirits", refresh=args.refresh)

    target_realms = [args.realm] if args.realm else list(REALM_CONFIG.keys())
    for rid in target_realms:
        if rid not in REALM_CONFIG:
            raise SystemExit(f"Unknown realm: {rid}")
        cfg = REALM_CONFIG[rid]
        realm_page = fetch_page(cfg["wiki_page"], refresh=args.refresh)

        download_realm_base_map(rid, cfg, refresh=args.refresh)

        wl_pins = parse_wl_for_realm(col_page, rid, cfg["wl_section"])
        reg_map = parse_regular_spirits(reg_page, cfg["regular_aliases"])
        sp_pins = extract_realm_spirits(
            rid, realm_page, reg_map, cfg["name"], refresh=args.refresh
        )

        realm_json_path = REALMS_DIR / f"{rid}.json"
        existing = (
            json.loads(realm_json_path.read_text(encoding="utf-8"))
            if realm_json_path.exists()
            else None
        )

        merged = merge_preserving_verified(existing, wl_pins + sp_pins, rid, cfg)
        realm_json_path.write_text(
            json.dumps(merged, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        print(
            f"[wiki] {rid}: wrote {len(wl_pins)} WL + {len(sp_pins)} spirits -> {realm_json_path.name}"
        )


if __name__ == "__main__":
    main()
