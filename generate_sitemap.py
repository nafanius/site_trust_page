#!/usr/bin/env python3
"""
Automatic sitemap.xml generator for the Trust Site multilingual static website.

Architecture (per multilingual-sheets-cms skill):
  - GitHub Pages is static hosting (no server, no Python endpoints).
  - Google Sheets is the CMS; Google Apps Script is the JSON API.
  - Content managers edit ONLY Google Sheets — never GitHub.

This script discovers public URLs dynamically by calling the Apps Script
endpoint `?action=sitemap` (which reads `pages`, `news`, `settings` sheets),
then renders sitemap.xml with one <url> per language variant and full
xhtml:link hreflang alternates for international SEO.

There is no server to auto-regenerate sitemap.xml, so it must be regenerated
and committed whenever CMS content changes. See UPDATE_SITEMAP.md.

Usage:
    python generate_sitemap.py
"""
from __future__ import annotations

import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONFIG_PATH = ROOT / "js" / "config.js"
SITEMAP_PATH = ROOT / "sitemap.xml"
ROBOTS_PATH = ROOT / "robots.txt"

DEFAULT_LANGUAGE = "en"


def read_config() -> dict:
    """Extract DOMAIN_NAME and API_URL from js/config.js."""
    text = CONFIG_PATH.read_text(encoding="utf-8")

    def grab(key):
        match = re.search(r'{}\s*:\s*["\']([^"\']+)["\']'.format(key), text)
        return match.group(1).rstrip("/") if match else ""

    domain = grab("DOMAIN_NAME")
    api_url = grab("API_URL")

    if not domain:
        raise SystemExit("Could not find DOMAIN_NAME in js/config.js")
    if not api_url or "YOUR_SCRIPT_ID" in api_url:
        raise SystemExit("API_URL is not configured in js/config.js")

    return {"domain": domain, "api_url": api_url}


