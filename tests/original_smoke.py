"""Exercise the actual original-course Pages package on the project URL."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

PROJECT = "/computer-graphics-course-labs/"
ORIGINAL_FILES = {
    "WebGL.js", "index.html", "original.css", "original.js", "credits.html",
    "cuon-matrix.js", "webgl-utils.js", "asteroid_normal_map.jpg", "cube.obj",
    "low-poly-fox-by-pixelmannen.obj", "low-poly-fox-by-pixelmannen.mtl",
    "rose.obj", "rose.mtl", "rose_texture.jpg", "plane.obj", "pyramid.obj",
    "sphere.obj", "texture.png", "nx.png", "ny.png", "nz.png", "px.png", "py.png", "pz.png",
    "labs/index.html", "labs/geometry/index.html", "labs/geometry/WebGL.js",
    "labs/articulated-arm/index.html", "labs/articulated-arm/WebGL.js",
    "lab-gpu.js",
    "alternate/index.html", "alternate/game.js", "alternate/play.js",
}
INIT = """
    window.frame = null;
    window.requestAnimationFrame = callback => (window.frame = callback, 1);
    let picks = 0;
    Math.random = () => (++picks % 2 === 1 ? .8 : .5);
    window.drawCount = 0;
    const nativeDraw = WebGL2RenderingContext.prototype.drawArrays;
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
        ++window.drawCount;
        return nativeDraw.apply(this, args);
    };
    window.cubeFaces = new Set();
    const nativeTexture = WebGL2RenderingContext.prototype.texImage2D;
    WebGL2RenderingContext.prototype.texImage2D = function (...args) {
       if (args.length === 6 && args[0] >= this.TEXTURE_CUBE_MAP_POSITIVE_X
           && args[0] <= this.TEXTURE_CUBE_MAP_NEGATIVE_Z) window.cubeFaces.add(args[0]);
       return nativeTexture.apply(this, args);
    };
"""
NO_GL = """
    const native = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : native.call(this, type, ...args);
    };
"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def request_check(page, url):
    errors, bad, visited = [], [], set()
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("response", lambda result: bad.append(result.url) if result.status >= 400 else None)
    page.on("request", lambda req: visited.add(req.url))

    def verify():
        assert not errors and not bad, (errors, bad)
        for item in visited:
            assert item.startswith(url), item
            suffix = urlsplit(item).path[len(PROJECT):]
            if not suffix or suffix.endswith("/"):
                suffix += "index.html"
            assert suffix in ORIGINAL_FILES, item

    return verify


def capture(page, target, label, scene):
    if target:
        page.screenshot(path=target / f"source-faithful-{label}-{scene}.png", full_page=False)


