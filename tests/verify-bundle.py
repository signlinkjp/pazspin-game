#!/usr/bin/env python3
"""PAZSPIN v0.2.4 (iOS bundle) — browser verification and screenshots.

Usage: verify-v024.py <url> <out-dir>
Opens the committed iOS bundle (Pazspin/www/index.html) in Chromium over HTTP or
file://, drives the real UI, records console/page errors and failed requests,
and captures screenshots. Exits non-zero when a check fails.
"""
import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = sys.argv[1]
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)

logs = []
results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + ((" — " + detail) if detail else ""))


def attach(pg):
    pg.on("console", lambda m: logs.append(f"console.{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    pg.on("pageerror", lambda e: logs.append(f"pageerror: {e}"))
    pg.on("requestfailed", lambda r: logs.append(f"requestfailed: {r.url} {r.failure}"))


def geom(pg):
    return pg.evaluate("""() => Object.fromEntries(['app','board','reels','chainDock','status','slotStatus'].map(id => {
        const e = document.getElementById(id); const r = e.getBoundingClientRect();
        return [id, {x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom}];
    }))""")


with sync_playwright() as p:
    browser = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, locale="ja-JP")
    pg = ctx.new_page()
    attach(pg)
    pg.goto(URL, wait_until="load")

    # --- opening animation (kept from Build 1) ---
    pg.wait_for_selector("#intro", timeout=8000)
    check("intro overlay appears", pg.locator("#intro").count() == 1)
    check("intro has 7 characters", pg.locator("#intro .intro-cell .intro-char").count() == 7,
          str(pg.locator("#intro .intro-cell").count()))
    t_intro = time.time()
    pg.screenshot(path=str(OUT / "00-intro.png"))
    pg.wait_for_selector("#intro", state="detached", timeout=6000)
    dur = time.time() - t_intro
    check("intro ends by itself in about 2s", 0.8 <= dur <= 3.5, f"{dur:.2f}s after first frame")
    check("home panel reachable after intro", pg.locator("#newBtn").is_visible())

    pg.reload(wait_until="load")
    pg.wait_for_selector("#intro", timeout=8000)
    t_skip = time.time()
    pg.mouse.click(195, 420)
    pg.wait_for_selector("#intro", state="detached", timeout=4000)
    skip = time.time() - t_skip
    check("tap skips the intro", skip < 2.2, f"{skip:.2f}s")

    ctx_rm = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                 is_mobile=True, has_touch=True, locale="ja-JP")
    ctx_rm.add_init_script("localStorage.setItem('ps-settings', JSON.stringify({motion:true}))")
    p_rm = ctx_rm.new_page()
    attach(p_rm)
    p_rm.goto(URL, wait_until="load")
    p_rm.wait_for_selector("#intro", timeout=8000)
    t_rm = time.time()
    p_rm.wait_for_selector("#intro", state="detached", timeout=4000)
    rm = time.time() - t_rm
    check("reduced motion shortens the intro", rm < 1.3, f"{rm:.2f}s")
    p_rm.screenshot(path=str(OUT / "00b-reduced-motion-home.png"))
    ctx_rm.close()

    pg.wait_for_timeout(300)
    check("title", pg.title().startswith("パズスピ"), pg.title())
    check("footer shows v0.2.4", "v0.2.4" in pg.inner_text("footer"), pg.inner_text("footer"))
    check("home start button", pg.inner_text("#newBtn").strip() == "ゲームを始める")
    pg.screenshot(path=str(OUT / "01-home-390x844.png"))

    # --- play ---
    pg.click("#newBtn")
    pg.wait_for_timeout(900)
    check("36 tiles rendered", pg.locator("#board .tile").count() == 36)
    check("single AUTO button, ON at start", pg.inner_text("#autoState").strip() == "ON")
    check("manual spin button removed", pg.locator("#spinBtn").count() == 0)
    check("24h clock format", ":" in pg.inner_text("#moves"), pg.inner_text("#moves"))
    t0 = pg.inner_text("#moves")
    g0 = geom(pg)
    check("board + reels fill the width", g0["board"]["w"] >= 390 - 12 and g0["reels"]["w"] >= 390 - 30,
          f"board {g0['board']['w']:.0f}px, reels {g0['reels']['w']:.0f}px")
    check("chain dock inside the viewport", g0["chainDock"]["b"] <= 844, f"bottom {g0['chainDock']['b']:.0f}")
    pg.screenshot(path=str(OUT / "02-play-390x844.png"))

    # --- find and perform a valid swap by tapping two tiles ---
    status = ""
    chained = False
    for attempt in range(80):
        idx = attempt % 36
        nb = [idx + 1 if idx % 6 < 5 else None, idx - 1 if idx % 6 > 0 else None,
              idx + 6 if idx < 30 else None, idx - 6 if idx >= 6 else None]
        nb = [x for x in nb if x is not None]
        for j in nb:
            pg.locator(f'#board .tile[data-index="{idx}"]').click()
            pg.locator(f'#board .tile[data-index="{j}"]').click()
            pg.wait_for_timeout(380)
            status = pg.inner_text("#status")
            if "連鎖" in status or "SPIN" in status or "TIME" in status:
                chained = True
                break
        if chained:
            break
    check("a valid swap chains", chained, status)
    try:
        pg.wait_for_function("document.getElementById('score').textContent.replace(/[^0-9]/g,'') !== '0'", timeout=4000)
        scored = True
    except Exception:
        scored = False
    score = pg.inner_text("#score")
    check("score increased after chain", scored, score)
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(OUT / "03-chain-390x844.png"))

    # --- clock runs ---
    pg.wait_for_timeout(2200)
    t1 = pg.inner_text("#moves")
    check("clock counts down", t0 != t1, f"{t0} -> {t1}")

    # --- settings ---
    pg.click("#settingsBtn")
    pg.wait_for_timeout(400)
    check("settings opens", pg.locator("#settingsModal").is_visible())
    check("settings rows", pg.locator("#settingsModal label").count() >= 6,
          str(pg.locator("#settingsModal label").count()))
    check("drag-limit select removed", pg.locator("#dragTime").count() == 0)
    check("show-chain switch added", pg.locator("#showChain").count() == 1)
    pg.screenshot(path=str(OUT / "04-settings-390x844.png"))

    # show-chain OFF keeps the board coordinates
    pg.uncheck("#showChain")
    pg.wait_for_timeout(300)
    vis = pg.locator("#chainDock").evaluate("e => getComputedStyle(e).visibility")
    pg.click("#closeSettings")
    pg.wait_for_timeout(400)
    g1 = geom(pg)
    check("chain dock hides when switch is OFF", vis == "hidden", vis)
    check("board geometry unchanged with the dock hidden", g1["board"] == g0["board"],
          f"{g1['board']} vs {g0['board']}")
    pg.screenshot(path=str(OUT / "04b-chain-off-390x844.png"))
    pg.click("#settingsBtn")
    pg.wait_for_timeout(250)
    pg.check("#showChain")
    pg.wait_for_timeout(300)
    pg.click("#closeSettings")
    pg.wait_for_timeout(300)
    check("chain dock returns when switch is ON",
          pg.locator("#chainDock").evaluate("e => getComputedStyle(e).visibility") == "visible")

    # language switch EN
    pg.click("#settingsBtn")
    pg.wait_for_timeout(300)
    pg.select_option("#lang", "en")
    pg.wait_for_timeout(500)
    check("english UI applies", pg.inner_text("#newBtn").strip().lower() == "new game", pg.inner_text("#newBtn"))
    pg.screenshot(path=str(OUT / "05-en-settings-390x844.png"))
    pg.select_option("#lang", "ja")
    pg.wait_for_timeout(300)

    pg.select_option("#font", "large")
    pg.wait_for_timeout(300)
    check("large text class", pg.evaluate("document.body.classList.contains('large')"))
    pg.select_option("#font", "normal")
    pg.wait_for_timeout(200)
    pg.click("#closeSettings")
    pg.wait_for_timeout(300)

    # --- help / paytable ---
    pg.click("#settingsBtn")
    pg.wait_for_timeout(250)
    pg.click("#settingsHelp")
    pg.wait_for_timeout(500)
    check("help opens", pg.locator("#helpModal").is_visible())
    check("paytable rows", pg.locator("#helpModal .paytable tbody tr").count() == 8,
          str(pg.locator("#helpModal .paytable tbody tr").count()))
    check("special guide cards", pg.locator("#helpModal .special-guide").count() == 6,
          str(pg.locator("#helpModal .special-guide").count()))
    pg.screenshot(path=str(OUT / "06-help-390x844.png"))
    pg.click("#closeHelp")
    pg.wait_for_timeout(200)
    pg.click("#closeSettings")
    pg.wait_for_timeout(300)

    # --- 3D world ---
    pg.reload(wait_until="load")
    pg.wait_for_timeout(1500)
    pg.click("#worldBtn")
    pg.wait_for_timeout(3500)
    loading_text = pg.inner_text("#worldLoading")
    check("3D world renders", not loading_text.strip().startswith("この環境"), loading_text)
    check("world count label", "/" in pg.inner_text("#worldCount"), pg.inner_text("#worldCount"))
    pg.screenshot(path=str(OUT / "07-world-390x844.png"))
    pg.click("#worldCatalogBtn")
    pg.wait_for_timeout(600)
    check("catalog opens", pg.locator("#worldCatalog").is_visible())
    check("catalog cards", pg.locator("#worldCatalogList .world-card").count() == 14,
          str(pg.locator("#worldCatalogList .world-card").count()))
    pg.screenshot(path=str(OUT / "08-world-catalog-390x844.png"))
    pg.click("#worldBack")
    pg.wait_for_timeout(400)
    pg.click("#worldBack")
    pg.wait_for_timeout(600)
    check("world closes", not pg.locator("#worldModal").is_visible(),
          pg.evaluate("document.getElementById('worldModal').className"))

    # --- JOPY: body then a normal tile, no chooser; cancel does not consume ---
    seed_base = {"scoreSchema": 2, "matchSchema": 2, "reel": ["A"] * 9, "spins": 0, "creditSchema": 1,
                 "lastChain": 0, "lastCredit": 0, "lastRecovery": 0, "wands": 0, "fever": 0,
                 "score": 5000, "startBest": 0, "autoSpin": False, "queue": [], "rewardQueue": [],
                 "pending": None, "pendingSpin": None, "started": 0, "elapsed": 0, "remainingMs": 90000}
    syms = ["A", "J", "Q", "K", "X"]
    board = [syms[(2 * (i // 6) + (i % 6)) % 5] for i in range(36)]
    board[0] = "x"
    seed = dict(seed_base, board=board)
    ctx3 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                               is_mobile=True, has_touch=True, locale="ja-JP")
    ctx3.add_init_script("localStorage.setItem('ps-timed-game-v1', %s)" % json.dumps(json.dumps(seed)))
    p3 = ctx3.new_page()
    attach(p3)
    p3.goto(URL, wait_until="load")
    p3.wait_for_timeout(1500)
    check("resume button offered", p3.locator("#resumeBtn").is_visible())
    p3.click("#resumeBtn", timeout=5000)
    p3.wait_for_timeout(600)
    check("resume turns AUTO ON", p3.inner_text("#autoState").strip() == "ON")
    p3.click("#autoBtn")
    p3.wait_for_timeout(200)
    p3.locator('[data-index="0"]').click()
    p3.wait_for_timeout(300)
    check("JOPY opens no type chooser", p3.locator("#chooseModal").evaluate("e => e.classList.contains('hidden')"))
    check("JOPY asks for a board tile", "ジョーピー" in p3.inner_text("#status"), p3.inner_text("#status"))
    p3.screenshot(path=str(OUT / "09-jopy-390x844.png"))
    p3.click("#cancelSpecial")
    p3.wait_for_timeout(300)
    check("JOPY cancel keeps the tile", p3.locator('[data-index="0"]').get_attribute("data-symbol") == "x")
    p3.locator('[data-index="0"]').click()
    p3.wait_for_timeout(200)
    p3.locator('[data-index="1"]').click()
    p3.wait_for_timeout(120)
    check("JOPY effect glows", p3.locator(".effect-glow").count() > 0,
          str(p3.locator(".effect-glow").count()))
    t_glow = time.time()
    p3.wait_for_selector(".effect-glow", state="detached", timeout=6000)
    glow_ms = (time.time() - t_glow) * 1000 + 120
    check("JOPY glow lasts about 500ms (not the 155ms chain flash)", 400 <= glow_ms <= 1600,
          f"{glow_ms:.0f}ms total")

    # --- AUTO spins by itself; OFF stops the next spin ---
    seed_auto = dict(seed_base, board=board, spins=3, remainingMs=120000)
    seed_auto["board"] = [syms[(2 * (i // 6) + (i % 6)) % 5] for i in range(36)]
    ctx5 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                               is_mobile=True, has_touch=True, locale="ja-JP")
    ctx5.add_init_script("localStorage.setItem('ps-timed-game-v1', %s)" % json.dumps(json.dumps(seed_auto)))
    p5 = ctx5.new_page()
    attach(p5)
    p5.goto(URL, wait_until="load")
    p5.wait_for_timeout(1500)
    p5.click("#resumeBtn", timeout=5000)
    p5.wait_for_timeout(7000)
    spins_after = p5.evaluate("JSON.parse(localStorage.getItem('ps-timed-game-v1')).spins")
    pending = p5.evaluate("JSON.parse(localStorage.getItem('ps-timed-game-v1')).pendingSpin")
    check("AUTO consumes a credit on its own", spins_after < 3, f"spins={spins_after}, pendingSpin={'set' if pending else 'none'}")
    p5.click("#autoBtn")
    p5.wait_for_timeout(6500)
    spins_off = p5.evaluate("JSON.parse(localStorage.getItem('ps-timed-game-v1')).spins")
    check("AUTO OFF stops the next spin", spins_off == spins_after, f"{spins_after} -> {spins_off}")
    auto_state = p5.evaluate("JSON.parse(localStorage.getItem('ps-timed-game-v1')).autoSpin")
    check("AUTO OFF is persisted in the saved game", auto_state is False, str(auto_state))
    ctx5.close()

    # --- result screen via a nearly finished saved game ---
    seed2 = dict(seed_base, board=[syms[(2 * (i // 6) + (i % 6)) % 5] for i in range(36)],
                 remainingMs=900, spins=1, score=12000)
    ctx4 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                               is_mobile=True, has_touch=True, locale="ja-JP")
    ctx4.add_init_script("localStorage.setItem('ps-timed-game-v1', %s)" % json.dumps(json.dumps(seed2)))
    p4 = ctx4.new_page()
    attach(p4)
    p4.goto(URL, wait_until="load")
    p4.wait_for_timeout(1500)
    p4.click("#resumeBtn", timeout=5000)
    p4.wait_for_timeout(700)
    check("resumed clock is the saved 0:00-ish", p4.inner_text("#moves") in ("00:01", "00:00"), p4.inner_text("#moves"))
    try:
        p4.wait_for_selector("#resultModal:not(.hidden)", timeout=12000)
        shown = True
    except Exception:
        shown = False
    check("result modal on timeout (after the running spin settles)", shown,
          p4.locator("#moves").inner_text())
    p4.screenshot(path=str(OUT / "10-result-390x844.png"))
    if p4.locator("#resultModal").is_visible():
        p4.click("#againBtn", timeout=5000)
        p4.wait_for_timeout(900)
        check("play again restarts", p4.locator("#board .tile").count() == 36)
    ctx4.close()
    ctx3.close()

    # --- sizes: full width, no horizontal overflow, dock on screen ---
    for label, w, h in (("393x852", 393, 852), ("430x932", 430, 932), ("small-320x568", 320, 568),
                        ("se-iphone-375x667", 375, 667), ("landscape-844x390", 844, 390)):
        ctx2 = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2,
                                   is_mobile=True, has_touch=True, locale="ja-JP")
        p2 = ctx2.new_page()
        attach(p2)
        p2.goto(URL, wait_until="load")
        p2.wait_for_timeout(1500)
        p2.click("#newBtn")
        p2.wait_for_timeout(900)
        p2.screenshot(path=str(OUT / f"11-{label}.png"))
        overflow = p2.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check(f"no horizontal overflow {label}", overflow <= 0, f"overflow={overflow}px")
        gg = geom(p2)
        check(f"board uses the width {label}", gg["board"]["w"] >= min(w, 540) - 12, f"board {gg['board']['w']:.0f}px")
        check(f"chain dock inside the viewport {label}", gg["chainDock"]["b"] <= h + 0.5,
              f"bottom {gg['chainDock']['b']:.0f} / {h}")
        ctx2.close()

    # --- assets reachable ---
    pg.goto(URL, wait_until="load")
    pg.wait_for_timeout(1500)
    if URL.startswith("file:"):
        img = pg.evaluate("""async () => {
            const load = src => new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.onerror = () => r('ERR'); i.src = src; });
            return {sprite: await load('assets/reel-characters.png'), special: await load('assets/special/bonpy.webp')};
        }""")
        check("image assets load", all(isinstance(v, list) and v[0] > 0 for v in img.values()), json.dumps(img))
        audio = pg.evaluate("""async () => {
            const probe = src => new Promise(r => { const a = new Audio(); a.preload='metadata'; a.onloadedmetadata=()=>r('ok'); a.onerror=()=>r('ERR'); a.src=src; setTimeout(()=>r('timeout'),4000); });
            return {sfx: await probe('assets/audio/sfx/chain1.wav'), bgm: await probe('assets/audio/bgm/game_card_carnival.m4a')};
        }""")
        check("audio assets load", all(v == "ok" for v in audio.values()), json.dumps(audio))
        embedded = pg.evaluate("(document.querySelector('script[type=module]')||{}).textContent||''")
        check("config + 3D models embedded",
              "./config.json" in embedded and "./assets/world/models/A.json" in embedded,
              f"{len(embedded)} chars of inline bundle")
    else:
        audio = pg.evaluate("""async () => {
            const names=['assets/audio/sfx/chain1.wav','assets/audio/sfx/reel_stop.wav','assets/audio/bgm/game_card_carnival.m4a','assets/puzzle-characters.png','assets/special/bonpy.webp','assets/world/models/A.json','style.css'];
            const out={};
            for (const n of names) { try { const r=await fetch(n,{method:'HEAD'}); out[n]=r.status } catch(e) { out[n]='ERR '+e } }
            return out;
        }""")
        check("assets respond", all(v == 200 for v in audio.values()), json.dumps(audio))

    browser.close()

bad = [r for r in results if not r[1]]
errs = [l for l in logs if l.startswith(("console.error", "pageerror", "requestfailed"))]
print("\n--- console/page issues (%d) ---" % len(errs))
for e in errs[:20]:
    print(" ", e)
warns = [l for l in logs if l.startswith("console.warning")]
print("--- warnings (%d) ---" % len(warns))
for w in warns[:10]:
    print(" ", w)
print("\n%d checks, %d failed" % (len(results), len(bad)))
sys.exit(1 if bad or errs else 0)
