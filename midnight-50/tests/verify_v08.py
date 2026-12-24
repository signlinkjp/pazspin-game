#!/usr/bin/env python3
"""MIDNIGHT 50 v0.8 — Playwright verification (mobile 390x844@2x + preview page).

Covers:
 1. Config: ×1.0 = 1800 s (30:00), ×1.25=24:00 / ×1.5=20:00 / ×2=15:00 / ×3=10:00;
    speed-linked quotas ×1/×1.25/×1.5 = 15/30/50, ×2 = 12/24/36, ×3 = 10/20/30.
    Title copy / estimates / howto follow the selected speed.
 2. "気配" fully removed: naked-eye shows zero ghost sprites / auras / spot marks /
    EMF markers / minimap blips; hunt panel is generic exploration copy only.
 3. Scope-only reaction: silent ("反応なし") when no ghost is in local scan range,
    reaction (EMF marker, distance meter, scale, arrow) when one is; capture button
    is labeled バスターズ / BUSTERS and absorbs after lock-on.
 4. Minimap shows only terrain + player position/facing (no ghost dots / pins / hint ring).
 5. 3D staircase: treads + carpet runner + handrails rendered on 1F & 2F, walking onto
    the stairs changes floor both ways.
 6. Clutter furniture: 69 pieces (was 34), 17 new kinds, worldCheck all green
    (stairs, 216 spots, every furniture reachable on both floors).
 7. Live ×3.0 run: 10:00 clock, 10/20/30 quotas, release/clear screens & HUD synced;
    pure rule table for all 5 speeds.
 8. Full 50-ghost completion through scope reveal only (no Search button).
 9. 12-language i18n keys + English live labels (BUSTERS, Exploring, No reaction).
10. Zero console errors / page errors / failed requests; ghost-preview 7/7.

Usage: python3 tests/verify_v08.py [--base URL]   (env OUT_DIR overrides screenshots)
"""
import functools
import http.server
import json
import os
import sys
import threading
import time

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)  # midnight-50/
PARENT = os.path.dirname(ROOT)  # repo root (served so /midnight-50/ works)
OUT = os.environ.get("OUT_DIR", "/workspace/downloads/midnight-50-v8-preview")
IPHONE_UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 "
             "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
GHOST_KEYS = ["wispy", "hooded", "blob", "cracked", "doll", "beast", "orb"]
NEW_KINDS = ["cardboardBox", "boxStack", "fallenChair", "bookPile", "magazinePile", "trashBag",
             "brokenFrame", "storageRack", "oldTV", "paintCans", "suitcase", "clutterPile",
             "tableProps", "lowTableProps", "deskProps", "towelPile", "mopBucket"]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Server(http.server.HTTPServer):
    allow_reuse_address = True


class Report:
    def __init__(self):
        self.checks = []
        self.errors = []
        self.notes = {}
        self.t0 = time.time()

    def check(self, name, cond, detail=""):
        ok = bool(cond)
        self.checks.append({"name": name, "ok": ok, "detail": str(detail)[:400]})
        print(f"[{time.time()-self.t0:5.1f}s] " + ("PASS " if ok else "FAIL ") + name + (("  :: " + str(detail)[:240]) if detail != "" else ""))
        return ok

    def attach(self, page, tag):
        def on_console(m):
            if m.type == "error":
                self.errors.append(f"[{tag}] console.error: {m.text}")
        def on_pageerror(e):
            self.errors.append(f"[{tag}] pageerror: {e}")
        def on_failed(r):
            self.errors.append(f"[{tag}] requestfailed: {r.url}")
        def on_resp(r):
            if r.status >= 400:
                self.errors.append(f"[{tag}] HTTP {r.status}: {r.url}")
        page.on("console", on_console)
        page.on("pageerror", on_pageerror)
        page.on("requestfailed", on_failed)
        page.on("response", on_resp)

    def passed(self):
        return all(c["ok"] for c in self.checks) and not self.errors


def st(page):
    return page.evaluate("window.__midnight50.getState()")


def wait_until(page, js, timeout=6.0, step=0.08):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if page.evaluate(js):
            return True
        page.wait_for_timeout(int(step * 1000))
    return False


def sharpen(page):
    try:
        page.evaluate("() => window.__midnight50.debug.setQuality && window.__midnight50.debug.setQuality(1.0)")
    except Exception:
        pass


def blur(page):
    page.evaluate("() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }")


def press_space(page):
    blur(page)
    page.keyboard.press("Space")


def load_page(page, base, seed="20261222"):
    page.goto(base + f"?seed={seed}&sound=0", wait_until="load", timeout=60000)
    page.wait_for_function("window.__midnight50 && window.__midnight50.getState().sprites", timeout=20000)
    page.wait_for_timeout(450)


