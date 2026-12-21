#!/usr/bin/env python3
"""PAZSPIN cascade animation check (v0.2.9 rev5 / smooth chain + colored light-run line).

Usage:
  python3 tests/cascade-animation-check.py [www-dir] [out-dir]

Serves the built bundle (default: Pazspin/www) over local HTTP, opens it in Chromium
(Playwright) and drives a deterministic seeded swap that cascades 3 waves:

  wave 1: A (blue) L-shape -> horizontal run [1,2] + vertical run [1,7]

Checks:
  - matched tiles are swept by a line in the tile's own color (glow-line axis + --c)
  - the glowing head travels along the line (monotonic, end-to-end) instead of a static flash
  - tiles pop in the light's wake (staggered --pop-delay per cell)
  - tiles fall smoothly with WAAPI transform animations (survivors + new tiles from above)
  - the whole chain finishes with the committed board, no leftover layers/classes, 0 console errors
  - rAF frame pacing stays near 60fps while the chain plays
  - 演出を軽減 (motion) shows only a short static colored outline, no running light

Exit code 0 when every check passes.
"""
import functools
import json
import statistics
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
TARGET = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "Pazspin" / "www"
OUT = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else ROOT / "reports" / "cascade"
OUT.mkdir(parents=True, exist_ok=True)

# Deterministic seed (engine.newBoard with mulberry32(3), then swap 2<->3 with mulberry32(1002)).
BOARD = ["K", "A", "Q", "A", "K", "Q",
         "Q", "A", "Q", "K", "A", "A",
         "K", "Q", "C", "C", "J", "K",
         "J", "K", "Q", "K", "Q", "A",
         "C", "J", "C", "K", "J", "K",
         "A", "J", "K", "A", "A", "Q"]
MOVE = (2, 3)
RNG_SEED = 1002          # mulberry32 seed used by the app's gravity draws
ROLE_COLORS = {"A": "#36b9ff", "J": "#77ec41", "Q": "#ff66ba", "K": "#b06a3c", "C": "#c33cff"}

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + ((" — " + detail) if detail else ""), flush=True)


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class Server(ThreadingHTTPServer):
    daemon_threads = True


srv = Server(("127.0.0.1", 0), functools.partial(Handler, directory=str(TARGET)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{srv.server_address[1]}/index.html"

GAME = {"scoreSchema": 2, "matchSchema": 3, "board": BOARD, "reel": ["A"] * 9, "remainingMs": 120000,
        "spins": 0, "creditSchema": 1, "lastChain": 0, "lastCredit": 0, "lastRecovery": 0, "wands": 0,
        "fever": 0, "score": 0, "jackpotEarned": 0, "startBest": 0, "autoSpin": False, "queue": [],
        "rewardQueue": [], "pending": None, "pendingSpin": None, "started": 1765000000000, "elapsed": 0}
SETTINGS = {"haptics": False, "lang": "ja", "showChain": True, "sfx": False, "bgm": False,
            "motion": False, "font": "normal"}

INIT_INSTRUMENT = r"""
window.__made=[]; window.__raf=[]; window.__heads=[]; window.__t0=0; window.__logging=false;
(function(){const orig=Element.prototype.animate;
  Element.prototype.animate=function(...a){const an=orig.apply(this,a);
    try{const kf=a[0]||[];const k=kf[0]||{};window.__made.push({t:Math.round(performance.now()-window.__t0),
      dur:Math.round((a[1]&&a[1].duration)||0),transform:String(k.transform||''),clip:String(k.clipPath||''),
      cls:this.className||this.tagName});}catch(e){}
    return an;};})();
(function tick(t){window.__raf.push(t);
  if(window.__logging){const hs=[...document.querySelectorAll('.glow-head')].map(h=>{const r=h.getBoundingClientRect();return [Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]});
    window.__heads.push({t:Math.round(performance.now()-window.__t0),status:(document.getElementById('status').textContent||''),heads:hs});}
  requestAnimationFrame(tick);})(performance.now());
"""

RNG_INIT = r"""(seed)=>{function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
  Math.random=mulberry32(seed); window.__t0=performance.now(); window.__logging=true;}"""


def open_game(browser, settings):
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, locale="ja-JP")
    ctx.add_init_script("localStorage.setItem('ps-timed-game-v1', %s); localStorage.setItem('ps-settings', %s);"
                        % (json.dumps(json.dumps(GAME)), json.dumps(json.dumps(settings))))
    ctx.add_init_script(INIT_INSTRUMENT)
    pg = ctx.new_page()
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL, wait_until="load")
    pg.wait_for_selector("#intro", state="detached", timeout=8000)
    pg.wait_for_timeout(150)
    pg.locator("#resumeBtn").click()
    pg.wait_for_timeout(200)
    return ctx, pg, errs


