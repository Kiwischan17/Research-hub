#!/usr/bin/env python3
"""Selective lookup utility for .local-refs/awesome-vibe-coding-websites.

Prevents full-repository context bloat by querying data/templates.json by keyword,
style, or type, or printing DESIGN.md + prompt.md for a single chosen slug.
"""
from __future__ import annotations

import argparse
import json
import pathlib
import sys


def find_library_root() -> pathlib.Path:
    repo_root = pathlib.Path(__file__).resolve().parents[4]
    candidate = repo_root / ".local-refs" / "awesome-vibe-coding-websites"
    if not (candidate / "data" / "templates.json").exists():
        sys.stderr.write(
            f"Reference library not found at {candidate}.\n"
            "Consult docs/design-knowledge-base.md or restore .local-refs/awesome-vibe-coding-websites.\n"
        )
        sys.exit(1)
    return candidate


def load_templates(lib_root: pathlib.Path) -> list[dict]:
    raw = json.loads((lib_root / "data" / "templates.json").read_text(encoding="utf-8"))
    if isinstance(raw, list):
        return raw
    return raw.get("templates", [])


def inspect_slug(lib_root: pathlib.Path, slug: str) -> None:
    templates = load_templates(lib_root)
    meta = next((t for t in templates if t.get("slug") == slug), None)
    if meta:
        print(f"=== METADATA: {meta.get('title')} ({slug}) ===")
        print(f"Tagline : {meta.get('tagline')}")
        print(f"Styles  : {', '.join(meta.get('styles', []))}")
        print(f"Types   : {', '.join(meta.get('types', []))}")
        print(f"Effects : {', '.join(meta.get('effects', []))}")
        print(f"URL     : {meta.get('url')}")
        demos = meta.get("demos", [])
        if demos:
            demo_urls = [d.get("url") or d.get("model") for d in demos[:4] if isinstance(d, dict)]
            print(f"Demos   : {len(demos)} total ({', '.join(str(x) for x in demo_urls if x)})")
        print()

    tpl_dir = lib_root / "templates" / slug
    for fname in ("DESIGN.md", "prompt.md"):
        fpath = tpl_dir / fname
        if fpath.exists():
            print(f"=== {fname} ===")
            print(fpath.read_text(encoding="utf-8"))
            print()
        else:
            print(f"[{fname} not found at {fpath}]")


def search_templates(
    lib_root: pathlib.Path,
    query: str | None,
    style: str | None,
    site_type: str | None,
    limit: int,
) -> None:
    templates = load_templates(lib_root)
    terms = [t.lower() for t in (query or "").split() if t.strip()]
    scored: list[tuple[int, dict]] = []

    for item in templates:
        styles_lower = [s.lower() for s in item.get("styles", [])]
        types_lower = [t.lower() for t in item.get("types", [])]

        if style and style.lower() not in styles_lower:
            continue
        if site_type and site_type.lower() not in types_lower:
            continue

        haystack = " ".join(
            [
                str(item.get("slug", "")),
                str(item.get("title", "")),
                str(item.get("tagline", "")),
                " ".join(styles_lower),
                " ".join(types_lower),
                " ".join(str(e) for e in item.get("effects", [])),
            ]
        ).lower()

        score = 0
        if terms:
            matched = sum(1 for term in terms if term in haystack)
            if matched == 0:
                continue
            score += matched * 10
            if all(term in haystack for term in terms):
                score += 15
        else:
            score = 1

        # Boost ResearchOS affinity styles
        for preferred in ("editorial", "minimal", "swiss", "tactile", "technical"):
            if preferred in styles_lower:
                score += 2

        scored.append((score, item))

    scored.sort(key=lambda pair: (-pair[0], pair[1].get("slug", "")))
    print(f"Found {len(scored)} matching templates (showing top {min(limit, len(scored))}):\n")
    for score, item in scored[:limit]:
        print(f"- {item.get('slug')}  [score={score}]")
        print(f"  Title  : {item.get('title')}")
        print(f"  Summary: {item.get('tagline')}")
        print(f"  Styles : {', '.join(item.get('styles', []))} | Types: {', '.join(item.get('types', []))}")
        print(f"  Demo   : {item.get('url')}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Selective ResearchOS design reference query tool.")
    parser.add_argument("--slug", help="Inspect DESIGN.md and prompt.md for one specific template slug.")
    parser.add_argument("--q", help="Search keywords (space-separated).")
    parser.add_argument("--style", help="Filter by style tag (e.g. editorial, minimal, swiss, tactile).")
    parser.add_argument("--type", dest="site_type", help="Filter by site type (e.g. dashboard, web-app, explainer).")
    parser.add_argument("--limit", type=int, default=8, help="Max search results to return (default: 8).")
    args = parser.parse_args()

    lib_root = find_library_root()
    if args.slug:
        inspect_slug(lib_root, args.slug)
    else:
        search_templates(lib_root, args.q, args.style, args.site_type, args.limit)


if __name__ == "__main__":
    main()