def main():
    base = os.environ.get("BASE_URL")
    httpd = None
    if len(sys.argv) >= 3 and sys.argv[1] == "--base":
        base = sys.argv[2]
    if not base:
        httpd = Server(("127.0.0.1", 0), functools.partial(Quiet, directory=PARENT))
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{httpd.server_address[1]}/midnight-50/"
    if not base.endswith("/"):
        base += "/"
    os.makedirs(OUT, exist_ok=True)
    rep = Report()
    print("BASE:", base)
    print("OUT :", OUT)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, args=[
            "--autoplay-policy=no-user-gesture-required", "--use-gl=angle",
            "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        ctx = browser.new_context(
            viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True,
            has_touch=True, locale="ja-JP", user_agent=IPHONE_UA, timezone_id="Asia/Tokyo")
        page = ctx.new_page()
        rep.attach(page, "main")

        def shot(name, full=False):
            p = os.path.join(OUT, name)
            last = None
            for attempt in range(3):
                try:
                    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
                    page.wait_for_timeout(160)
                    page.screenshot(path=p, full_page=full, timeout=25000)
                    print("  shot", p)
                    return p
                except Exception as e:
                    last = e
                    page.wait_for_timeout(350)
            print("  SHOT FAIL", p, last)
            return p

        def set_scope(on):
            """Toggle the scope button and wait until the game state reflects it."""
            if st(page)["scope"] == on:
                return True
            page.click("#btnScope")
            return wait_until(page, f"() => window.__midnight50.getState().scope === {'true' if on else 'false'}", 3.0, 0.05)

        # ------------------------------------------------ 1) load & config
        load_page(page, base)
        s0 = st(page)
        sprites = s0.get("sprites") or {}
        rep.check("7 ghost archetype WebPs decoded", all(sprites.get(k, {}).get("ok") for k in GHOST_KEYS), {k: sprites.get(k) for k in GHOST_KEYS})
        rep.check("title screen shown", s0["screen"] == "title")
        ver = page.evaluate("() => window.__midnight50.version")
        rep.check("version is 0.8.1", ver == "0.8.1", ver)
        cfg = page.evaluate("() => window.__midnight50.config")
        rep.check("CLOCK_BASE_TOTAL_SECONDS = 1800 (じっくり 30:00 at ×1.0)", cfg["CLOCK_BASE_TOTAL_SECONDS"] == 1800, cfg["CLOCK_BASE_TOTAL_SECONDS"])
        speeds = [(c["id"], c["mult"]) for c in cfg["CLOCK_SPEEDS"]]
        rep.check("CLOCK_SPEEDS includes ×3.0 (x1,x125,x15,x2,x3)",
                  speeds == [("x1", 1), ("x125", 1.25), ("x15", 1.5), ("x2", 2), ("x3", 3)], speeds)
        rep.check("QUOTAS_BY_MULT table = 15/30/50 ×1-1.5, 12/24/36 ×2, 10/20/30 ×3",
                  page.evaluate("""() => { const q = window.__midnight50.config.QUOTAS_BY_MULT;
                      return [q[1], q[1.25], q[1.5], q[2], q[3]].map(a => a.slice()); }""") ==
                  [[15, 30, 50], [15, 30, 50], [15, 30, 50], [12, 24, 36], [10, 20, 30]],
                  cfg["QUOTAS_BY_MULT"])
        est = page.evaluate("() => Array.from(document.querySelectorAll('#clockSel .clock-est')).map(e => e.textContent)")
        rep.check("title clock estimates 30:00 / 24:00 / 20:00 / 15:00 / 10:00 (5 buttons)",
                  est == ["30:00", "24:00", "20:00", "15:00", "10:00"] and
                  page.evaluate("() => document.querySelectorAll('#clockSel button').length") == 5, est)
        # default (×1.0) title copy
        desc1 = page.inner_text(".title-desc")
        rep.check("×1.0 title copy: 50体 & 15 → 30 → 50",
                  "50" in desc1 and "15" in desc1 and "30" in desc1, desc1)
        # ×3.0 selected: copy + estimate follow
        page.click("#clockSel button[data-clock='x3']")
        page.wait_for_timeout(200)
        desc3 = page.inner_text(".title-desc")
        note3 = page.inner_text("#clockNote")
        rep.check("×3.0 title copy: 30体 & 10 → 20 → 30; clock note 実時間 10:00",
                  "30" in desc3 and "10" in desc3 and "20" in desc3 and "10:00" in note3, f"{desc3} | {note3}")
        shot("01-title-x3.png")
        page.click("#clockSel button[data-clock='x2']"); page.wait_for_timeout(150)
        desc2 = page.inner_text(".title-desc"); note2 = page.inner_text("#clockNote")
        rep.check("×2.0 title copy: 36体 & 12 → 24 → 36; 実時間 15:00",
                  "36" in desc2 and "12" in desc2 and "24" in desc2 and "15:00" in note2, f"{desc2} | {note2}")
        page.click("#clockSel button[data-clock='x15']"); page.wait_for_timeout(150)
        desc15 = page.inner_text(".title-desc"); note15 = page.inner_text("#clockNote")
        rep.check("×1.5 title copy: 50体 & 15 → 30 → 50; 実時間 20:00",
                  "50" in desc15 and "15" in desc15 and "20:00" in note15, f"{desc15} | {note15}")
        page.click("#clockSel button[data-clock='x1']"); page.wait_for_timeout(150)
        rep.check("×1.0 restored: 実時間 30:00", "30:00" in page.inner_text("#clockNote"))

        # 「調べる」 button gone + howto copy
        has_interact = page.evaluate("() => !!document.getElementById('btnInteract') || !!document.querySelector('.act-interact')")
        rep.check("「調べる」button removed from DOM", not has_interact)
        page.click("#btnHowto"); page.wait_for_timeout(250)
        howto = page.inner_text("#screenHowto")
        rep.check("howto: no 「調べる」, explains scope-only reaction, バスターズ, quotas (×1.0 30体)",
                  ("調べる" not in howto) and ("スコープ" in howto) and ("バスターズ" in howto) and ("ノルマ" in howto) and ("30" in howto) and ("{q1}" not in howto) and ("{goal}" not in howto),
                  howto[:160].replace("\n", " "))
        page.click("#btnHowtoBack"); page.wait_for_timeout(200)

        # ------------------------------------------------ 2) start: naked eye = no presence
        page.click("#startBtn"); page.wait_for_timeout(700)
        s = st(page)
        rep.check("×1.0 run: totalSec 1800, goal 50, clock x1",
                  s["clockId"] == "x1" and s["totalSec"] == 1800 and s["goal"] == 50, f"{s['clockId']} {s['totalSec']} {s['goal']}")
        rep.check("game starts in naked-eye mode (scope off)", s["screen"] == "playing" and s["scope"] is False, f"scope={s['scope']}")
        rep.check("HUD: quota badge 「次ノルマ：あと15体（02:00まで）」 pending, chip 0/50",
                  s["quotaText"] == "次ノルマ：あと15体（02:00まで）" and s["quotaState"] == "pending" and
                  page.inner_text("#numGhostTotal").strip() == "50", f"{s['quotaText']} / {s['quotaState']}")
        rep.check("naked-eye: バスターズ button hidden, 「スコープで捉えろ」 guide chip visible",
                  page.evaluate("() => document.getElementById('btnSuction').hidden === true && document.getElementById('btnScopeHint').hidden === false") and
                  page.inner_text("#suctionLabel").strip() == "バスターズ",
                  page.inner_text("#suctionLabel"))
        rep.check("naked-eye hunt panel = generic exploration only (探索中 / no ghost place names)",
                  s["huntState"] == "explore" and page.inner_text("#huntTitle").strip() == "探索中" and
                  page.inner_text("#huntDetail").strip() == "怪しい場所をスコープでのぞこう" and
                  page.inner_text("#huntRange").strip() == "—" and
                  not any(w in page.inner_text("#huntPanel") for w in ["リビング", "浴室", "キッチン", "書斎", "寝室", "物置", "本棚", "ベッド", "タンス", "冷蔵庫", "バスタブ"]),
                  f"{s['huntState']} | {page.inner_text('#huntTitle')} | {page.inner_text('#huntDetail')}")
        rep.check("naked-eye: direction arrow hidden (hunt-direction display none)",
                  page.evaluate("() => getComputedStyle(document.querySelector('.hunt-direction')).display === 'none'"))
        rep.check("naked-eye: no lock reticle / scope overlay / distance meter visible",
                  page.is_hidden("#lockReticle") and page.is_hidden("#scopeOverlay") and
                  s["lockedGhost"] is None and s["scopeMeter"] is None)
        rep.check("naked-eye: emfMarkers [], spriteInfo 0 ghosts/auras/spotMarks, radar blips []",
                  s["emfMarkers"] == [] and s["spriteInfo"] == {"ghosts": 0, "auras": 0, "spotMarks": 0, "hint": 0} and
                  s["radar"]["blips"] == [] and s["radar"]["drawn"] is True,
                  f"{s['emfMarkers']} | {s['spriteInfo']} | {(s['radar'] or {}).get('blips')}")
        mc = page.evaluate("""() => { const c = document.getElementById('markerCanvas'); const g = c.getContext('2d');
            const d = g.getImageData(0,0,c.width,c.height).data; let n=0; for (let i=3;i<d.length;i+=4) if (d[i]>0) n++; return n; }""")
        rep.check("naked-eye: marker overlay canvas is completely empty", mc == 0, mc)
        body_txt = page.evaluate("() => document.body.innerText")
        rep.check("no 「気配」 text anywhere on screen while exploring", "気配" not in body_txt)
        # the starter ghost is right in front of the player (0.86m) yet completely invisible naked
        rep.check("starter ghost within 0.9m is NOT drawn with the naked eye",
                  s["starterIdx"] is not None and s["spriteInfo"]["ghosts"] == 0 and
                  page.evaluate("() => window.__midnight50.ghostInfo(window.__midnight50.getState().starterIdx).state") == "emerged")
        sharpen(page)
        shot("02-naked-explore.png")
        # pressing the old absorb key in naked eye only shows the scope hint
        press_space(page); page.wait_for_timeout(320)
        s = st(page)
        rep.check("naked-eye: Space does NOT scope-in/lock/absorb (hint only)",
                  s["scope"] is False and s["captured"] == 0 and s["gauge"] == 0 and s["lockedGhost"] is None and s["scopeHintT"] > 0,
                  f"scope={s['scope']} captured={s['captured']} hintT={s['scopeHintT']}")

        # ------------------------------------------------ 3) scope reaction: silence vs reaction
        page.evaluate("() => window.__midnight50.debug.freezeGhosts(true)")
        quiet = page.evaluate("""() => {
            const api = window.__midnight50; const R = 9 * 0.62; // normal scopeDetect × 0.62
            const ghosts = api.ghosts.filter(g => g.state !== 'captured' && g.state !== 'released')
              .map(g => ({ x: g.state === 'emerged' ? g.x : g.homeX, y: g.state === 'emerged' ? g.y : g.homeY, f: g.floor }));
            let best = null, bestD = 0;
            for (const fl of [1, 2]) for (let y = 1.2; y < 18; y += 0.4) for (let x = 1.2; x < 29; x += 0.4) {
              if (!api.debug.canStand(fl, x, y)) continue;
              if (fl === 1 && api.stairs3D.some(s => s.floor === 1) && x > 13 && x < 16 && y < 4.1) continue;
              let md = 99;
              for (const g of ghosts) { if (g.f !== fl) continue; const d = Math.hypot(g.x - x, g.y - y); if (d < md) md = d; }
              if (md > bestD) { bestD = md; best = { fl, x: +x.toFixed(2), y: +y.toFixed(2), md: +md.toFixed(2) }; }
            }
            return { best, R };
        }""")
        rep.notes["quiet_spot"] = quiet
        rep.check("found a quiet spot (no ghost within normal scan radius 5.58m)", quiet["best"] is not None and quiet["best"]["md"] > quiet["R"], quiet)
        qb = quiet["best"]
        page.evaluate("([f,x,y]) => window.__midnight50.debug.teleport(f, x, y, 0)", [qb["fl"], qb["x"], qb["y"]])
        page.wait_for_timeout(300)
        page.click("#btnScopeHint")  # raise scope via guide chip
        wait_until(page, "() => window.__midnight50.getState().scope === true", 3.0, 0.05)
        wait_until(page, "() => document.getElementById('scopeTarget').textContent.includes('反応なし') && document.getElementById('smDist').textContent.trim() === '--.-m' && document.getElementById('huntTitle').textContent.trim() === '反応なし'", 4.0, 0.06)
        page.wait_for_timeout(150)
        s = st(page)
        rep.check("scope raised in quiet spot → 静寂 (huntState silent / 反応なし)",
                  s["scope"] is True and s["huntState"] == "silent" and page.inner_text("#huntTitle").strip() == "反応なし" and
                  "反応がない" in page.inner_text("#huntDetail"),
                  f"{s['huntState']} | {page.inner_text('#huntTitle')} | {page.inner_text('#huntDetail')}")
        rep.check("silent scope: meter --.-m (signal false), no EMF markers, target guide hidden, scope target 反応なし",
                  s["scopeMeter"] and s["scopeMeter"]["dist"] is None and s["scopeMeter"]["signal"] is False and
                  page.inner_text("#smDist").strip() == "--.-m" and s["emfMarkers"] == [] and
                  page.is_hidden("#targetGuide") and "反応なし" in page.inner_text("#scopeTarget") and
                  page.evaluate("() => document.getElementById('scopeMeter').classList.contains('no-signal')"),
                  f"{s['scopeMeter']} | {s['emfMarkers']} | {page.inner_text('#scopeTarget')}")
        rep.check("silent scope: still 7 perspective ticks, radar blips [], no ghost sprites near",
                  page.evaluate("() => document.querySelectorAll('#smTicks .sm-tick').length") == 7 and
                  s["radar"]["blips"] == [] and s["spriteInfo"]["ghosts"] == 0,
                  f"ticks={page.evaluate('() => document.querySelectorAll(\"#smTicks .sm-tick\").length')} ghosts={s['spriteInfo']['ghosts']}")
        sharpen(page)
        shot("03-scope-silence.png")

        # reaction: stand 3.2–5.3m from ONE hidden ghost, no other ghost within 2.7m edge
        set_scope(False)
        page.wait_for_timeout(150)
        gsel = page.evaluate("""() => {
            const api = window.__midnight50, fam = api.furniture;
            const ghosts = api.ghosts.filter(g => g.state !== 'captured' && g.state !== 'released');
            const radOf = (g) => (g.furnIdx !== null && g.furnIdx !== undefined && fam[g.furnIdx]) ? fam[g.furnIdx].r : 0;
            const otherMin = (self, fl, x, y) => { let best = 99;
              for (const g of ghosts) { if (g === self || g.floor !== fl) continue;
                const d = Math.max(0, Math.hypot(g.x - x, g.y - y) - radOf(g)); if (d < best) best = d; }
              return best; };
            const scan = (g) => { const fl = g.floor, r0 = radOf(g);
              for (let y = 1.1; y < 18; y += 0.35) for (let x = 1.1; x < 29; x += 0.35) {
                if (!api.debug.canStand(fl, x, y)) continue;
                const dc = Math.hypot(g.x - x, g.y - y);
                if (dc < 3.2 || dc > 5.2 || dc - r0 < 1.7) continue;
                if (otherMin(g, fl, x, y) < 2.7) continue;
                return { idx: g.idx, floor: fl, x: +x.toFixed(2), y: +y.toFixed(2), center: +dc.toFixed(2), edge: +(dc - r0).toFixed(2), furnIdx: g.furnIdx, area: g.area };
              } return null; };
            for (const g of ghosts) { if (g.state !== 'hidden') continue; const c = scan(g); if (c) return c; }
            return null;
        }""")
        rep.notes["reaction_spot"] = gsel
        rep.check("found a clean reaction spot 3.2–5.2m from one hidden ghost (no other ghost within 2.7m)", gsel is not None, gsel)
        page.evaluate("([f,x,y,i]) => { const api = window.__midnight50; api.debug.teleport(f, x, y, 0); const g = api.ghostInfo(i); api.debug.aimAt(g.x, g.y); }",
                     [gsel["floor"], gsel["x"], gsel["y"], gsel["idx"]])
        page.wait_for_timeout(350)
        s = st(page)
        rep.check("naked eye at reaction range: still explore / no markers / no ghosts drawn",
                  s["scope"] is False and s["huntState"] == "explore" and s["emfMarkers"] == [] and s["spriteInfo"]["ghosts"] == 0 and s["spriteInfo"]["auras"] == 0,
                  f"{s['huntState']} {s['emfMarkers']} {s['spriteInfo']}")
        ok_raise = set_scope(True)
        wait_until(page, "() => window.__midnight50.getState().huntState === 'signal' && document.getElementById('smDist').textContent.trim().endsWith('m')", 4.0, 0.06)
        page.wait_for_timeout(150)
        s = st(page)
        sm = s["scopeMeter"] or {}
        rep.check("scope at reaction range: reaction appears (huntState signal, distance meter ○.○m, arrow, 7 ticks)",
                  ok_raise and s["scope"] is True and s["huntState"] in ("signal", "approach") and
                  page.inner_text("#huntTitle").strip() in ("ゴーストが潜伏中", "ゴースト発見") and
                  sm.get("signal") is True and sm.get("dist") is not None and 3.0 <= sm["dist"] <= 5.6 and
                  page.inner_text("#smDist").strip().endswith("m") and
                  page.evaluate("() => document.getElementById('smMarker').style.getPropertyValue('--p') !== ''") and
                  page.evaluate("() => document.getElementById('smArrow').style.getPropertyValue('--rot') !== ''") and
                  page.evaluate("() => document.querySelectorAll('#smTicks .sm-tick').length") == 7,
                  f"{s['huntState']} {page.inner_text('#huntTitle')} {sm}")
        rep.check("scope reaction: EMF markers present & marker text uses EMF (not 気配)",
                  len(s["emfMarkers"]) >= 1 and "気配" not in page.evaluate("() => document.body.innerText"),
                  s["emfMarkers"][:2])
        page.evaluate("() => window.__midnight50.debug.setQuality(1.0)")
        shot("04-scope-reaction-emf.png")
        # back to naked: reaction disappears immediately
        set_scope(False)
        wait_until(page, "() => window.__midnight50.getState().huntState === 'explore' && window.__midnight50.getState().emfMarkers.length === 0", 2.0, 0.05)
        page.wait_for_timeout(80)
        s = st(page)
        rep.check("lowering the scope removes the reaction (naked explore, emfMarkers [], auras 0)",
                  s["scope"] is False and s["huntState"] == "explore" and s["emfMarkers"] == [] and s["spriteInfo"]["auras"] == 0 and s["spriteInfo"]["ghosts"] == 0,
                  f"{s['huntState']} {s['emfMarkers']} {s['spriteInfo']}")

        # reveal nearby with scope -> lock -> バスターズ capture
        set_scope(True)
        page.wait_for_timeout(150)
        placed2 = page.evaluate("(i) => window.__midnight50.debug.standNearAnchor(i, 1.05)", gsel["idx"])
        rep.check("can stand beside the hiding anchor of the reaction ghost", bool(placed2), placed2)
        revealed = wait_until(page, f"() => window.__midnight50.ghostInfo({gsel['idx']}).state === 'emerged'", 4.0)
        page.evaluate("(i) => window.__midnight50.debug.aimAtGhost(i)", gsel["idx"])
        locked = wait_until(page, f"() => window.__midnight50.getState().lockedGhost === {gsel['idx']}", 3.0)
        wait_until(page, "() => !document.getElementById('lockReticle').classList.contains('hidden') && document.getElementById('lockHint').textContent.includes('バスターズ') && document.getElementById('btnSuction').hidden === false", 3.0, 0.05)
        s = st(page)
        rep.check("scope peek beside furniture/spot reveals the hidden ghost & locks on (distance ≤1.1m)",
                  revealed and locked and (s["scopeMeter"] or {}).get("dist") is not None and s["scopeMeter"]["dist"] <= 1.1,
                  f"revealed={revealed} locked={locked} dist={(s['scopeMeter'] or {}).get('dist')}")
        rep.check("scope lock: reticle visible with name; バスターズ button visible & in range",
                  page.is_visible("#lockReticle") and len(page.inner_text("#lockName").strip()) > 1 and
                  page.evaluate("() => document.getElementById('btnSuction').hidden === false && document.getElementById('btnScopeHint').hidden === true") and
                  page.inner_text("#suctionLabel").strip() == "バスターズ" and
                  "バスターズ" in page.inner_text("#lockHint").strip(),
                  f"{page.inner_text('#lockName')} | {page.inner_text('#lockHint')} | {page.inner_text('#suctionLabel')}")
        sharpen(page)
        shot("05-scope-lock-busters.png")
        press_space(page)
        done = False; s0g = {"gauge": 0, "suctionHeld": False}
        t0 = time.time()
        while time.time() - t0 < 8:
            s = st(page)
            if s["captured"] >= 1:
                done = True; break
            if s["suctionHeld"] and s["gauge"] > s0g.get("gauge", 0):
                s0g = {"gauge": round(s["gauge"], 2), "suctionHeld": s["suctionHeld"]}
            page.wait_for_timeout(60)
        s = st(page)
        rep.check("バスターズ tap fills the gauge and seals the ghost (captured 1, SEALED! cut-in)",
                  s0g["gauge"] >= 0.15 and done and s["captured"] == 1 and s["cutin"] is True,
                  f"gauge={s0g['gauge']} captured={s['captured']} cutin={s['cutin']}")
        if s["cutin"]:
            page.evaluate("() => window.__midnight50.debug.holdCutin(8000)")
            page.wait_for_timeout(300)
            rep.check("SEALED! cut-in shows the mode goal (1 / 50 体)", page.inner_text("#cutinCount").strip().startswith("1 / 50"), page.inner_text("#cutinCount"))
            shot("06-sealed-cutin.png")
        page.evaluate("() => window.__midnight50.debug.dismissCutin()"); page.wait_for_timeout(250)
        s = st(page)
        rep.check("after capture: quota badge あと14体, codex 1",
                  s["captured"] == 1 and s["codex"] == 1 and s["quotaText"] == "次ノルマ：あと14体（02:00まで）", s["quotaText"])
        # emerged ghost goes invisible again when the scope is lowered
        set_scope(False)
        wait_until(page, "() => { const s = window.__midnight50.getState(); return s.scope === false && s.spriteInfo.ghosts === 0 && s.spriteInfo.auras === 0 && s.emfMarkers.length === 0; }", 4.0, 0.06)
        s = st(page)
        rep.check("emerged ghost is invisible with naked eye again (spriteInfo ghosts 0)",
                  s["scope"] is False and s["spriteInfo"]["ghosts"] == 0 and s["spriteInfo"]["auras"] == 0 and s["emfMarkers"] == [],
                  f"{s['spriteInfo']} {s['emfMarkers']}")

        # ------------------------------------------------ 4) minimap: self only
        page.click("#btnHint"); page.wait_for_timeout(350)
        s = st(page)
        rep.check("minimap: blips [] even with ghosts nearby + hint active; hint flag hidden off-map too",
                  s["radar"]["blips"] == [] and s["radar"]["hintHere"] is False and s["radar"]["hintOtherFloor"] is False and
                  page.evaluate("() => document.getElementById('radarHintFlag').hidden === true") and
                  page.is_hidden("#hintToast") is False,
                  f"{s['radar']} toastHidden={page.is_hidden('#hintToast')}")
        # radar canvas must show only the floor plan + player arrow: compare pixel colors with an area that would host blips
        rpix = page.evaluate("""() => { const c = document.getElementById('miniRadar'); const g = c.getContext('2d');
            const d = g.getImageData(0,0,c.width,c.height).data; let red=0, gold=0, cyan=0, any=0;
            for (let i=0;i<d.length;i+=4) { const r=d[i], gg=d[i+1], b=d[i+2], a=d[i+3]; if (!a) continue; any++;
              if (a>170 && r>230 && gg<150 && b<150) red++;        // emerged ghost dot (opaque red-orange)
              if (a>170 && r>230 && gg>190 && b<170) gold++;       // hint ring / EMF amber
              if (a>150 && b>180 && gg>180 && r<180) cyan++; }     // player arrow / cone
            return { any, red, gold, cyan }; }""")
        rep.check("minimap pixels: terrain + player cyan only (no opaque red ghost dots; gold limited to the stair tiles)",
                  rpix["any"] > 5000 and rpix["cyan"] > 20 and rpix["red"] < 20 and rpix["gold"] < 900, rpix)
        shot("07-minimap-self-only.png")

        # ------------------------------------------------ 5) 3D staircase + floor travel
        st3 = page.evaluate("() => window.__midnight50.stairs3D.map(s => ({ floor: s.floor, stair: s.stair, noScale: s.noScale, boxes: s.boxes.length, x0: s.aabb.x0, x1: s.aabb.x1, y0: s.aabb.y0, y1: s.aabb.y1, zTop: s.aabb.zTop }))")
        rep.check("stairs3D: 1F & 2F stair flights, 48 boxes each (treads+runner+rails), footprint x13-16/y1-4, never scaled",
                  len(st3) == 2 and [x["floor"] for x in st3] == [1, 2] and all(x["stair"] and x["noScale"] and x["boxes"] >= 40 for x in st3) and
                  all(abs(x["x0"] - 13) < 1e-6 and abs(x["x1"] - 16) < 1e-6 and abs(x["y0"] - 1) < 1e-6 and abs(x["y1"] - 4) < 1e-6 for x in st3) and
                  all(0.4 < x["zTop"] < 0.9 for x in st3), [st3[0]])
        set_scope(False)
        page.wait_for_timeout(120)
        page.evaluate("() => window.__midnight50.debug.teleport(1, 14.5, 5.6, -Math.PI/2)")
        wait_until(page, "() => { const s = window.__midnight50.getState(); return s.renderStats && s.renderStats.stairDrawn >= 1; }", 3.0, 0.06)
        page.wait_for_timeout(250)
        s = st(page)
        rep.check("1F hall facing stairs: stair drawn (stairDrawn≥1) with thousands of stair pixels",
                  s["renderStats"]["stairDrawn"] >= 1 and s["renderStats"]["stairPixels"] > 1500 and s["nearStairs"] is False,
                  s["renderStats"])
        sharpen(page); shot("08-stairs-1f.png")
        page.evaluate("() => window.__midnight50.debug.teleport(2, 14.5, 5.6, -Math.PI/2)")
        wait_until(page, "() => { const s = window.__midnight50.getState(); return s.floor === 2 && s.renderStats && s.renderStats.stairDrawn >= 1; }", 3.0, 0.06)
        page.wait_for_timeout(250)
        s = st(page)
        rep.check("2F hall facing stairs: stair drawn on 2F as well (stairPixels > 1500)",
                  s["floor"] == 2 and s["renderStats"]["stairDrawn"] >= 1 and s["renderStats"]["stairPixels"] > 1500, s["renderStats"])
        sharpen(page); shot("09-stairs-2f.png")
        page.evaluate("() => window.__midnight50.debug.teleport(1, 14.5, 3.5, -Math.PI/2)")
        wait_until(page, "() => window.__midnight50.getState().nearStairs === true", 3.0, 0.05)
        wait_until(page, "() => !document.getElementById('prompt').hidden", 2.0, 0.05)
        page.wait_for_timeout(120)
        s = st(page)
        rep.check("standing on the step tiles shows the stairs prompt 「階段 · 2Fへ」",
                  s["nearStairs"] is True and page.is_visible("#prompt") and "階段" in page.inner_text("#prompt") and "2Fへ" in page.inner_text("#prompt"),
                  f"nearStairs={s['nearStairs']} hidden={page.evaluate('() => document.getElementById(\"prompt\").hidden')} text={page.inner_text('#prompt')!r}")
        sharpen(page); shot("10-stairs-onstep.png")
        # walk up: hold W from the foot of the stairs → floor changes to 2F
        page.evaluate("() => window.__midnight50.debug.teleport(1, 14.5, 4.7, -Math.PI/2)")
        page.wait_for_timeout(250)
        blur(page); page.keyboard.down("KeyW")
        up_ok = wait_until(page, "() => window.__midnight50.getState().floor === 2", 6.0, 0.05)
        page.keyboard.up("KeyW"); page.wait_for_timeout(200)
        s = st(page)
        rep.check("walking forward onto the 3D stairs climbs to 2F (floor 2, arrival x14.5 y4.7, facing into hall)",
                  up_ok and s["floor"] == 2 and abs(s["x"] - 14.5) < 0.1 and abs(s["y"] - 4.7) < 0.15 and abs(s["angle"] - 1.5708) < 0.05,
                  f"floor={s['floor']} x={s['x']:.2f} y={s['y']:.2f} angle={s['angle']:.2f}")
        # walk down: from 2F foot hold W → floor 1
        page.evaluate("() => window.__midnight50.debug.teleport(2, 14.5, 4.7, -Math.PI/2)")
        page.wait_for_timeout(250)
        blur(page); page.keyboard.down("KeyW")
        down_ok = wait_until(page, "() => window.__midnight50.getState().floor === 1", 6.0, 0.05)
        page.keyboard.up("KeyW"); page.wait_for_timeout(200)
        s = st(page)
        rep.check("walking forward onto the 2F stairs descends to 1F (floor 1, x14.5 y4.7)",
                  down_ok and s["floor"] == 1 and abs(s["x"] - 14.5) < 0.1 and abs(s["y"] - 4.7) < 0.15,
                  f"floor={s['floor']} x={s['x']:.2f} y={s['y']:.2f}")

        # ------------------------------------------------ 6) clutter furniture + world integrity
        s = st(page)
        furn_total = s["furnTotal"]
        rep.check("furniture count grew from 34 to 55–75 (clutter: 69)", 55 <= furn_total <= 75, furn_total)
        kind_counts = page.evaluate("() => { const m={}; for (const f of window.__midnight50.furniture) m[f.kind]=(m[f.kind]||0)+1; return m; }")
        rep.check("all 17 new clutter kinds present (cardboard, box piles, fallen chair, books, trash bags, broken frame, rack, old TV, paint cans, suitcase, props…)",
                  all(kind_counts.get(k, 0) >= 1 for k in NEW_KINDS), {k: kind_counts.get(k, 0) for k in NEW_KINDS})
        wc = page.evaluate("() => window.__midnight50.debug.worldCheck()")
        rep.check("worldCheck all green: stairs ok, all 216 spots & every furniture reachable on both floors",
                  wc["ok"] is True and all(wc["floors"][str(fl)]["stairsOk"] for fl in (1, 2)) and
                  all(wc["floors"][str(fl)]["spotsOk"] == wc["floors"][str(fl)]["spotsTotal"] for fl in (1, 2)) and
                  all(wc["floors"][str(fl)]["furnOk"] == wc["floors"][str(fl)]["furnTotal"] for fl in (1, 2)),
                  {fl: wc["floors"][str(fl)] for fl in ("1", "2")})
        # every new furniture piece: collider active & a standable approach ring exists
        approach = page.evaluate("""() => { const api = window.__midnight50; const out = [];
            for (const f of api.furniture) {
              if (!['cardboardBox','boxStack','fallenChair','bookPile','magazinePile','trashBag','brokenFrame','storageRack','oldTV','paintCans','suitcase','clutterPile'].includes(f.kind)) continue;
              const blocked = !api.debug.canStand(f.floor, f.x, f.y);
              let ok = false;
              for (let k = 0; k < 48 && !ok; k++) { const a = k / 48 * Math.PI * 2; const d = f.r + 0.42 + 0.06;
                if (api.debug.canStand(f.floor, f.x + Math.cos(a) * d, f.y + Math.sin(a) * d)) ok = true; }
              out.push({ id: f.id, kind: f.kind, blocked, ok }); }
            return out; }""")
        rep.check("every solid clutter piece has an active collider and a standable approach point (no stuck furniture)",
                  len(approach) >= 25 and all(a["blocked"] and a["ok"] for a in approach),
                  [a for a in approach if not (a["blocked"] and a["ok"])][:4] + [len(approach)])
        # sweep: run into a cluster of clutter and confirm the player stays out of colliders/walls
        sweep = page.evaluate("""() => { const api = window.__midnight50; const f = api.furniture.find(f => f.kind === 'storageRack');
            const res = { pts: 0, minFurn: 9, minWall: 9 };
            if (!f) return res;
            for (let k = 0; k < 32; k++) { const a = k / 32 * Math.PI * 2; const d = f.r + 0.42 + 0.03;
              const x = f.x + Math.cos(a) * d, y = f.y + Math.sin(a) * d;
              if (!api.debug.canStand(f.floor, x, y)) continue;
              res.pts++; res.minFurn = Math.min(res.minFurn, api.debug.furnClearance(f.floor, x, y));
              res.minWall = Math.min(res.minWall, api.debug.wallDistance(f.floor, x, y)); }
            return res; }""")
        rep.check("pressing against the storeroom rack keeps ≥0.42 clearance (furn) and ≥0.40 from walls",
                  sweep["pts"] > 0 and sweep["minFurn"] >= 0.41 and sweep["minWall"] >= 0.40, sweep)

        # messy-room screenshots (clutter tour)
        def view(floor, x, y, angle, name):
            page.evaluate("([f,x,y,a]) => window.__midnight50.debug.teleport(f,x,y,a)", [floor, x, y, angle])
            page.wait_for_timeout(420)
            sharpen(page)
            shot(name)
        view(1, 5.2, 16.4, -1.5708, "11-clutter-living.png")     # low table props + fireplace
        view(1, 26.6, 4.6, 2.5, "12-clutter-kitchen.png")        # dining table props + fallen chair + boxes
        view(2, 6.6, 12.9, 1.9, "13-clutter-attic.png")          # storage rack / boxes / trash bags
        # ------------------------------------------------ 7) pure quota rules for all 5 speeds
        pure = page.evaluate("""() => {
            const q = (m, h, c) => { const r = window.__midnight50.debug.quotaEval(h, c, m);
              return { f: r.failed ? [r.failed.hour, r.failed.need, r.failed.short, r.failed.key] : null,
                       n: r.next ? [r.next.hour, r.next.need, r.next.remaining, r.next.met] : null, c: r.cleared }; };
            return {
              x1: [q(1.0, 2.0, 14), q(1.0, 2.0, 15), q(1.0, 3.0, 29), q(1.0, 3.0, 30), q(1.0, 4.0, 49), q(1.0, 4.0, 50)],
              x125: [q(1.25, 2.0, 14), q(1.25, 2.0, 15), q(1.25, 4.0, 50)],
              x15: [q(1.5, 2.0, 14), q(1.5, 2.0, 15), q(1.5, 3.0, 30), q(1.5, 4.0, 49), q(1.5, 4.0, 50)],
              x2: [q(2.0, 2.0, 11), q(2.0, 2.0, 12), q(2.0, 3.0, 23), q(2.0, 3.0, 24), q(2.0, 4.0, 35), q(2.0, 4.0, 36)],
              x3: [q(3.0, 2.0, 9), q(3.0, 2.0, 10), q(3.0, 3.0, 19), q(3.0, 3.0, 20), q(3.0, 4.0, 29), q(3.0, 4.0, 30)],
            };
        }""")
        rep.check("rules ×1.0: 15/30/50 with release on 14/29/49 and clear on 50",
                  pure["x1"][0]["f"] == [2, 15, 1, "quota.h1"] and pure["x1"][1]["n"] == [3, 30, 15, False] and
                  pure["x1"][2]["f"] == [3, 30, 1, "quota.h2"] and pure["x1"][3]["n"] == [4, 50, 20, False] and
                  pure["x1"][4]["f"] == [4, 50, 1, "quota.h3"] and pure["x1"][5]["f"] is None and pure["x1"][5]["n"] is None and pure["x1"][5]["c"] == [2, 3, 4],
                  pure["x1"])
        rep.check("rules ×1.25: 15/30/50 (same as ×1.0)",
                  pure["x125"][0]["f"] == [2, 15, 1, "quota.h1"] and pure["x125"][1]["n"][1] == 30 and pure["x125"][2]["c"] == [2, 3, 4], pure["x125"])
        rep.check("rules ×1.5: 15/30/50",
                  pure["x15"][0]["f"] == [2, 15, 1, "quota.h1"] and pure["x15"][1]["n"][1] == 30 and pure["x15"][2]["n"][1] == 50 and
                  pure["x15"][3]["f"] == [4, 50, 1, "quota.h3"] and pure["x15"][4]["c"] == [2, 3, 4], pure["x15"])
        rep.check("rules ×2.0: 12/24/36 with release on 11/23/35 and clear on 36",
                  pure["x2"][0]["f"] == [2, 12, 1, "quota.h1"] and pure["x2"][1]["n"] == [3, 24, 12, False] and
                  pure["x2"][2]["f"] == [3, 24, 1, "quota.h2"] and pure["x2"][3]["n"] == [4, 36, 12, False] and
                  pure["x2"][4]["f"] == [4, 36, 1, "quota.h3"] and pure["x2"][5]["f"] is None and pure["x2"][5]["n"] is None and pure["x2"][5]["c"] == [2, 3, 4],
                  pure["x2"])
        rep.check("rules ×3.0: 10/20/30 with release on 9/19/29 and clear on 30",
                  pure["x3"][0]["f"] == [2, 10, 1, "quota.h1"] and pure["x3"][1]["n"] == [3, 20, 10, False] and
                  pure["x3"][2]["f"] == [3, 20, 1, "quota.h2"] and pure["x3"][3]["n"] == [4, 30, 10, False] and
                  pure["x3"][4]["f"] == [4, 30, 1, "quota.h3"] and pure["x3"][5]["f"] is None and pure["x3"][5]["n"] is None and pure["x3"][5]["c"] == [2, 3, 4],
                  pure["x3"])

        # ------------------------------------------------ 8) live ×3.0 run (10:00 clock, 10/20/30)
        load_page(page, base)
        page.click("#clockSel button[data-clock='x3']"); page.wait_for_timeout(180)
        page.click("#startBtn"); page.wait_for_timeout(600)
        page.evaluate("() => window.__midnight50.debug.freezeGhosts(true)")
        s = st(page)
        rep.check("×3.0 live: totalSec 600 (10:00), goal 30, HUD chip 0/30, quota あと10体（02:00まで）",
                  s["clockId"] == "x3" and s["totalSec"] == 600 and s["goal"] == 30 and
                  page.inner_text("#numGhostTotal").strip() == "30" and
                  s["quotaText"] == "次ノルマ：あと10体（02:00まで）" and s["quotaState"] == "pending",
                  f"{s['clockId']} {s['totalSec']} {s['goal']} | {s['quotaText']} | total={page.inner_text('#numGhostTotal')}")
        rep.check("×3.0 live: page clock reads 01:00", page.inner_text("#clockText").strip() == "01:00", page.inner_text("#clockText"))
        shot("18-x3-hud.png")
        page.evaluate("() => window.__midnight50.debug.skipTo(1.86)"); page.wait_for_timeout(200)
        rep.check("×3.0 live: quota badge urgent (red blink) near 02:00", st(page)["quotaState"] == "urgent", st(page)["quotaState"])
        page.evaluate("() => { window.__midnight50.debug.simulateCaptured(9); window.__midnight50.debug.skipTo(2.0); }")
        page.wait_for_timeout(350)
        s = st(page)
        rep.check("×3.0 LIVE 02:00 with 9 → 解放 (1時間ノルマ 10体必要・あと1体不足・9 / 30)",
                  s["screen"] == "gameover" and s["quotaFail"] and s["quotaFail"]["hour"] == 2 and s["quotaFail"]["need"] == 10 and
                  s["quotaFail"]["short"] == 1 and page.inner_text("#goTitle").strip() == "解放" and
                  page.inner_text("#goTime").strip() == "02:00" and page.inner_text("#goCaptured").strip() == "9 / 30" and
                  "1時間ノルマ" in page.inner_text("#goQuotaMain") and "10" in page.inner_text("#goQuotaMain") and
                  "あと1体不足" in page.inner_text("#goQuotaShort"),
                  f"{s['quotaFail']} | {page.inner_text('#goQuotaMain')} | {page.inner_text('#goCaptured')}")
        page.wait_for_timeout(500); shot("19-x3-release.png")
        page.click("#btnGoRetry"); page.wait_for_timeout(500)
        page.evaluate("() => window.__midnight50.debug.freezeGhosts(true)")
        s = st(page)
        rep.check("×3.0 retry keeps ×3.0 (totalSec 600, goal 30)", s["totalSec"] == 600 and s["goal"] == 30 and s["clockId"] == "x3", f"{s['totalSec']} {s['goal']}")
        page.evaluate("() => { window.__midnight50.debug.simulateCaptured(10); window.__midnight50.debug.skipTo(2.0); }")
        page.wait_for_timeout(250)
        s = st(page)
        rep.check("×3.0 LIVE 02:00 with 10 → continue; next 03:00・あと10体",
                  s["screen"] == "playing" and s["quota"]["cleared"] == [2] and s["quotaText"] == "次ノルマ：あと10体（03:00まで）",
                  f"{s['screen']} {s['quotaText']}")
        page.evaluate("() => { window.__midnight50.debug.simulateCaptured(19); window.__midnight50.debug.skipTo(3.0); }")
        page.wait_for_timeout(300)
        s = st(page)
        rep.check("×3.0 LIVE 03:00 with 19 → 解放 (2時間ノルマ 20体必要・あと1体不足・19 / 30)",
                  s["screen"] == "gameover" and s["quotaFail"] and s["quotaFail"]["hour"] == 3 and s["quotaFail"]["need"] == 20 and
                  s["quotaFail"]["short"] == 1 and "2時間ノルマ" in page.inner_text("#goQuotaMain") and page.inner_text("#goCaptured").strip() == "19 / 30",
                  f"{s['quotaFail']}")
        page.click("#btnGoRetry"); page.wait_for_timeout(500)
        page.evaluate("() => window.__midnight50.debug.freezeGhosts(true)")
        page.evaluate("() => { window.__midnight50.debug.simulateCaptured(20); window.__midnight50.debug.skipTo(3.0); }")
        page.wait_for_timeout(250)
        s = st(page)
        rep.check("×3.0 LIVE 03:00 with 20 → continue; next 04:00・あと10体",
                  s["screen"] == "playing" and s["quota"]["cleared"] == [2, 3] and s["quotaText"] == "次ノルマ：あと10体（04:00まで）",
                  f"{s['screen']} {s['quotaText']}")
        page.evaluate("() => { window.__midnight50.debug.simulateCaptured(29); window.__midnight50.debug.skipTo(4.0); }")
        page.wait_for_timeout(300)
        s = st(page)
        rep.check("×3.0 LIVE 04:00 with 29 → 解放 (最終ノルマ 30体必要・あと1体不足・29 / 30)",
                  s["screen"] == "gameover" and s["quotaFail"] and s["quotaFail"]["hour"] == 4 and s["quotaFail"]["need"] == 30 and
                  s["quotaFail"]["short"] == 1 and "最終ノルマ" in page.inner_text("#goQuotaMain") and page.inner_text("#goCaptured").strip() == "29 / 30",
                  f"{s['quotaFail']}")
        page.click("#btnGoRetry"); page.wait_for_timeout(500)
        page.evaluate("() => window.__midnight50.debug.freezeGhosts(true)")
        page.evaluate("() => window.__midnight50.debug.simulateCaptured(30)")
        page.wait_for_timeout(400)
        s = st(page)
        rep.check("×3.0 LIVE 30 sealed → clear 30/30 (victory screen synced to the speed goal)",
                  s["screen"] == "clear" and page.is_visible("#screenClear") and page.inner_text("#clCaptured").strip() == "30 / 30",
                  f"{s['screen']} {page.inner_text('#clCaptured')}")
        shot("20-x3-clear.png")

        # ------------------------------------------------ 9) full 50 completion on ×1.0 (scope-only reveal)
        page.click("#btnClTitle"); page.wait_for_timeout(300)
        page.click("#clockSel button[data-clock='x1']"); page.wait_for_timeout(180)
        page.click("#startBtn"); page.wait_for_timeout(600)
        page.evaluate("() => window.__midnight50.debug.freezeGhosts(true)")
        if not st(page)["scope"]:
            page.click("#btnScope")
            wait_until(page, "() => window.__midnight50.getState().scope === true", 2.0, 0.05)
        t0 = time.time(); peek_count = 0; reveal_fail = []; skip_idx = set()
        for step in range(700):
            s = st(page)
            if s["screen"] != "playing":
                break
            if not s["scope"]:
                page.evaluate("() => { const b = document.getElementById('btnScope'); if (b && !b.classList.contains('on')) b.click(); }")
                page.wait_for_timeout(120)
            emerged = page.evaluate("() => window.__midnight50.ghosts.filter(g => g.state === 'emerged').map(g => g.idx)")
            if emerged:
                page.evaluate("(i) => window.__midnight50.debug.captureNow(i)", emerged[0])
                page.evaluate("() => window.__midnight50.debug.dismissCutin()")
                page.wait_for_timeout(30)
                continue
            hidden = page.evaluate("() => window.__midnight50.ghosts.filter(g => g.state === 'hidden').map(g => g.idx)")
            hidden_try = [i for i in hidden if i not in skip_idx]
            if not hidden_try:
                break
            idx = hidden_try[0]
            ok_stand = page.evaluate("(i) => window.__midnight50.debug.standNearAnchor(i, 1.2)", idx)
            peek_count += 1
            if not ok_stand:
                reveal_fail.append((idx, "no stand pos")); skip_idx.add(idx); continue
            wait_until(page, "() => window.__midnight50.getState().ghostsEmerged > 0", 0.9, 0.05)
        s = st(page)
        rep.check("ALL 50 ghosts revealed through scoped proximity and sealed on ×1.0 → clear 50/50",
                  s["screen"] == "clear" and s["captured"] == 50 and s["codex"] == 50,
                  f"screen={s['screen']} captured={s['captured']} peeks={peek_count} fail={reveal_fail[:5]}")
        rep.notes["all50_sec"] = round(time.time() - t0, 1)
        rep.notes["all50_peeks"] = peek_count

        # ------------------------------------------------ 10) English live + 12-language key check
        page.click("#btnClTitle"); page.wait_for_timeout(300)
        page.select_option("#titleLang", "en"); page.wait_for_timeout(300)
        desc_en = page.inner_text(".title-desc")
        rep.check("EN title: copy follows ×1.0 (50 ghosts, 15 → 30 → 50), estimates unchanged",
                  "50" in desc_en and "15" in desc_en and "30" in desc_en and
                  page.evaluate("() => Array.from(document.querySelectorAll('#clockSel .clock-est')).map(e => e.textContent)") == ["30:00", "24:00", "20:00", "15:00", "10:00"],
                  desc_en)
        page.click("#startBtn"); page.wait_for_timeout(600)
        page.evaluate("() => window.__midnight50.debug.freezeGhosts(true)")
        s = st(page)
        rep.check("EN: quota badge localized (Next quota: 15 more (02:00)); naked hunt = Exploring",
                  s["lang"] == "en" and s["quotaText"] == "Next quota: 15 more (02:00)" and s["huntState"] == "explore" and
                  page.inner_text("#huntTitle").strip() == "Exploring" and
                  page.inner_text("#huntDetail").strip() == "Peek at suspicious spots with the scope",
                  f"{s['quotaText']} | {page.inner_text('#huntTitle')} | {page.inner_text('#huntDetail')}")
        en_g = page.evaluate("() => { const g = window.__midnight50.ghosts.find(g => g.state === 'hidden' && g.floor === 1); return g ? g.idx : null; }")
        page.click("#btnScope")
        wait_until(page, "() => window.__midnight50.getState().scope === true", 3.0, 0.05)
        page.evaluate("(i) => window.__midnight50.debug.standNearAnchor(i, 1.05)", en_g)
        wait_until(page, f"() => window.__midnight50.ghostInfo({en_g}).state === 'emerged'", 4.0, 0.06)
        page.evaluate("(i) => window.__midnight50.debug.aimAtGhost(i)", en_g)
        wait_until(page, f"() => window.__midnight50.getState().lockedGhost === {en_g}", 3.0, 0.05)
        wait_until(page, "() => !document.getElementById('lockReticle').classList.contains('hidden') && document.getElementById('lockHint').textContent.includes('BUSTERS') && document.getElementById('btnSuction').hidden === false", 3.0, 0.05)
        page.wait_for_timeout(200)
        s = st(page)
        rep.check("EN scope: locked ghost; button label BUSTERS & lock hint mentions BUSTERS (no ja leftover)",
                  s["scope"] is True and s["lockedGhost"] == en_g and
                  page.inner_text("#suctionLabel").strip() == "BUSTERS" and "BUSTERS" in page.inner_text("#lockHint").strip() and
                  "捕獲" not in page.inner_text("#lockHint") and "バスターズ" not in page.inner_text("#lockHint"),
                  f"{page.inner_text('#suctionLabel')} | {page.inner_text('#lockHint')} | {page.inner_text('#huntTitle')}")
        sharpen(page); shot("21-en-busters.png")
        # EN ×3.0 badge
        page.click("#btnPause"); page.wait_for_timeout(200)
        page.click("#btnSettingsBack"); page.wait_for_timeout(200)  # back to playing
        load_page(page, base)
        page.select_option("#titleLang", "en"); page.wait_for_timeout(200)
        page.click("#clockSel button[data-clock='x3']"); page.wait_for_timeout(180)
        desc_en3 = page.inner_text(".title-desc")
        page.click("#startBtn"); page.wait_for_timeout(600)
        s = st(page)
        rep.check("EN ×3.0: copy 30 ghosts / 10 → 20 → 30, clock note Est. 10:00, quota Next quota: 10 more (02:00), chip /30",
                  "30" in desc_en3 and "10" in desc_en3 and "20" in desc_en3 and "10:00" in page.inner_text("#clockNote") and
                  s["quotaText"] == "Next quota: 10 more (02:00)" and page.inner_text("#numGhostTotal").strip() == "30" and s["goal"] == 30,
                  f"{desc_en3} | {page.inner_text('#clockNote')} | {s['quotaText']} | /{page.inner_text('#numGhostTotal')}")
        i18n_chk = page.evaluate("""async () => {
            const m = await import('./js/i18n.js?v=0.8.1');
            const I = m.I18N; const need = ['btn.suction','hunt.buttonCapture','hunt.explore','hunt.exploreHelp','hunt.silent','hunt.silentHelp','title.desc','howto.goal.b','howto.quota.b','clock.note','clear.sub'];
            const bad = [];
            for (const lang of Object.keys(I)) {
              for (const k of need) if (!I[lang][k] || typeof I[lang][k] !== 'string') bad.push(lang + ':' + k);
              for (const k of ['title.desc','howto.quota.b','clock.note'])
                for (const ph of ['{q1}','{q2}','{q3}']) if (!I[lang][k].includes(ph)) bad.push(lang + ':' + k + ':ph');
              for (const k of ['title.desc','howto.goal.b','howto.quota.b','clear.sub']) if (!I[lang][k].includes('{goal}')) bad.push(lang + ':' + k + ':goal');
              if (I[lang]['hunt.nakedMarker'] !== '') bad.push(lang + ':nakedMarker');
            }
            return { langs: Object.keys(I).length, jaBtn: I.ja['btn.suction'], enBtn: I.en['btn.suction'], bad };
        }""")
        rep.check("12 languages: バスターズ/BUSTERS, explore/silent keys, quota placeholders, no 気配 marker key",
                  i18n_chk["langs"] == 12 and i18n_chk["jaBtn"] == "バスターズ" and i18n_chk["enBtn"] == "BUSTERS" and i18n_chk["bad"] == [],
                  i18n_chk)

        # perf + error budget
        s = st(page)
        rep.notes["cpuMs"] = s.get("cpuMs")
        rep.check("performance sane under swiftshader (render ≤ 60ms avg)", bool(s.get("cpuMs")) and s["cpuMs"]["ren"] <= 60, s.get("cpuMs"))
        rep.check("zero console errors / page errors / failed requests / HTTP≥400 on main page", len([e for e in rep.errors if e.startswith("[main]")]) == 0,
                  [e for e in rep.errors if e.startswith("[main]")][:5])

        # ------------------------------------------------ 11) ghost-preview.html
        ctx2 = browser.new_context(viewport={"width": 900, "height": 1200}, device_scale_factor=1, locale="ja-JP")
        pv = ctx2.new_page()
        rep.attach(pv, "preview")
        pv.goto(base + "ghost-preview.html", wait_until="load", timeout=60000)
        pv.wait_for_function("window.__ghostPreview && window.__ghostPreview.ready", timeout=20000)
        prev = None
        for _ in range(25):
            prev = pv.evaluate("""() => {
                const g = window.__ghostPreview;
                const painted = Array.from(document.querySelectorAll('#grid canvas')).map((c) => {
                    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 24) n++;
                    return n; });
                return { loaded: g.loaded, total: g.total, painted }; }""")
            if prev["loaded"] == 7 and len(prev["painted"]) == 7 and all(n > 1500 for n in prev["painted"]):
                break
            pv.wait_for_timeout(300)
        rep.check("ghost-preview: 7/7 WebP archetypes loaded & every canvas painted",
                  prev["loaded"] == 7 and prev["total"] == 7 and len(prev["painted"]) == 7 and all(n > 1500 for n in prev["painted"]), prev)
        rep.check("zero console errors on ghost-preview", len([e for e in rep.errors if e.startswith("[preview]")]) == 0,
                  [e for e in rep.errors if e.startswith("[preview]")][:3])
        ctx2.close()
        browser.close()

    passed = sum(1 for c in rep.checks if c["ok"])
    total = len(rep.checks)
    print("\n===============================================")
    print(f"CHECKS: {passed}/{total} PASS   errors: {len(rep.errors)}")
    for e in rep.errors:
        print("  ERR", e)
    print("NOTES:", json.dumps(rep.notes, ensure_ascii=False))
    report = {"passed": passed, "total": total, "errors": rep.errors, "notes": rep.notes, "checks": rep.checks,
              "ok": rep.passed(), "base": base, "version": "0.8.1"}
    with open(os.path.join(HERE, "verify_v08_report.json"), "w") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=1)
    if httpd:
        httpd.shutdown()
    sys.exit(0 if rep.passed() else 1)


if __name__ == "__main__":
    main()
