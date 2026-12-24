#!/usr/bin/env python3
"""MIDNIGHT 50 v0.8.1 — Playwright verification (PC 1280x720 / 1440x900 + iPhone 390x844).

Covers the v0.8.1 polish:
 1. Settings panel at 1280x720 / 1440x900 / 390x844 requires ZERO inner scroll.
 2. Difficulty chips + language <select> (title & settings) are >= 32px tall.
 3. Share button (Web Share API or URL copy) on title / clear / release screens,
    localized in all 12 languages; toast feedback on copy.
 4. Zero console errors / page errors / failed requests; zero horizontal overflow
    on title / settings / howto / clear / release at every viewport.
 5. Version 0.8.1 (brand chip, set.version, ?v=0.8.1 cache-bust, debug version).

Usage: python3 tests/verify_v081.py [--base URL]
  env OUT_DIR overrides the screenshot folder (default downloads/midnight-50-v81-preview)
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
ROOT = os.path.dirname(HERE)      # midnight-50/
PARENT = os.path.dirname(ROOT)    # repo root (served so /midnight-50/ works)
OUT = os.environ.get("OUT_DIR", "/workspace/downloads/midnight-50-v81-preview")
IPHONE_UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 "
             "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
SHARE_URL = "https://signlinkjp.github.io/pazspin-game/midnight-50/"
LANGS = ["ja", "en", "ko", "zh-CN", "zh-TW", "es", "fr", "de", "pt", "vi", "id", "th"]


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


def load_page(page, base, seed="20261222"):
    page.goto(base + f"?seed={seed}&sound=0", wait_until="load", timeout=60000)
    page.wait_for_function("window.__midnight50 && window.__midnight50.getState().sprites", timeout=20000)
    page.wait_for_timeout(450)


def overflow_probe(page, tag):
    """Horizontal overflow of the document + visible cards/title fitting the viewport."""
    return page.evaluate("""(tag) => {
        const vw = window.innerWidth;
        const de = document.documentElement;
        const card = document.querySelector('#screenSettings:not(.hidden) .panel-card, #screenClear:not(.hidden) .end-card, #screenGameover:not(.hidden) .end-card');
        let cardOk = true, cardBox = null;
        if (card) {
            const r = card.getBoundingClientRect();
            cardBox = { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) };
            cardOk = r.left >= -1 && r.right <= vw + 1;
        }
        const tc = document.querySelector('#screenTitle:not(.hidden) .title-content');
        let titleOk = true;
        if (tc) { const r = tc.getBoundingClientRect(); titleOk = r.left >= -1 && r.right <= vw + 1; }
        return { vw, scrollW: de.scrollWidth, bodyScrollW: document.body.scrollWidth, cardOk, cardBox, titleOk };
    }""", tag)


def shot(page, name):
    p = os.path.join(OUT, name)
    for _ in range(3):
        try:
            page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
            page.wait_for_timeout(140)
            page.screenshot(path=p, timeout=25000)
            return p
        except Exception:
            page.wait_for_timeout(300)
    return p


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

        # ---------------------------------------------------------------
        # A) layout at PC 1280x720, PC 1440x900, iPhone 390x844
        # ---------------------------------------------------------------
        configs = [
            ("pc1280", {"width": 1280, "height": 720}, False, 1, "ja-JP", None),
            ("pc1440", {"width": 1440, "height": 900}, False, 1, "ja-JP", None),
            ("mobile390", {"width": 390, "height": 844}, True, 2, "ja-JP", IPHONE_UA),
        ]
        for tag, vp, mobile, dpr, locale, ua in configs:
            kwargs = dict(viewport=vp, device_scale_factor=dpr, is_mobile=mobile, has_touch=mobile, locale=locale, timezone_id="Asia/Tokyo")
            if ua:
                kwargs["user_agent"] = ua
            ctx = browser.new_context(**kwargs)
            page = ctx.new_page()
            rep.attach(page, tag)
            load_page(page, base)

            ver = page.evaluate("() => window.__midnight50.version")
            rep.check(f"[{tag}] version 0.8.1 in debug API", ver == "0.8.1", ver)
            if tag == "pc1280":
                rep.check("[pc1280] brand chip shows Web v0.8.1", "v0.8.1" in page.inner_text(".brand-chip"), page.inner_text(".brand-chip"))
                rep.check("[pc1280] set.version is v0.8.1 · Web", page.inner_text(".set-version").strip() == "v0.8.1 · Web", page.inner_text(".set-version"))
                links = page.evaluate("() => Array.from(document.querySelectorAll('link[rel=stylesheet],script[src]')).map(e => e.getAttribute('href') || e.getAttribute('src'))")
                rep.check("[pc1280] cache-bust ?v=0.8.1 on css/js (no ?v=0.8.0)", all("0.8.1" in l or "?" not in l for l in links) and not any("0.8.0" in l for l in links), links)

            # --- title: overflow + share button ---
            pr = overflow_probe(page, tag)
            rep.check(f"[{tag}] title: zero horizontal overflow", pr["scrollW"] <= pr["vw"] + 1 and pr["titleOk"], pr)
            share_ok = page.is_visible("#btnShareTitle") and page.inner_text("#btnShareTitle").strip().endswith("シェア")
            rep.check(f"[{tag}] title share button visible (🔗 シェア)", share_ok, page.inner_text("#btnShareTitle").strip())
            if tag != "mobile390":
                shot(page, f"{tag}-01-title.png")

            # --- settings: no inner scroll + touch heights ---
            page.click("#btnSettingsTitle")
            wait_until(page, "() => !document.getElementById('screenSettings').classList.contains('hidden')", 3.0)
            page.wait_for_timeout(260)
            m = page.evaluate("""() => {
                const card = document.querySelector('#screenSettings .panel-card');
                const h = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width*10)/10, h: Math.round(r.height*10)/10 }; };
                return {
                    scrollH: card.scrollHeight, clientH: card.clientHeight, overflow: card.scrollHeight - card.clientHeight,
                    card: h('#screenSettings .panel-card'),
                    setDiff: h('#setDiffSel button'), setLang: h('#setLang'),
                    sound: h('#soundSel button'), size: h('#sizeSel button'), setClock: h('#setClockSel button'),
                    back: h('#btnSettingsBack'),
                    backVisible: (() => { const r = document.getElementById('btnSettingsBack').getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight + 1; })(),
                };
            }""")
            rep.notes[f"{tag}_settings"] = m
            rep.check(f"[{tag}] settings panel needs ZERO inner scroll", m["overflow"] <= 1, f"scrollH={m['scrollH']} clientH={m['clientH']} overflow={m['overflow']}")
            rep.check(f"[{tag}] settings 難易度チップ >= 32px high", m["setDiff"] and m["setDiff"]["h"] >= 32, m["setDiff"])
            rep.check(f"[{tag}] settings 言語select >= 32px high", m["setLang"] and m["setLang"]["h"] >= 32, m["setLang"])
            rep.check(f"[{tag}] settings ON/OFF・文字サイズ・時計ボタン >= 32px high",
                      all(m[k] and m[k]["h"] >= 32 for k in ["sound", "size", "setClock"]), {k: m[k] for k in ["sound", "size", "setClock"]})
            rep.check(f"[{tag}] settings 戻る button fully on-screen", m["backVisible"], m["back"])
            pr = overflow_probe(page, tag)
            rep.check(f"[{tag}] settings: zero horizontal overflow & card fits", pr["scrollW"] <= pr["vw"] + 1 and pr["cardOk"], pr)
            shot(page, f"{tag}-02-settings.png")
            page.click("#btnSettingsBack")
            page.wait_for_timeout(260)

            # --- title difficulty chips (>=32) ---
            td = page.evaluate("""() => { const b = document.querySelector('#diffSel button'); const r = b.getBoundingClientRect(); const l = document.querySelector('#titleLang').getBoundingClientRect(); return { diff: Math.round(r.height*10)/10, lang: Math.round(l.height*10)/10 }; }""")
            rep.check(f"[{tag}] title 難易度チップ >= 32px high", td["diff"] >= 32, td)
            rep.check(f"[{tag}] title 言語select >= 32px high", td["lang"] >= 32, td)

            # --- clear screen: overflow + share button ---
            page.click("#startBtn")
            wait_until(page, "() => window.__midnight50.getState().screen === 'playing'", 4.0)
            page.wait_for_timeout(350)
            page.evaluate("() => window.__midnight50.debug.simulateCaptured(window.__midnight50.getState().goal)")
            wait_until(page, "() => window.__midnight50.getState().screen === 'clear'", 4.0)
            page.wait_for_timeout(420)
            pr = overflow_probe(page, tag)
            rep.check(f"[{tag}] clear: zero horizontal overflow & card fits", pr["scrollW"] <= pr["vw"] + 1 and pr["cardOk"], pr)
            rep.check(f"[{tag}] clear share button visible", page.is_visible("#btnShareClear") and page.inner_text("#btnShareClear").strip().endswith("シェア"), page.inner_text("#btnShareClear").strip())
            if tag == "mobile390":
                shot(page, f"{tag}-05-clear.png")
            page.click("#btnClRetry")
            wait_until(page, "() => window.__midnight50.getState().screen === 'playing'", 4.0)
            page.wait_for_timeout(300)

            # --- release (gameover) screen: overflow + share button ---
            page.evaluate("() => window.__midnight50.debug.skipTo(2.0001)")
            wait_until(page, "() => window.__midnight50.getState().screen === 'gameover'", 4.0)
            page.wait_for_timeout(420)
            pr = overflow_probe(page, tag)
            rep.check(f"[{tag}] release: zero horizontal overflow & card fits", pr["scrollW"] <= pr["vw"] + 1 and pr["cardOk"], pr)
            rep.check(f"[{tag}] release share button visible", page.is_visible("#btnShareGo") and page.inner_text("#btnShareGo").strip().endswith("シェア"), page.inner_text("#btnShareGo").strip())
            if tag == "mobile390":
                shot(page, f"{tag}-06-release.png")

            errs = [e for e in rep.errors if e.startswith(f"[{tag}]")]
            rep.check(f"[{tag}] zero console errors / page errors / failed requests", len(errs) == 0, errs[:5])
            ctx.close()

        # ---------------------------------------------------------------
        # B) share behaviour (mobile context, clipboard copy + Web Share API)
        # ---------------------------------------------------------------
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ja-JP", user_agent=IPHONE_UA, timezone_id="Asia/Tokyo")
        page = ctx.new_page()
        rep.attach(page, "share")
        page.add_init_script("""
            window.__shared = [];
            try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true, writable: true }); } catch (e) {}
            try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } }, configurable: true }); } catch (e) {}
        """)
        load_page(page, base)
        # copy path
        page.click("#btnShareTitle")
        wait_until(page, "() => window.__midnight50.getState().share && window.__midnight50.getState().share.result", 3.0)
        page.wait_for_timeout(180)
        sh = st(page)["share"]
        copied = page.evaluate("() => window.__copied || ''")
        rep.check("[share] title copy: method=copy, result=copied", sh and sh["method"] == "copy" and sh["result"] == "copied", sh)
        rep.check("[share] title copy: url is the live play URL", sh and sh["url"] == SHARE_URL, sh and sh["url"])
        rep.check("[share] title copy: text is Japanese hook + URL", copied.startswith("【MIDNIGHT 50】") and copied.endswith(SHARE_URL) and "ゴースト" in copied, copied)
        toast_vis = page.is_visible("#shareToast") and page.inner_text("#shareToast").strip() == "URLをコピーしました"
        rep.check("[share] toast 「URLをコピーしました」 visible after copy", toast_vis, page.inner_text("#shareToast"))
        shot(page, "mobile390-03-share-toast.png")
        wait_until(page, "() => document.getElementById('shareToast').hidden === true", 3.5)
        rep.check("[share] toast auto-hides", page.is_hidden("#shareToast"))

        # Web Share API path
        page.evaluate("() => { navigator.share = async (payload) => { window.__shared.push(payload); }; }")
        page.click("#btnShareTitle")
        wait_until(page, "() => window.__midnight50.getState().share && window.__midnight50.getState().share.result === 'shared'", 3.0)
        sh = st(page)["share"]
        shared = page.evaluate("() => window.__shared")
        rep.check("[share] Web Share API called with title/text/url", sh and sh["method"] == "web-share" and sh["result"] == "shared" and len(shared) == 1 and shared[0]["url"] == SHARE_URL and shared[0]["title"] == "MIDNIGHT 50" and "MIDNIGHT 50" in shared[0]["text"], shared)

        # abort stays silent (no copy fallback, no toast)
        page.evaluate("() => { navigator.share = async () => { const e = new DOMException('cancel', 'AbortError'); throw e; }; window.__copied = ''; }")
        page.click("#btnShareTitle")
        wait_until(page, "() => window.__midnight50.getState().share && window.__midnight50.getState().share.result === 'aborted'", 3.0)
        sh = st(page)["share"]
        rep.check("[share] user-cancel (AbortError) does not copy or toast", sh and sh["result"] == "aborted" and page.evaluate("() => window.__copied") == "" and page.is_hidden("#shareToast"), sh)

        # clear screen share
        page.evaluate("() => { navigator.share = undefined; }")
        page.click("#startBtn")
        wait_until(page, "() => window.__midnight50.getState().screen === 'playing'", 4.0)
        page.wait_for_timeout(300)
        page.evaluate("() => window.__midnight50.debug.simulateCaptured(window.__midnight50.getState().goal)")
        wait_until(page, "() => window.__midnight50.getState().screen === 'clear'", 4.0)
        page.wait_for_timeout(300)
        page.click("#btnShareClear")
        wait_until(page, "() => window.__midnight50.getState().share && window.__midnight50.getState().share.ctx === 'clear'", 3.0)
        sh = st(page)["share"]
        copied = page.evaluate("() => window.__copied || ''")
        rep.check("[share] clear share: ctx=clear, includes clear title & 50/50 + URL",
                  sh and sh["ctx"] == "clear" and sh["result"] == "copied" and "脱出成功" in copied and "/50" in copied and SHARE_URL in copied, sh)
        shot(page, "mobile390-04-clear-share-toast.png")

        # release screen share
        page.click("#btnClRetry")
        wait_until(page, "() => window.__midnight50.getState().screen === 'playing'", 4.0)
        page.wait_for_timeout(300)
        page.evaluate("() => window.__midnight50.debug.skipTo(2.0001)")
        wait_until(page, "() => window.__midnight50.getState().screen === 'gameover'", 4.0)
        page.wait_for_timeout(300)
        page.click("#btnShareGo")
        wait_until(page, "() => window.__midnight50.getState().share && window.__midnight50.getState().share.ctx === 'gameover'", 3.0)
        sh = st(page)["share"]
        copied = page.evaluate("() => window.__copied || ''")
        rep.check("[share] release share: ctx=gameover, includes 解放/RELEASED text + URL",
                  sh and sh["ctx"] == "gameover" and sh["result"] == "copied" and ("解放" in copied or "RELEASED" in copied) and SHARE_URL in copied, sh)

        # English label + English share text
        page.click("#btnGoTitle")
        wait_until(page, "() => window.__midnight50.getState().screen === 'title'", 3.0)
        page.select_option("#titleLang", "en")
        page.wait_for_timeout(250)
        en_label = page.inner_text("#btnShareTitle").strip()
        rep.check("[share] English label switches to Share", en_label.endswith("Share"), en_label)
        page.click("#btnShareTitle")
        wait_until(page, "() => window.__midnight50.getState().share && window.__midnight50.getState().share.result === 'copied'", 3.0)
        copied = page.evaluate("() => window.__copied || ''")
        rep.check("[share] English share text used", copied.startswith("MIDNIGHT 50 — a 1:00"), copied[:80])
        rep.check("[share] English toast 'Link copied'", page.inner_text("#shareToast").strip() == "Link copied", page.inner_text("#shareToast"))

        # 12-language key coverage
        i18n_chk = page.evaluate("""async () => {
            const m = await import('./js/i18n.js?v=0.8.1');
            const I = m.I18N; const need = ['share.button', 'share.text', 'share.copied', 'share.failed'];
            const bad = [];
            for (const lang of Object.keys(I)) {
              for (const k of need) if (!I[lang][k] || typeof I[lang][k] !== 'string') bad.push(lang + ':' + k);
              if (I[lang]['set.version'] !== 'v0.8.1 · Web') bad.push(lang + ':set.version');
            }
            return { langs: Object.keys(I).length, ja: I.ja['share.button'], en: I.en['share.button'], bad };
        }""")
        rep.check("[share] 12 languages carry share.button/text/copied/failed + v0.8.1", i18n_chk["langs"] == 12 and i18n_chk["ja"] == "シェア" and i18n_chk["en"] == "Share" and i18n_chk["bad"] == [], i18n_chk)
        errs = [e for e in rep.errors if e.startswith("[share]")]
        rep.check("[share] zero console errors on share flows", len(errs) == 0, errs[:5])
        ctx.close()

        # ---------------------------------------------------------------
        # C) catchability of every hiding place + 50 unique capture voices
        # ---------------------------------------------------------------
        ctx3 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale="ja-JP", user_agent=IPHONE_UA, timezone_id="Asia/Tokyo")
        page3 = ctx3.new_page()
        rep.attach(page3, "catch")
        load_page(page3, base)
        page3.click("#startBtn")
        wait_until(page3, "() => window.__midnight50.getState().screen === 'playing'", 4.0)
        page3.wait_for_timeout(350)
        audit = page3.evaluate("""() => {
            const r = window.__midnight50.debug.auditAnchorAccess();
            const stat = (rows) => {
                const ds = rows.map(x => x.d).filter(v => typeof v === 'number');
                const gaps = rows.map(x => x.gap).filter(v => typeof v === 'number');
                return { n: rows.length, ok: rows.filter(x => x.ok && x.strict && x.reachable).length, maxD: Math.max(...ds), maxGap: Math.max(...gaps), unreachable: rows.filter(x => !x.reachable).length };
            };
            return { spots: stat(r.spots), furniture: stat(r.furniture), badSpots: r.badSpots.length, badFurniture: r.badFurniture.length };
        }""")
        rep.notes["anchor_audit"] = audit
        rep.check("[catch] all 216 hiding spots: reachable stand point + strict LOS + within REVEAL_RANGE 1.25m → emergence ≤ 1m",
                  audit["spots"]["n"] == 216 and audit["spots"]["ok"] == 216 and audit["badSpots"] == 0 and audit["spots"]["maxD"] <= 1.25 and audit["spots"]["maxGap"] <= 1.0, audit["spots"])
        rep.check("[catch] all 23 ghostable furniture pieces pass the same catchability audit",
                  audit["furniture"]["n"] == 23 and audit["furniture"]["ok"] == 23 and audit["badFurniture"] == 0 and audit["furniture"]["maxD"] <= 1.25 and audit["furniture"]["maxGap"] <= 1.0, audit["furniture"])

        # Every one of the 50 spawned ghosts is catchable across seeds × difficulties
        bad_combos = []
        combos = 0
        ok_sum = 0
        for seed in ["20261222", "42", "777", "123456789"]:
            for diff in ["easy", "normal", "hard", "nightmare"]:
                page3.goto(base + f"?seed={seed}&diff={diff}&sound=0", wait_until="load", timeout=60000)
                page3.wait_for_function("window.__midnight50 && window.__midnight50.getState().sprites", timeout=20000)
                page3.wait_for_timeout(200)
                page3.click("#startBtn")
                wait_until(page3, "() => window.__midnight50.getState().screen === 'playing'", 4.0)
                page3.wait_for_timeout(200)
                g = page3.evaluate("() => window.__midnight50.debug.auditCurrentGhosts()")
                combos += 1
                ok_sum += g["ok"]
                if g["bad"]:
                    bad_combos.append({"seed": seed, "diff": diff, "bad": [(r["ghost"], r["area"], r["ok"], r["strict"], r["reachable"]) for r in g["bad"]]})
        rep.notes["ghost_combos"] = combos
        rep.check("[catch] 16 seed×difficulty runs: all 800 spawned ghosts catchable (50/50 each)",
                  combos == 16 and ok_sum == combos * 50 and not bad_combos, f"combos={combos} ok={ok_sum}/{combos*50} bad={bad_combos[:4]}")

        # 50 unique capture-voice recipes + every play path runs without error
        recipes = page3.evaluate("""async () => {
            const m = await import('./js/audio.js?v=0.8.1');
            const api = window.__midnight50;
            const rs = api.ghosts.map(g => m.captureVoiceRecipe(g));
            const sigs = rs.map(r => r.signature);
            const fields = ['f0','formants','vibratoRate','vibratoDepth','breath','pitchStart','pitchPeak','pitchEnd','dropAt','tremoloRate','tremoloDepth','noiseFreq','noiseQ','reverbMs','reverbFeedback','reverbWet','delayMs','subGain','rate','duration','wave','moan'];
            const uniqField = {}; for (const f of fields) uniqField[f] = new Set(rs.map(r => JSON.stringify(r[f]))).size;
            const fam = {}; for (const r of rs) fam[r.bodyType] = (fam[r.bodyType] || 0) + 1;
            const multi = fields.filter(f => uniqField[f] > 1).length;
            const plays = [];
            for (let i = 0; i < api.ghosts.length; i++) {
                const p = api.debug.playCaptureVoice(i);
                plays.push({ i, ok: p.lastVoice.ok, err: p.lastVoice.err, sig: p.signature });
            }
            return { n: rs.length, uniq: new Set(sigs).size, uniqField, multi, fam, playsOk: plays.filter(p => p.ok).length, playErrs: plays.filter(p => !p.ok).map(p => p.err), playUniq: new Set(plays.map(p => p.sig)).size };
        }""")
        rep.notes["voice_recipes"] = {"n": recipes["n"], "uniq": recipes["uniq"], "multi_fields": recipes["multi"], "playsOk": recipes["playsOk"], "fam": recipes["fam"], "uniqField": recipes["uniqField"]}
        rep.check("[voice] 50 ghosts → 50 unique capture-voice recipes (signature + 20+ per-ghost parameters vary)",
                  recipes["n"] == 50 and recipes["uniq"] == 50 and recipes["playUniq"] == 50 and recipes["multi"] >= 18, {k: recipes[k] for k in ["n", "uniq", "multi", "playUniq"]})
        rep.check("[voice] playCaptureVoice(ghost) ran for all 50 without a single exception", recipes["playsOk"] == 50 and not recipes["playErrs"], recipes["playErrs"][:3])
        rep.check("[voice] recipes span all 7 ghost families", len(recipes["fam"]) == 7, recipes["fam"])

        # Full 50/50 run through the real UI: approach → scope peek → lock → BUSTERS tap → SEALED! + voice
        page3.goto(base + "?seed=20261222&sound=0", wait_until="load", timeout=60000)
        page3.wait_for_function("window.__midnight50 && window.__midnight50.getState().sprites", timeout=20000)
        page3.wait_for_timeout(250)
        page3.click("#diffSel button[data-diff='easy']")
        page3.wait_for_timeout(120)
        page3.click("#startBtn")
        wait_until(page3, "() => window.__midnight50.getState().screen === 'playing'", 4.0)
        page3.wait_for_timeout(300)
        page3.evaluate("() => window.__midnight50.debug.freezeGhosts(true)")
        if not st(page3)["scope"]:
            page3.click("#btnScope")
            wait_until(page3, "() => window.__midnight50.getState().scope === true", 3.0, 0.05)
        t0 = time.time()
        fails = []
        sigs = []
        voice_ok = 0
        mid_voice_seen = None
        peeks = 0
        while time.time() - t0 < 210:
            s = st(page3)
            if s["screen"] == "clear":
                break
            if s["screen"] != "playing":
                fails.append(("screen", s["screen"]))
                break
            if s["cutin"]:
                page3.evaluate("() => window.__midnight50.debug.dismissCutin()")
                page3.wait_for_timeout(60)
                continue
            emerged = page3.evaluate("() => window.__midnight50.ghosts.filter(g => g.state === 'emerged' && g.floor === window.__midnight50.getState().floor).map(g => g.idx)")
            if emerged:
                idx = emerged[0]
                page3.evaluate("(i) => window.__midnight50.debug.aimAtGhost(i)", idx)
                locked = wait_until(page3, f"() => window.__midnight50.getState().lockedGhost === {idx}", 2.0, 0.05)
                if not locked:
                    fails.append((idx, "lock"))
                    page3.evaluate("(i) => window.__midnight50.debug.captureNow(i)", idx)
                    page3.evaluate("() => window.__midnight50.debug.dismissCutin()")
                    page3.wait_for_timeout(50)
                    continue
                if not st(page3)["suctionReady"]:
                    # emergence fallback was >1 m away: walk up to the ghost
                    page3.evaluate("(i) => window.__midnight50.debug.placeNear(i, 0.8)", idx)
                    page3.wait_for_timeout(120)
                    page3.evaluate("(i) => window.__midnight50.debug.aimAtGhost(i)", idx)
                    wait_until(page3, f"() => window.__midnight50.getState().lockedGhost === {idx}", 2.0, 0.05)
                page3.click("#btnSuction", timeout=6000)
                if len(sigs) == 0:
                    page3.wait_for_timeout(260)
                    ms = st(page3)
                    if ms["voiceGhostIdx"] == idx and 0 < ms["gauge"] < 1:
                        mid_voice_seen = {"idx": ms["voiceGhostIdx"], "gauge": round(ms["gauge"], 2)}
                cap = wait_until(page3, f"() => window.__midnight50.ghostInfo({idx}).state === 'captured'", 4.5, 0.05)
                if not cap:
                    fails.append((idx, "capture"))
                    page3.evaluate("(i) => window.__midnight50.debug.captureNow(i)", idx)
                page3.wait_for_timeout(40)
                cv = st(page3)["captureVoice"]
                if cv and cv["idx"] == idx and cv["ok"]:
                    voice_ok += 1
                    sigs.append(cv["signature"])
                else:
                    fails.append((idx, "voice", cv))
                page3.wait_for_timeout(50)
                continue
            hidden = page3.evaluate("() => window.__midnight50.ghosts.filter(g => g.state === 'hidden').map(g => g.idx)")
            if not hidden:
                page3.wait_for_timeout(120)
                continue
            idx = hidden[0]
            stood = page3.evaluate("(i) => window.__midnight50.debug.standNearAnchor(i, 1.2)", idx)
            peeks += 1
            if not stood:
                fails.append((idx, "stand"))
                page3.evaluate("(i) => window.__midnight50.debug.captureNow(i)", idx)
                page3.evaluate("() => window.__midnight50.debug.dismissCutin()")
                page3.wait_for_timeout(50)
                continue
            wait_until(page3, "() => window.__midnight50.ghosts.some(g => g.state === 'emerged' && g.floor === window.__midnight50.getState().floor)", 2.2, 0.05)
        sc = st(page3)
        rep.notes["all50_ui_sec"] = round(time.time() - t0, 1)
        rep.check("[catch] all 50 ghosts captured through the real UI (scope peek → lock → BUSTERS tap → SEALED!) → clear 50/50",
                  sc["screen"] == "clear" and sc["captured"] == 50 and not fails, f"screen={sc['screen']} captured={sc['captured']} peeks={peeks} fails={fails[:4]}")
        rep.check("[voice] capture voice recorded on all 50 SEALED! cut-ins, 50 distinct signatures, audio path ok",
                  voice_ok == 50 and len(set(sigs)) == 50, f"voice_ok={voice_ok} unique={len(set(sigs))}")
        rep.check("[voice] sustained moan starts with BUSTERS press (voiceGhostIdx set while gauge fills)", bool(mid_voice_seen), mid_voice_seen)
        shot(page3, "mobile390-07-all50-clear.png")
        errs = [e for e in rep.errors if e.startswith("[catch]")]
        rep.check("[catch] zero console errors / page errors / failed requests during catch + voice run", len(errs) == 0, errs[:5])
        ctx3.close()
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
    with open(os.path.join(HERE, "verify_v081_report.json"), "w") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=1)
    if httpd:
        httpd.shutdown()
    sys.exit(0 if rep.passed() else 1)


if __name__ == "__main__":
    main()