def check(page, url, label, dest):
    clean = request_check(page, url)
    page.add_init_script(INIT)
    page.goto(url, wait_until="networkidle", timeout=55000)
    page.wait_for_function("""() => document.body.dataset.originalState === 'ready' &&
      gl instanceof WebGL2RenderingContext && [fox,rose,plane].every(a => a.length) &&
      [foxImg, roseImg, normalMapImg].every(name => textures[name]) && window.cubeFaces.size === 6""",
                          timeout=55000)
    data = page.evaluate("""() => {
      let bootErrors=[];
      for (let i=0; i<16; i++) {
        const error=gl.getError(); if(error===gl.NO_ERROR) break; bootErrors.push(error);
      }
      const drawBefore=drawCount; draw();
      return {view, moveX, moveZ, score:currentScore, draw:drawCount-drawBefore,
              bootErrors, finalError:gl.getError(), cubeFaces:cubeFaces.size, planeAngle};
    }""")
    assert data["view"] == "fpv" and data["score"] == 0 and data["moveX"] == .005
    assert data["moveZ"] == 0 and data["draw"] > 0 and data["cubeFaces"] == 6
    assert data["finalError"] == 0, data
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    capture(page, dest, label, "original-fpv")
    page.get_by_role("button", name="V 切換視角").click()
    assert page.evaluate("view") == "tpv"
    capture(page, dest, label, "original-tpv")
    page.keyboard.press("w")
    page.evaluate("() => { window.frame(); }")
    assert page.evaluate("dir === 'up' && moveZ < 0 && planeAngle > .02")
    page.evaluate("() => { roseX=moveX; roseZ=moveZ; window.frame(); }")
    assert "1" in page.locator("#current-score").inner_text()
    page.keyboard.press("c")
    assert page.evaluate("cheatMode") is True
    print(label, "original final: FPV, original TPV, movement, scoring, six cubemap faces, draw, animation", data, flush=True)

    page.get_by_role("link", name="電腦圖學作品集", exact=True).click()
    assert page.url == url + "labs/"
    assert page.get_by_role("heading", name="電腦圖學作品集", exact=True).is_visible()
    capture(page, dest, label, "hub")
    page.get_by_role("link", name="HW1 · 幾何圖元（原版）").click()
    assert page.url == url + "labs/geometry/"
    page.wait_for_function("document.body.dataset.originalState === 'ready'")
    plane = page.locator("#webgl")
    for key, ink in [("q", "b"), ("c", "g"), ("t", "r"), ("h", "r"), ("v", "b"), ("p", "g")]:
        if label == "phone":
            page.locator(f'[data-key="{key}"]').tap()
            page.locator(f'[data-key="{ink}"]').tap()
        else:
            page.keyboard.press(key)
            page.keyboard.press(ink)
        box = plane.bounding_box()
        position = {"x": box["width"] * .5 + len(key) * .8, "y": box["height"] * .48}
        if label == "phone":
            plane.tap(position=position)
        else:
            plane.click(position=position)
    typed = page.evaluate("readPrimitiveLab().floatCounts")
    assert typed == [5, 10, 10, 15, 30, 1800], typed
    assert abs(page.evaluate("readPrimitiveLab().firstPointX")) < .03
    for _ in range(6):
        plane.click(position={"x": 25, "y": 25})
    assert page.evaluate("readPrimitiveLab().floatCounts[0]") == 25
    capture(page, dest, label, "hw1")
    print(label, "original HW1 passed: six exact shape branches, old RGB/keyboard behavior, last-five cap", flush=True)

    page.get_by_role("link", name="電腦圖學作品集", exact=True).click()
    page.get_by_role("link", name="HW2 · 階層式機械臂（原版）").click()
    assert page.url == url + "labs/articulated-arm/"
    page.wait_for_function("document.body.dataset.originalState === 'ready'")
    assert page.locator('input[type="range"]').count() == 7
    capture(page, dest, label, "hw2-default")
    before = page.locator("#webgl").screenshot()
    for id in ("Translate-X", "Translate-Y", "Size", "jointForFirst", "jointForSecond", "lengthForLine", "jointForClaw"):
        page.locator("#" + id).press("End")
    assert page.evaluate("() => { const s=readCraneLab(); return s.x===1 && s.y===1 && s.shoulder===45 && s.elbow===45 && s.claw===45 && s.length===1 && Math.abs(s.size-2)<1e-9; }")
    after = page.locator("#webgl").screenshot()
    assert before != after
    print(label, "original HW2 passed: all seven original sliders and changed render", flush=True)
    clean()


def fallback(browser, url, dest):
    page = browser.new_page(viewport={"width":390,"height":844},has_touch=True)
    clean = request_check(page, url)
    page.add_init_script(NO_GL)
    page.goto(url)
    page.wait_for_function("document.body.dataset.originalState === 'unavailable'")
    assert "無法啟用 WebGL 2" in page.locator("p[data-original-state]").inner_text()
    page.get_by_role("link", name="平面改編版（非原作）", exact=True).click()
    assert page.url == url + "alternate/"
    assert "非原作" in page.locator("h1").inner_text()
    assert page.locator("#flat").is_visible()
    page.clock.install()
    page.clock.pause_at(page.evaluate("Date.now() + 500"))
    page.get_by_role("button", name="開始遊戲").tap()
    page.clock.run_for(1200)
    assert page.locator("#current-score").inner_text() == "1"
    capture(page, dest, "phone", "alternate")
    clean()
    page.close()
    print("PASS: unsupported WebGL reports honest status and separately labeled Canvas adaptation plays", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium")
    parser.add_argument("--screenshots", type=Path)
    run(parser.parse_args())


def run(args):
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    packed = Path("_site")
    assert {p.relative_to(packed).as_posix() for p in packed.rglob("*") if p.is_file()} == ORIGINAL_FILES
    assert (packed / "WebGL.js").read_bytes() == Path("course-originals/final/WebGL.js").read_bytes()
    with TemporaryDirectory() as tmp:
        copytree(packed, Path(tmp) / PROJECT.strip("/"))
        handler = partial(Quiet, directory=tmp)
        with ThreadingHTTPServer(("127.0.0.1",0), handler) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            try:
                url = f"http://127.0.0.1:{server.server_port}{PROJECT}"
                with sync_playwright() as runner:
                    browser = runner.chromium.launch(executable_path=args.chromium,
                      args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
                    for label,w,h in [("desktop",1280,1080),("phone",390,844)]:
                        page = browser.new_page(viewport={"width":w,"height":h},has_touch=label=="phone")
                        check(page,url,label,args.screenshots)
                        page.close()
                    fallback(browser,url,args.screenshots)
                    browser.close()
            finally:
                server.shutdown()


if __name__ == "__main__":
    main()
