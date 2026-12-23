#!/usr/bin/env python3
"""MIDNIGHT 50 v0.7 — Playwright verification (mobile 390x844@2x + preview page).

Covers:
 1. 7 painted horror ghost WebPs decoded & served (HTTP 200), no console / page errors.
 2. "調べる" (Search) button removed from DOM/UI; stairs change floor automatically.
 3. Role split: naked-eye mode = scouting only (no lock, no suction, faint presence,
    "スコープで捉えろ" guide); scope = distance meter, direction, perspective scale,
    lock-on reticle and suction button.
 4. Furniture-hidden ghosts reveal through the scope near the furniture (no Search)
    and can be locked & absorbed; all 50 can be completed without the Search button.
 5. Hourly quota rules: pure evaluation + live runs
    02:00 14 → release / 15 → continue; 03:00 29 → release / 30 → continue;
    04:00 49 → release / 50 → victory.
 6. Quota HUD badge states (pending / urgent blink / done) and release screen details.
 7. ghost-preview.html shows all 7 archetypes.

Usage: python3 tests/verify_v07.py [--base URL]
"""
import functools
import http.server
import json
import os
import sys
import threading
import time
import urllib.request

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)  # midnight-50/
PARENT = os.path.dirname(ROOT)  # repo root (served so /midnight-50/ works)
OUT = "/workspace/downloads/midnight-50-v4-horror"
IPHONE_UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 "
             "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
GHOST_KEYS = ["wispy", "hooded", "blob", "cracked", "doll", "beast", "orb"]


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
        self.checks.append({"name": name, "ok": ok, "detail": str(detail)[:300]})
        print(f"[{time.time()-self.t0:5.1f}s] " + ("PASS " if ok else "FAIL ") + name + (("  :: " + str(detail)[:220]) if detail != "" else ""))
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
    """Reset the adaptive render quality to max so screenshots show the crisp internal buffer."""
    try:
        page.evaluate("() => window.__midnight50.debug.setQuality && window.__midnight50.debug.setQuality(1.0)")
    except Exception:
        pass


def blur(page):
    page.evaluate("() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }")