def fetch_json(api_url: str, action: str, params: dict = None) -> dict:
    """Call Apps Script ?action=... and return parsed JSON (handles JSONP)."""
    url = api_url + ("&" if "?" in api_url else "?") + "action=" + action
    for key, value in (params or {}).items():
        url += "&" + key + "=" + urllib.parse.quote(str(value))

    req = urllib.request.Request(
        url, headers={"User-Agent": "TrustSite-sitemap-generator/1.0"}
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        raw = resp.read().decode("utf-8").strip()

    if raw.startswith(")"):
        raw = raw[raw.index("(") + 1 : raw.rindex(")")]
    return json.loads(raw)


def page_exists(api_url: str, slug: str) -> bool:
    """Return True only if the CMS page exists (data is a non-empty object).

    Apps Script returns {success:true, data:null} for a missing page, so we
    must check `data`, not just `success`. On network/parse errors we keep the
    route (return True) to avoid dropping real pages due to a transient error.
    """
    try:
        payload = fetch_json(api_url, "page", {"slug": slug, "lang": "en"})
    except Exception:
        return True
    data = payload.get("data")
    return isinstance(data, dict) and len(data) > 0


def fetch_sitemap_routes(api_url: str) -> list:
    """Call Apps Script ?action=sitemap and return list of {route, lang}.

    Falls back to the built-in structural routes if the deployed Apps Script
    does not yet support the `sitemap` action (it must be redeployed after
    editing Code.gs). Once redeployed, CMS pages/news are discovered
    dynamically from Google Sheets.

    Every non-structural page route is verified via `action=page` so that
    stale/placeholder rows (e.g. an inactive `about`) never leak into the
    sitemap even if the deployed API still lists them.
    """
    structural_fallback = [
        {"route": "", "lang": "en"},
        {"route": "", "lang": "ru"},
        {"route": "", "lang": "pl"},
        {"route": "news", "lang": "en"},
        {"route": "news", "lang": "ru"},
        {"route": "news", "lang": "pl"},
    ]

    try:
        payload = fetch_json(api_url, "sitemap")
    except Exception as exc:
        print("[sitemap] Could not reach Apps Script API ({}); using structural fallback.".format(exc))
        return structural_fallback

    if not payload.get("success"):
        error = str(payload.get("error", ""))
        if "Unknown action" in error or "sitemap" in error.lower():
            print(
                "[sitemap] Deployed Apps Script does not support 'action=sitemap' yet "
                "(redeploy Code.gs); using structural fallback."
            )
        else:
            print("[sitemap] Apps Script error: {}; using structural fallback.".format(error))
        return structural_fallback

    routes = payload.get("data") or []
    if not isinstance(routes, list) or not routes:
        print("[sitemap] Apps Script returned no routes; using structural fallback.")
        return structural_fallback

    # Safety filter: the `home` slug is the homepage (/) and must never appear
    # as a separate /home URL. Drop it regardless of what the API returns.
    routes = [r for r in routes if str(r.get("route", "")).strip("/").lower() != "home"]

    # Verify each non-structural page actually exists in the CMS. Structural
    # routes ('' and 'news') and news detail routes (/news/<slug>) are trusted.
    verified = []
    seen_slugs = {}
    for r in routes:
        route = str(r.get("route", ""))
        clean = route.strip("/")
        if clean == "" or clean == "news" or clean.startswith("news/"):
            verified.append(r)
            continue
        if clean not in seen_slugs:
            seen_slugs[clean] = page_exists(api_url, clean)
        if seen_slugs[clean]:
            verified.append(r)
        else:
            print("[sitemap] Skipping non-existent page route: /{}".format(clean))

    return verified


def route_url(route: str, language: str, default_language: str) -> str:
    """Build the public URL for a language-independent route and language."""
    clean = route.strip("/")
    if language == default_language:
        return "/" + clean if clean else "/"
    return ("/" + language + "/" + clean) if clean else ("/" + language + "/")


def build_urlset(domain: str, routes: list, default_language: str) -> str:
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
        '        xmlns:xhtml="http://www.w3.org/1999/xhtml">',
        "",
        f"<!-- Auto-generated by generate_sitemap.py. Domain: {domain} -->",
        "",
    ]

    # Group routes by route so each <url> carries all hreflang alternates.
    by_route = {}
    order = []
    for item in routes:
        route = item.get("route", "/")
        lang = item.get("lang", default_language)
        if route not in by_route:
            by_route[route] = {}
            order.append(route)
        by_route[route][lang] = True

    for route in order:
        urls = {}
        for lang in by_route[route]:
            urls[lang] = domain + route_url(route, lang, default_language)

        # Every language variant gets its own <url> block with full alternates.
        for lang in sorted(urls.keys()):
            loc = urls[lang]
            lines.append("  <url>")
            lines.append("    <loc>{}</loc>".format(loc))
            # Homepage updates most often; news daily; others monthly.
            if route == "":
                changefreq, priority = "weekly", 1.0
            elif route == "news":
                changefreq, priority = "daily", 0.9
            elif route.startswith("/news/"):
                changefreq, priority = "monthly", 0.6
            else:
                changefreq, priority = "monthly", 0.8
            lines.append("    <changefreq>{}</changefreq>".format(changefreq))
            lines.append("    <priority>{:.1f}</priority>".format(priority))
            for alt_lang in sorted(urls.keys()):
                lines.append(
                    '    <xhtml:link rel="alternate" hreflang="{}" href="{}"/>'.format(
                        alt_lang, urls[alt_lang]
                    )
                )
            lines.append("  </url>")
            lines.append("")

    lines.append("</urlset>")
    return "\n".join(lines) + "\n"


def main() -> None:
    config = read_config()
    routes = fetch_sitemap_routes(config["api_url"])

    if not routes:
        raise SystemExit("No routes returned from Apps Script sitemap action.")

    xml = build_urlset(config["domain"], routes, DEFAULT_LANGUAGE)
    SITEMAP_PATH.write_text(xml, encoding="utf-8")
    print(
        "Generated {} ({}) with {} routes x languages = {} URLs.".format(
            SITEMAP_PATH,
            config["domain"],
            len({r.get("route") for r in routes}),
            len(routes),
        )
    )

    # Keep robots.txt Sitemap directive in sync.
    if ROBOTS_PATH.exists():
        text = ROBOTS_PATH.read_text(encoding="utf-8")
        sitemap_line = "Sitemap: {}/sitemap.xml".format(config["domain"])
        if re.search(r"^Sitemap:\s*", text, flags=re.MULTILINE):
            text = re.sub(r"^Sitemap:\s*.*", sitemap_line, text, flags=re.MULTILINE)
        else:
            text = text.rstrip() + "\n\n" + sitemap_line + "\n"
        ROBOTS_PATH.write_text(text, encoding="utf-8")
        print("Updated {} Sitemap directive.".format(ROBOTS_PATH))


if __name__ == "__main__":
    main()