def wait_settled(pg, timeout=10.0):
    t0 = time.time()
    st = {}
    while time.time() - t0 < timeout:
        st = pg.evaluate("""()=>({fx:document.querySelectorAll('.cascade-layer,.glow-line,.glow-head,.glow-ping,.tile.line-pop,.tile.line-quiet,.sweep-layer,.effect-glow').length,
            layers:document.querySelectorAll('.cascade-layer').length, txt:document.getElementById('status').textContent,
            waves:document.getElementById('status').textContent})""")
        if st["fx"] == 0:
            # wait one frame so the final render() has painted
            pg.wait_for_timeout(120)
            st = pg.evaluate("""()=>({fx:document.querySelectorAll('.cascade-layer,.glow-line,.glow-head,.glow-ping,.tile.line-pop,.tile.line-quiet,.sweep-layer,.effect-glow').length,
                layers:document.querySelectorAll('.cascade-layer').length, txt:document.getElementById('status').textContent})""")
            if st["fx"] == 0:
                break
        pg.wait_for_timeout(40)
    return st


with sync_playwright() as p:
    browser = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])

    # ---------- 1. normal cascade (motion on) ----------
    ctx, pg, errs = open_game(browser, SETTINGS)
    pg.evaluate(RNG_INIT, RNG_SEED)
    pg.locator(f'[data-index="{MOVE[0]}"]').click()
    pg.locator(f'[data-index="{MOVE[1]}"]').click()

    # capture the first frame that has the glow line
    first = None
    t0 = time.time()
    while time.time() - t0 < 1.5:
        first = pg.evaluate("""()=>{const lines=[...document.querySelectorAll('.glow-line')];
            if(!lines.length) return null;
            const pops=[...document.querySelectorAll('.tile.line-pop')];
            return {lines:lines.map(l=>({cls:l.className,c:l.style.getPropertyValue('--c'),th:l.style.getPropertyValue('--th')})),
              heads:document.querySelectorAll('.glow-head').length, pings:document.querySelectorAll('.glow-ping').length,
              pops:pops.map(t=>({i:+t.dataset.index,color:t.style.getPropertyValue('--line-color'),delay:parseFloat(t.style.getPropertyValue('--pop-delay')),dur:parseFloat(t.style.getPropertyValue('--pop-dur'))})),
              status:document.getElementById('status').textContent, layer:document.querySelectorAll('.cascade-layer').length};}""")
        if first:
            break
        pg.wait_for_timeout(8)
    check("first wave shows a cascade layer with glowing line(s)", bool(first) and first["layer"] == 1, str(first and {"lines": len(first["lines"]), "status": first["status"]}))
    if first:
        axes = sorted(l["cls"].split()[-1] for l in first["lines"])
        check("wave 1 L-shape draws a horizontal and a vertical line (2 runs)", axes == ["h", "v"], str(axes))
        check("line color is the matched tile's color (A blue #36b9ff)", all(l["c"].lower() == ROLE_COLORS["A"] for l in first["lines"]), str([l["c"] for l in first["lines"]]))
        check("one glowing head per line", first["heads"] == len(first["lines"]), f'{first["heads"]} heads / {len(first["lines"])} lines')
        pop_by_i = {q["i"]: q for q in first["pops"]}
        check("matched tiles pop in the light's wake", sorted(pop_by_i) == [1, 2, 7], str(sorted(pop_by_i)))
        check("pop carries the matched color", all(q["color"].lower() == ROLE_COLORS["A"] for q in first["pops"]), str([q["color"] for q in first["pops"]]))
        delays = {i: pop_by_i[i]["delay"] for i in pop_by_i}
        check("pop stagger follows the sweep direction (corner first, ends later)",
              delays[1] < delays[2] and delays[1] < delays[7], str(delays))
        check("pop duration is in the snappy range (100-260ms)", all(90 <= q["dur"] <= 260 for q in first["pops"]), str([q["dur"] for q in first["pops"]]))
        check("wave 1 status text", "1!" in first["status"] and "300" in first["status"], first["status"])

    settled = wait_settled(pg)
    pg.wait_for_timeout(60)
    final = pg.evaluate("""()=>{const s=JSON.parse(localStorage.getItem('ps-timed-game-v1'));
        return {saved:s.board, dom:[...document.querySelectorAll('#board .tile')].map(t=>t.dataset.symbol),
          kids:document.getElementById('board').children.length, status:document.getElementById('status').textContent,
          made:window.__made, raf:window.__raf, t0:window.__t0, heads:window.__heads};}""")
    check("multi-wave chain runs to 3 waves (連鎖 3!)", "3!" in final["status"], final["status"])
    check("final DOM board equals the committed saved board", final["dom"] == final["saved"], f'{len(final["dom"])} tiles')
    check("board still holds exactly 36 tiles (no leftover layer children)", final["kids"] == 36, str(final["kids"]))
    check("no leftover animation layers/classes after the chain", settled["fx"] == 0, str(settled))
    check("no console/page errors", not errs, str(errs[:3]))

    # glowing head actually travels along the line during wave 1
    w1 = [h for h in final["heads"] if "1!" in h["status"] and h["heads"]]
    ok_travel = False
    detail = "no samples"
    for col in range(2):
        xs = [h["heads"][col][0] for h in w1 if len(h["heads"]) > col]
        ys = [h["heads"][col][1] for h in w1 if len(h["heads"]) > col]
        if len(xs) < 4:
            detail = f"col {col}: only {len(xs)} samples"
            continue
        dx = xs[-1] - xs[0]
        dy = ys[-1] - ys[0]
        steps_x = [xs[k + 1] - xs[k] for k in range(len(xs) - 1)]
        steps_y = [ys[k + 1] - ys[k] for k in range(len(ys) - 1)]
        monotonic = all(s >= -1 for s in steps_x) and all(s >= -1 for s in steps_y)
        if (abs(dx) > 40 or abs(dy) > 40) and monotonic:
            ok_travel = True
            detail = f"head moved dx={dx}px dy={dy}px over {len(xs)} samples"
    check("glowing head runs end-to-end (monotonic travel, not a static flash)", ok_travel, detail)

    # real animations exist: clip reveal on the line + falling transforms on tiles
    made = final["made"]
    clips = [m for m in made if m["clip"]]
    falls = [m for m in made if "translate3d" in m["transform"] and "-" in m["transform"]]
    check("glow line animates a clip reveal (light runs along the line)", len(clips) >= 2, f"{len(clips)} clip animations")
    check("tiles animate a gravity fall (transform translate3d)", len(falls) >= 2, f"{len(falls)} fall animations, durations {sorted(set(f['dur'] for f in falls))}")
    check("fall durations are eased and snappy (130-300ms)", all(130 <= f["dur"] <= 300 for f in falls), str(sorted(set(f['dur'] for f in falls))))

    # frame pacing during the cascade
    raf = final["raf"]
    gaps = [raf[k + 1] - raf[k] for k in range(len(raf) - 1) if raf[k] >= final["t0"] and raf[k] <= final["t0"] + 2400]
    if gaps:
        gaps_sorted = sorted(gaps)
        p95 = gaps_sorted[min(len(gaps_sorted) - 1, int(len(gaps_sorted) * 0.95))]
        check("frame pacing stays near 60fps during the chain", p95 <= 34, f"{len(gaps)} frames, median {statistics.median(gaps):.1f}ms, p95 {p95:.1f}ms, max {max(gaps):.1f}ms")
    else:
        check("frame pacing stays near 60fps during the chain", False, "no rAF samples")

    pg.screenshot(path=str(OUT / "cascade-final-390x844.png"))
    ctx.close()

    # ---------- 2. 演出を軽減: short static colored outline only ----------
    ctx, pg, errs2 = open_game(browser, dict(SETTINGS, motion=True))
    pg.evaluate(RNG_INIT, RNG_SEED)
    pg.locator(f'[data-index="{MOVE[0]}"]').click()
    pg.locator(f'[data-index="{MOVE[1]}"]').click()
    pg.wait_for_timeout(60)
    red = pg.evaluate("""()=>({lines:document.querySelectorAll('.glow-line,.glow-head,.glow-ping').length,
        quiet:document.querySelectorAll('.tile.line-quiet').length, color:document.querySelector('.tile.line-quiet')?.style.getPropertyValue('--line-color')||''})""")
    check("reduced motion: no running light or pings", red["lines"] == 0, str(red))
    check("reduced motion: short static colored outline glow on matched tiles", red["quiet"] == 3 and red["color"].lower() == ROLE_COLORS["A"], str(red))
    red_settled = wait_settled(pg)
    pg.wait_for_timeout(120)
    red_final = pg.evaluate("""()=>{const s=JSON.parse(localStorage.getItem('ps-timed-game-v1'));
        return {saved:s.board, dom:[...document.querySelectorAll('#board .tile')].map(t=>t.dataset.symbol), status:document.getElementById('status').textContent};}""")
    check("reduced motion: chain completes to the committed board", red_final["dom"] == red_final["saved"] and "3!" in red_final["status"], red_final["status"])
    check("reduced motion: no leftover highlight classes", red_settled["fx"] == 0, str(red_settled))
    check("reduced motion: no console/page errors", not errs2, str(errs2[:3]))
    ctx.close()

    browser.close()

srv.shutdown()
bad = [r for r in results if not r[1]]
print("\n%d checks, %d failed" % (len(results), len(bad)))
for name, ok, detail in results:
    if not ok:
        print("  FAILED:", name, detail)
sys.exit(1 if bad else 0)
