#!/usr/bin/env python3
"""Capture the repository screenshots (docs/screens) from the shipped iOS bundle.

Usage: capture-docs.py <url> <out-dir>   (390x844 @2x, same geometry as Build 1)
"""
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = sys.argv[1]
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, locale="ja-JP")
    pg = ctx.new_page()
    pg.goto(URL, wait_until="load")
    pg.wait_for_selector("#intro")
    # Freeze the composed title (headless paint timing can catch a mid-flip frame,
    # so the transitions are disabled and the final state is held for the shot).
    pg.wait_for_function("document.querySelectorAll('#intro .intro-cell').length === 7", timeout=8000)
    pg.evaluate("""() => {
        const style = document.createElement('style');
        style.textContent = '.intro *{transition:none!important;animation:none!important}';
        document.head.append(style);
        document.querySelectorAll('#intro .intro-cell').forEach(c => c.classList.add('in', 'flipped'));
        document.querySelector('#intro .intro-sub').classList.add('show');
    }""")
    pg.wait_for_timeout(800)
    pg.screenshot(path=str(OUT / "01-intro-title.png"))
    pg.wait_for_selector("#intro", state="detached", timeout=6000)
    pg.wait_for_timeout(300)
    pg.screenshot(path=str(OUT / "02-home.png"))
    pg.click("#newBtn")
    pg.wait_for_function("document.querySelectorAll('#board .removing, #board .effect-glow').length === 0", timeout=10000)
    pg.wait_for_timeout(1200)
    pg.screenshot(path=str(OUT / "03-play.png"))
    # one real chain so the board has life in the shot
    for attempt in range(80):
        idx = attempt % 36
        nb = [idx + 1 if idx % 6 < 5 else None, idx - 1 if idx % 6 > 0 else None,
              idx + 6 if idx < 30 else None, idx - 6 if idx >= 6 else None]
        for j in [x for x in nb if x is not None]:
            pg.locator(f'#board .tile[data-index="{idx}"]').click()
            pg.locator(f'#board .tile[data-index="{j}"]').click()
            pg.wait_for_timeout(300)
            if "連鎖" in pg.inner_text("#status"):
                attempt = 99
                break
        if attempt == 99:
            break
    pg.wait_for_timeout(900)
    pg.screenshot(path=str(OUT / "03-play.png"))
    pg.reload(wait_until="load")
    pg.wait_for_timeout(2800)
    pg.click("#worldBtn")
    pg.wait_for_timeout(3800)
    pg.screenshot(path=str(OUT / "04-world.png"))
    pg.click("#worldBack")
    pg.wait_for_timeout(500)
    pg.click("#newBtn")
    pg.wait_for_timeout(800)
    pg.click("#settingsBtn")
    pg.wait_for_timeout(500)
    pg.screenshot(path=str(OUT / "05-settings.png"))
    browser.close()
print("captured", sorted(f.name for f in OUT.iterdir()))