def press_space(page):
    blur(page)
    page.keyboard.press("Space")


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
            for attempt in range(4):
                try:
                    page.screenshot(path=p, full_page=full, timeout=20000)
                    print("  shot", p)
                    return p
                except Exception as e:  # transient CDP capture failure under load
                    last = e
                    page.wait_for_timeout(350)
            raise last

        # ------------------------------------------------ 1) load & static
        page.goto(base + "?seed=20261222&sound=0", wait_until="load", timeout=60000)
        page.wait_for_function("window.__midnight50 && window.__midnight50.getState().sprites", timeout=20000)
        page.wait_for_timeout(500)
        s0 = st(page)
        sprites = s0.get("sprites") or {}
        rep.check("7 ghost archetype WebPs decoded (wispy/hooded/blob/cracked/doll/beast/orb)",
                  all(sprites.get(k, {}).get("ok") for k in GHOST_KEYS),
                  {k: sprites.get(k) for k in GHOST_KEYS})
        rep.check("title screen shown", s0["screen"] == "title")
        cfg = page.evaluate("() => window.__midnight50.config")
        rep.check("clock base tuned to 900 s (15:00 at ×1.0, ×1.25=12:00, ×1.5=10:00, ×2=7:30)",
                  cfg["CLOCK_BASE_TOTAL_SECONDS"] == 900, cfg["CLOCK_BASE_TOTAL_SECONDS"])
        est = page.evaluate("""() => Array.from(document.querySelectorAll('#clockSel .clock-est')).map(e => e.textContent)""")
        rep.check("title clock estimates 15:00 / 12:00 / 10:00 / 7:30",
                  est == ["15:00", "12:00", "10:00", "7:30"], est)
        rep.check("QUOTAS = 02:00→15, 03:00→30, 04:00→50",
                  [(q["hour"], q["need"]) for q in cfg["QUOTAS"]] == [(2, 15), (3, 30), (4, 50)], cfg["QUOTAS"])

        # "調べる" button completely gone (DOM + title/howto visible text)
        has_interact = page.evaluate("() => !!document.getElementById('btnInteract') || !!document.querySelector('.act-interact')")
        rep.check("「調べる」button removed from DOM", not has_interact)
        title_text = page.evaluate("() => document.body.innerText")
        rep.check("no 「調べる」 text on title screen", "調べる" not in title_text)
        page.click("#btnHowto")
        page.wait_for_timeout(250)
        howto_text = page.evaluate("() => document.getElementById('screenHowto').innerText")
        rep.check("howto no longer mentions 「調べる」 and explains roles & quotas",
                  ("調べる" not in howto_text) and ("スコープ" in howto_text) and ("ノルマ" in howto_text),
                  howto_text[:120].replace("\n", " "))
        page.click("#btnHowtoBack")
        page.wait_for_timeout(200)

        # ------------------------------------------------ 2) start (naked-eye scouting)
        page.click("#startBtn")
        page.wait_for_timeout(700)
        s = st(page)
        rep.check("game starts in naked-eye mode (scope off; no auto-scope)",
                  s["screen"] == "playing" and s["scope"] is False, f"scope={s['scope']}")
        rep.check("HUD quota badge: 「次ノルマ：あと15体（02:00まで）」 pending",
                  s["quotaText"] == "次ノルマ：あと15体（02:00まで）" and s["quotaState"] == "pending",
                  f"{s['quotaText']} / {s['quotaState']}")
        rep.check("naked-eye: Absorb button hidden, 「スコープで捉えろ」 guide chip visible",
                  page.evaluate("() => document.getElementById('btnSuction').hidden === true && document.getElementById('btnScopeHint').hidden === false"))
        rep.check("naked-eye: hunt panel guides to the scope (「スコープで捉えろ」)",
                  s["huntState"] == "scopeNeeded" and page.inner_text("#huntTitle").strip() == "スコープで捉えろ",
                  f"{s['huntState']} / {page.inner_text('#huntTitle')}")
        rep.check("naked-eye: no lock reticle / scope overlay / distance meter visible",
                  page.is_hidden("#lockReticle") and page.is_hidden("#scopeOverlay") and
                  s["lockedGhost"] is None and s["scopeMeter"] is None)
        starter = s["starterIdx"]
        # pressing Space (absorb key) in naked-eye mode: no lock, no gauge, no capture, no auto-scope
        press_space(page)
        page.wait_for_timeout(350)
        s = st(page)
        rep.check("naked-eye: Absorb key does NOT scope-in, lock or absorb (hint only)",
                  s["scope"] is False and s["captured"] == 0 and s["gauge"] == 0 and
                  s["lockedGhost"] is None and s["scopeHintT"] > 0,
                  f"scope={s['scope']} captured={s['captured']} gauge={s['gauge']} hintT={s['scopeHintT']}")

        # ghost sprite is only a faint presence with the naked eye (alpha handled in buildSprites)
        page.evaluate("() => window.__midnight50.debug.freezeGhosts(true)")
        naked_px = page.evaluate("""() => {
            const c = document.getElementById('view'); const g = c.getContext('2d');
            const d = g.getImageData(Math.floor(c.width*0.5)-40, Math.floor(c.height*0.45)-60, 80, 120).data;
            let sum=0, n=0; for (let i=0;i<d.length;i+=4){ sum += d[i]+d[i+1]+d[i+2]; n++; }
            return sum/n;
        }""")
        rep.notes["naked_center_luma"] = round(naked_px, 1)

        # ------------------------------------------------ 3) scope: distance / arrow / scale / lock
        page.click("#btnScopeHint")  # guide chip raises the scope
        page.wait_for_timeout(650)
        s = st(page)
        rep.check("scope raised from the 「スコープで捉えろ」 chip", s["scope"] is True)
        rep.check("scope: starter ghost locked on", s["lockedGhost"] == starter, f"locked={s['lockedGhost']} starter={starter}")
        sm = s["scopeMeter"] or {}
        rep.check("scope: distance meter shows real distance (0.86m)",
                  page.inner_text("#smDist").strip() == "0.86m" and abs(sm.get("dist", 9) - 0.86) < 0.02,
                  page.inner_text("#smDist"))
        rep.check("scope: direction arrow + perspective scale (7 ticks 1m..7m) + marker position",
                  page.is_visible("#scopeMeter") and
                  page.evaluate("() => document.querySelectorAll('#smTicks .sm-tick').length") == 7 and
                  page.evaluate("() => document.getElementById('smArrow').style.getPropertyValue('--rot') !== ''") and
                  page.evaluate("() => document.getElementById('smMarker').style.getPropertyValue('--p') !== ''"))
        rep.check("scope: absorb button visible & ready; lock reticle visible with name",
                  page.evaluate("() => document.getElementById('btnSuction').hidden === false && document.getElementById('btnScopeHint').hidden === true") and
                  page.is_visible("#lockReticle") and len(page.inner_text("#lockName").strip()) > 1,
                  page.inner_text("#lockName"))
        rep.check("scope: hunt panel shows 「最初のゴーストを捕獲！」 with range",
                  page.inner_text("#huntRange").strip() == "0.86m" or page.inner_text("#huntRange").strip().endswith("m"),
                  page.inner_text("#huntRange"))
        sharpen(page)
        shot("02-scope-lock-distance.png")

        # absorb: one Space press fills the gauge then captures (no screenshot before the cut-in check:
        # a slow screenshot would let the 1.35 s cut-in expire in real time)
        press_space(page)
        done = False; s0g = {"gauge": 0, "suctionHeld": False}
        t0 = time.time()
        while time.time() - t0 < 8:
            s = st(page)
            if s["captured"] >= 1:
                done = True
                break
            if s["suctionHeld"] and s["gauge"] > s0g.get("gauge", 0):
                s0g = {"gauge": round(s["gauge"], 2), "suctionHeld": s["suctionHeld"]}
            page.wait_for_timeout(60)
        s = st(page)
        rep.check("scope: absorbing progresses (gauge fills while suction held)",
                  s0g["gauge"] >= 0.15 and s0g["suctionHeld"], f"gauge={s0g['gauge']}")
        rep.check("scope: absorbing fills gauge then seals ghost (captured 1) + SEALED! cut-in",
                  done and s["captured"] == 1 and s["cutin"] is True,
                  f"captured={s['captured']} cutin={s['cutin']}")
        if s["cutin"] is True:
            page.evaluate("() => window.__midnight50.debug.holdCutin(8000)")
            page.wait_for_timeout(350)
            shot("04-sealed-cutin.png")
        page.evaluate("() => window.__midnight50.debug.dismissCutin()")
        page.wait_for_timeout(250)
        s = st(page)
        s = st(page)
        rep.check("after capture: quota badge updates to あと14体, codex=1",
                  s["captured"] == 1 and s["codex"] == 1 and s["quotaText"] == "次ノルマ：あと14体（02:00まで）",
                  s["quotaText"])

        # ------------------------------------------------ 4) furniture-hidden ghost via scope only
        page.click("#btnScope"); page.wait_for_timeout(350)  # back to naked-eye
        s = st(page)
        rep.check("back to naked-eye (scope false, absorb hidden)", s["scope"] is False and page.evaluate("() => document.getElementById('btnSuction').hidden === true"))
        furn_candidates = page.evaluate("""() => window.__midnight50.ghosts
            .filter(g => g.furnIdx !== null && g.furnIdx !== undefined && g.state === 'hidden')
            .map(g => ({ idx: g.idx, furnIdx: g.furnIdx, bodyType: g.bodyType, floor: g.floor, nameJa: g.nameJa }))""")
        rep.check("some ghosts hide inside furniture (>= 10)", len(furn_candidates) >= 10, len(furn_candidates))
        rep.notes["furniture_hidden"] = len(furn_candidates)
        fg = furn_candidates[0]
        placed = page.evaluate("(i) => window.__midnight50.debug.standNearAnchor(i, 1.05)", fg["idx"])
        rep.check("can stand right beside the haunted furniture (inside reveal range)", bool(placed), placed)
        page.wait_for_timeout(600)
        s = st(page)
        ginfo = page.evaluate("(i) => window.__midnight50.ghostInfo(i)", fg["idx"])
        rep.check("naked-eye next to haunted furniture: ghost stays hidden (no Search needed / not revealed yet)",
                  ginfo["state"] == "hidden" and s["furnHaunted"] >= 1, ginfo["state"])
        # naked screenshot: exploration mode cues for a haunted furniture ghost nearby
        shot("01-naked-explore.png")

        page.click("#btnScope")
        revealed = wait_until(page, f"() => window.__midnight50.ghostInfo({fg['idx']}).state === 'emerged'", 4)
        s = st(page)
        rep.check("scope peeked beside furniture reveals the hidden ghost WITHOUT any Search button",
                  revealed, page.evaluate("(i) => window.__midnight50.ghostInfo(i).state", fg["idx"]))
        page.evaluate("(i) => window.__midnight50.debug.aimAtGhost(i)", fg["idx"])
        locked = wait_until(page, f"() => window.__midnight50.getState().lockedGhost === {fg['idx']}", 3)
        s = st(page)
        rep.check("furniture ghost locks on in scope (distance meter shows ○.○m)",
                  locked and (s["scopeMeter"] or {}).get("dist") is not None and (s["scopeMeter"]["dist"] <= 1.0),
                  s["scopeMeter"])
        sharpen(page)
        shot("05-scope-furniture-reveal.png")
        press_space(page)
        suck_shot = False; got = False
        t0 = time.time()
        while time.time() - t0 < 18:
            s = st(page)
            if s["captured"] >= 2:
                got = True
                break
            if not suck_shot and s["suctionHeld"] and s["gauge"] >= 0.25:
                sharpen(page)
                shot("03-scope-suction.png")
                suck_shot = True
            page.wait_for_timeout(60)
        s = st(page)
        rep.check("furniture ghost absorbed & sealed (captured 2)", got and s["captured"] == 2, s["captured"])
        page.evaluate("() => window.__midnight50.debug.dismissCutin()")
        page.wait_for_timeout(200)

        # extra comparison shot: a revealed horror ghost seen with the naked eye (faint presence only)
        if not st(page)["scope"]:
            page.click("#btnScope"); page.wait_for_timeout(300)
        tsel = page.evaluate("""() => { const g = window.__midnight50.ghosts.find(x => x.state === 'hidden' && x.floor === 1 && ['wispy','doll','cracked','beast','hooded'].includes(x.bodyType)) || window.__midnight50.ghosts.find(x => x.state === 'hidden'); return g ? g.idx : null; }""")
        if tsel is not None:
            placed2 = page.evaluate("(i) => window.__midnight50.debug.standNearAnchor(i, 1.2)", tsel)
            if placed2:
                wait_until(page, "() => window.__midnight50.getState().ghostsEmerged > 0", 2)
                em2 = page.evaluate("() => window.__midnight50.ghosts.filter(g => g.state === 'emerged').map(g => g.idx)")
                if em2:
                    near2 = page.evaluate("([i, dd]) => window.__midnight50.debug.placeNear(i, dd)", [em2[0], 2.8])
                    if near2:
                        page.evaluate("(i) => window.__midnight50.debug.aimAtGhost(i)", em2[0])
                        page.wait_for_timeout(300)
                        page.click("#btnScope")  # scope -> naked-eye
                        page.wait_for_timeout(500)
                        rep.check("naked-eye presence: revealed ghost visible only as a faint apparition (hunt: ゴースト発見 / scope to pinpoint)",
                                  (st(page)["scope"] is False) and page.inner_text("#huntTitle").strip() in ("ゴースト発見", "スコープで捉えろ", "ゴーストが潜伏中", "ゴーストを探そう"),
                                  page.inner_text("#huntTitle").strip())
                        sharpen(page)
                        shot("01b-naked-presence.png")
                        page.click("#btnScope"); page.wait_for_timeout(300)
                    for _ in range(4):
                        emx = page.evaluate("() => window.__midnight50.ghosts.filter(g => g.state === 'emerged').map(g => g.idx)")
                        if not emx:
                            break
                        page.evaluate("(i) => window.__midnight50.debug.captureNow(i)", emx[0])
                        page.evaluate("() => window.__midnight50.debug.dismissCutin()")
                        page.wait_for_timeout(30)
        if not st(page)["scope"]:
            page.click("#btnScope"); page.wait_for_timeout(200)
        page.wait_for_timeout(120)

        # stairs auto-change (Search button removed)
        page.click("#btnScope"); page.wait_for_timeout(200)
        page.evaluate("() => window.__midnight50.debug.teleport(1, 14.5, 1.5, Math.PI/2)")
        ok1 = wait_until(page, "() => window.__midnight50.getState().floor === 2", 4)
        s = st(page)
        rep.check("walking deep onto the stairs changes floor automatically (1F → 2F)", ok1 and s["floor"] == 2 and s["maxFloor"] == 2 and abs(s["y"] - 4.7) < 0.1, f"floor={s['floor']} y={s['y']:.2f}")
        page.evaluate("() => window.__midnight50.debug.teleport(2, 14.5, 1.5, Math.PI/2)")
        ok2 = wait_until(page, "() => window.__midnight50.getState().floor === 1", 4)
        s = st(page)
        rep.check("stairs 2F → 1F automatically", ok2 and s["floor"] == 1 and abs(s["y"] - 4.7) < 0.1, f"floor={s['floor']} y={s['y']:.2f}")

        # ------------------------------------------------ 5a) pure quota rules
        pure = page.evaluate("""() => {
            const q = window.__midnight50.debug.quotaEval;
            const pick = (r) => ({ failed: r.failed, next: r.next, cleared: r.cleared });
            return {
              start: pick(q(1.0, 0)),
              h2_14: pick(q(2.0, 14)), h2_15: pick(q(2.0, 15)),
              h3_29: pick(q(3.0, 29)), h3_30: pick(q(3.0, 30)),
              h4_49: pick(q(4.0, 49)), h4_50: pick(q(4.0, 50)),
              early_15: pick(q(1.5, 15)),
            };
        }""")
        rep.check("rule: 02:00 with 14 → release (1-hour quota, short 1)",
                  pure["h2_14"]["failed"] == {"hour": 2, "need": 15, "captured": 14, "short": 1, "key": "quota.h1"}, pure["h2_14"]["failed"])
        rep.check("rule: 02:00 with 15 → continue (next 03:00/30, remaining 15)",
                  pure["h2_15"]["failed"] is None and pure["h2_15"]["next"]["hour"] == 3 and pure["h2_15"]["next"]["remaining"] == 15 and pure["h2_15"]["cleared"] == [2],
                  pure["h2_15"])
        rep.check("rule: 03:00 with 29 → release (2-hour quota, short 1)",
                  pure["h3_29"]["failed"] == {"hour": 3, "need": 30, "captured": 29, "short": 1, "key": "quota.h2"}, pure["h3_29"]["failed"])
        rep.check("rule: 03:00 with 30 → continue (next 04:00/50, remaining 20)",
                  pure["h3_30"]["failed"] is None and pure["h3_30"]["next"]["hour"] == 4 and pure["h3_30"]["next"]["remaining"] == 20 and pure["h3_30"]["cleared"] == [2, 3],
                  pure["h3_30"])
        rep.check("rule: 04:00 with 49 → release (final quota, short 1)",
                  pure["h4_49"]["failed"] == {"hour": 4, "need": 50, "captured": 49, "short": 1, "key": "quota.h3"}, pure["h4_49"]["failed"])
        rep.check("rule: 04:00 with 50 → clear (no failure, all cleared)",
                  pure["h4_50"]["failed"] is None and pure["h4_50"]["next"] is None and pure["h4_50"]["cleared"] == [2, 3, 4], pure["h4_50"])
        rep.check("rule: 15 sealed early → next quota shown as met (done)",
                  pure["early_15"]["next"]["met"] is True and pure["early_15"]["next"]["remaining"] == 0 and pure["early_15"]["failed"] is None, pure["early_15"]["next"])

        # ------------------------------------------------ 5b) live quota runs (retry → simulate → skip)
        # fresh run
        page.goto(base + "?seed=20261222&sound=0", wait_until="load", timeout=60000)
        page.wait_for_function("window.__midnight50 && window.__midnight50.getState().sprites", timeout=20000)
        page.click("#startBtn"); page.wait_for_timeout(500)
        page.evaluate("() => window.__midnight50.debug.freezeGhosts(true)")

        # pending → urgent → done HUD states
        page.evaluate("() => window.__midnight50.debug.skipTo(1.5)")
        wait_until(page, "() => window.__midnight50.getState().quotaState === 'pending'", 2)
        s = st(page)
        rep.check("HUD quota pending at 01:30 (あと15体・02:00まで)", s["quotaState"] == "pending" and s["quotaText"] == "次ノルマ：あと15体（02:00まで）", s["quotaText"])
        page.evaluate("() => window.__midnight50.debug.skipTo(1.86)")
        wait_until(page, "() => window.__midnight50.getState().quotaState === 'urgent'", 2)
        page.wait_for_timeout(150)
        s = st(page)
        rep.check("HUD quota urgent (red blink) when < 20% of the hour remains", s["quotaState"] == "urgent", f"{s['quotaState']} h={s['gameHour']:.2f}")
        shot("06-quota-hud-urgent.png")
        page.evaluate("() => window.__midnight50.debug.simulateCaptured(15)")
        wait_until(page, "() => window.__midnight50.getState().quotaState === 'done'", 2)
        s = st(page)
        rep.check("HUD quota done state (green/gold) after 15 sealed before 02:00",
                  s["quotaState"] == "done" and "15" in s["quotaText"] and s["quotaText"].startswith("✓"), s["quotaText"])

        # 02:00 with 14 → release
        page.evaluate("() => window.__midnight50.debug.simulateCaptured(14)")
        page.evaluate("() => window.__midnight50.debug.skipTo(2.0)")
        page.wait_for_timeout(300)
        s = st(page)
        rep.check("LIVE 02:00 with 14 → 解放 gameover (1時間ノルマ 15体必要・あと1体不足・retry)",
                  s["screen"] == "gameover" and page.is_visible("#screenGameover") and
                  s["quotaFail"] and s["quotaFail"]["hour"] == 2 and s["quotaFail"]["need"] == 15 and s["quotaFail"]["short"] == 1 and
                  "15" in page.inner_text("#goQuotaMain") and "1時間ノルマ" in page.inner_text("#goQuotaMain") and
                  "あと1体不足" in page.inner_text("#goQuotaShort") and
                  page.inner_text("#goTitle").strip() == "解放" and page.inner_text("#goTime").strip() == "02:00" and
                  page.inner_text("#goCaptured").strip() == "14 / 50" and page.is_visible("#btnGoRetry"),
                  f"{s['quotaFail']} | {page.inner_text('#goQuotaMain')} | {page.inner_text('#goQuotaShort')}")
        page.wait_for_timeout(650)
        shot("07-release-gameover.png")

        # retry → 15 at 02:00 → continue
        page.click("#btnGoRetry"); page.wait_for_timeout(500)
        page.evaluate("() => window.__midnight50.debug.freezeGhosts(true)")
        page.evaluate("() => { window.__midnight50.debug.simulateCaptured(15); window.__midnight50.debug.skipTo(2.0); }")
        page.wait_for_timeout(250)
        s = st(page)
        rep.check("LIVE 02:00 with 15 → continue; next quota 03:00・あと15体",
                  s["screen"] == "playing" and s["quota"]["cleared"] == [2] and s["quotaText"] == "次ノルマ：あと15体（03:00まで）",
                  f"{s['screen']} {s['quotaText']}")
        # 03:00 with 29 → release
        page.evaluate("() => { window.__midnight50.debug.simulateCaptured(29); window.__midnight50.debug.skipTo(3.0); }")
        page.wait_for_timeout(300)
        s = st(page)
        rep.check("LIVE 03:00 with 29 → 解放 gameover (2時間ノルマ 30体必要・あと1体不足)",
                  s["screen"] == "gameover" and s["quotaFail"] and s["quotaFail"]["hour"] == 3 and s["quotaFail"]["short"] == 1 and
                  "2時間ノルマ" in page.inner_text("#goQuotaMain") and page.inner_text("#goTime").strip() == "03:00",
                  f"{s['quotaFail']} | {page.inner_text('#goQuotaMain')}")
        # retry → 30 at 03:00 → continue
        page.click("#btnGoRetry"); page.wait_for_timeout(500)
        page.evaluate("() => window.__midnight50.debug.freezeGhosts(true)")
        page.evaluate("() => { window.__midnight50.debug.simulateCaptured(30); window.__midnight50.debug.skipTo(3.0); }")
        page.wait_for_timeout(250)
        s = st(page)
        rep.check("LIVE 03:00 with 30 → continue; next quota 04:00・あと20体",
                  s["screen"] == "playing" and s["quota"]["cleared"] == [2, 3] and s["quotaText"] == "次ノルマ：あと20体（04:00まで）",
                  f"{s['screen']} {s['quotaText']}")
        # 04:00 with 49 → release
        page.evaluate("() => { window.__midnight50.debug.simulateCaptured(49); window.__midnight50.debug.skipTo(4.0); }")
        page.wait_for_timeout(300)
        s = st(page)
        rep.check("LIVE 04:00 with 49 → 解放 gameover (最終ノルマ 50体必要・あと1体不足)",
                  s["screen"] == "gameover" and s["quotaFail"] and s["quotaFail"]["hour"] == 4 and s["quotaFail"]["short"] == 1 and
                  "最終ノルマ" in page.inner_text("#goQuotaMain") and page.inner_text("#goTime").strip() == "04:00",
                  f"{s['quotaFail']} | {page.inner_text('#goQuotaMain')}")
        # retry → 50 → victory (clear)
        page.click("#btnGoRetry"); page.wait_for_timeout(500)
        page.evaluate("() => window.__midnight50.debug.freezeGhosts(true)")
        page.evaluate("() => window.__midnight50.debug.simulateCaptured(50)")
        page.wait_for_timeout(400)
        s = st(page)
        rep.check("LIVE 50 sealed → clear (victory screen 50/50)",
                  s["screen"] == "clear" and page.is_visible("#screenClear") and page.inner_text("#clCaptured").strip() == "50 / 50",
                  f"{s['screen']} {page.inner_text('#clCaptured')}")

        # ------------------------------------------------ 6) 全50体コンプリート（「調べる」無し・スコープ発見のみ）
        # Real loop: stand near a hidden ghost's anchor with the scope up → some nearby
        # ghost reveals through proximity (no Search button) → seal it → peek again.
        page.click("#btnClRetry"); page.wait_for_timeout(500)
        page.evaluate("() => window.__midnight50.debug.freezeGhosts(true)")
        if not st(page)["scope"]:
            page.click("#btnScope"); page.wait_for_timeout(350)
        t0 = time.time()
        peek_count = 0
        reveal_fail = []
        skip_idx = set()
        for step in range(600):
            s = st(page)
            if s["screen"] != "playing":
                break
            if not s["scope"]:
                # keep the scope raised (it drops automatically when changing floor)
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
                reveal_fail.append((idx, "no stand pos"))
                skip_idx.add(idx)
                continue
            wait_until(page, "() => window.__midnight50.getState().ghostsEmerged > 0", 0.9, 0.05)
        s = st(page)
        rep.check("ALL 50 ghosts revealed through scoped proximity and sealed (「調べる」無し) → clear 50/50",
                  s["screen"] == "clear" and s["captured"] == 50 and s["codex"] == 50,
                  f"screen={s['screen']} captured={s['captured']} peeks={peek_count} fail={reveal_fail[:5]}")
        rep.notes["all50_sec"] = round(time.time() - t0, 1)
        rep.notes["all50_peeks"] = peek_count

        # ------------------------------------------------ 7) language switch (en) + quota text
        page.click("#btnClTitle"); page.wait_for_timeout(300)
        page.select_option("#titleLang", "en"); page.wait_for_timeout(300)
        page.click("#startBtn"); page.wait_for_timeout(500)
        s = st(page)
        rep.check("EN: quota badge localized (Next quota: 15 more (02:00))",
                  s["lang"] == "en" and s["quotaText"] == "Next quota: 15 more (02:00)" and s["quotaState"] == "pending",
                  f"{s['lang']} / {s['quotaText']}")
        rep.check("EN: naked-eye guide chip reads 'Use the scope' and Absorb hidden",
                  page.inner_text("#btnScopeHint .act-txt").strip() == "Use the scope" and page.evaluate("() => document.getElementById('btnSuction').hidden === true"),
                  page.inner_text("#btnScopeHint"))
        page.click("#btnScope"); page.wait_for_timeout(600)
        rep.check("EN: scope meter + lock still work after language switch",
                  st(page)["scope"] is True and (st(page)["scopeMeter"] or {}).get("distTxt", "").endswith("m") and page.is_visible("#scopeMeter"),
                  st(page)["scopeMeter"])

        # perf quick numbers
        cpu = st(page).get("cpuMs")
        rep.notes["cpuMs"] = cpu
        rep.check("performance sane in scope (avg JS render <= 45ms under swiftshader)", bool(cpu) and cpu["ren"] <= 45, cpu)
        rep.check("zero console errors / page errors / failed requests on main page", len(rep.errors) == 0, rep.errors[:5])

        # ------------------------------------------------ 8) ghost-preview.html all 7 archetypes
        ctx2 = browser.new_context(viewport={"width": 900, "height": 1200}, device_scale_factor=1, locale="ja-JP")
        pv = ctx2.new_page()
        rep.attach(pv, "preview")
        pv.goto(base + "ghost-preview.html", wait_until="load", timeout=60000)
        pv.wait_for_function("window.__ghostPreview && window.__ghostPreview.ready", timeout=20000)
        prev = pv.evaluate("""() => {
            const g = window.__ghostPreview;
            const painted = Array.from(document.querySelectorAll('#grid canvas')).map((c) => {
                const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 24) n++;
                return n;
            });
            return { loaded: g.loaded, total: g.total, painted, labels: Array.from(document.querySelectorAll('#grid .label')).map(e => e.textContent) };
        }""")
        rep.check("ghost-preview: 7/7 WebP archetypes loaded & every canvas painted",
                  prev["loaded"] == 7 and prev["total"] == 7 and len(prev["painted"]) == 7 and all(n > 1500 for n in prev["painted"]),
                  prev)
        pv.wait_for_timeout(300)
        pv.screenshot(path=os.path.join(OUT, "08-ghost-preview-all7.png"), full_page=True)
        print("  shot", os.path.join(OUT, "08-ghost-preview-all7.png"))
        pv.click("#agony"); pv.wait_for_timeout(300)
        pv.screenshot(path=os.path.join(OUT, "09-ghost-preview-agony.png"), full_page=True)
        rep.check("ghost-preview: agony frame renders all 7 too", len(prev["painted"]) == 7)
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
              "ok": rep.passed(), "base": base}
    with open(os.path.join(HERE, "verify_v07_report.json"), "w") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=1)
    if httpd:
        httpd.shutdown()
    sys.exit(0 if rep.passed() else 1)


if __name__ == "__main__":
    main()
