"""Exercise the actual original-course Pages package on the project URL."""
import argparse
from functools import partial
from hashlib import sha256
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
    window.cubeMipmaps = 0;
    const nativeMipmap = WebGL2RenderingContext.prototype.generateMipmap;
    WebGL2RenderingContext.prototype.generateMipmap = function (target) {
       if (target === this.TEXTURE_CUBE_MAP) ++window.cubeMipmaps;
       return nativeMipmap.call(this, target);
    };
    window.cubeFaces = new Set();
    window.cubeFaceFlips = {};
    const nativeTexture = WebGL2RenderingContext.prototype.texImage2D;
    WebGL2RenderingContext.prototype.texImage2D = function (...args) {
       if (args.length !== 6 || args[0] < this.TEXTURE_CUBE_MAP_POSITIVE_X
           || args[0] > this.TEXTURE_CUBE_MAP_NEGATIVE_Z) {
         return nativeTexture.apply(this, args);
       }
       const face = args[5].src.split('/').at(-1);
       const item = this.UNPACK_FLIP_Y_WEBGL;
       const previous = this.getParameter(item);
       // Parity-only: reproduce the effective unpack state of the two orders
       // observed on the archive, without buffering or rewriting any image.
       const controlled = typeof window.archiveComparisonSkyFirst === 'boolean';
       if (controlled) this.pixelStorei(item, Number(!window.archiveComparisonSkyFirst || face !== 'ny.png'));
       try {
         window.cubeFaces.add(args[0]);
         window.cubeFaceFlips[face] = this.getParameter(item);
         return nativeTexture.apply(this, args);
       } finally {
         if (controlled) this.pixelStorei(item, Number(previous));
       }
    };
"""
FINAL_READY = """() => document.body.dataset.originalState === 'ready' &&
  gl instanceof WebGL2RenderingContext && [fox,rose,plane].every(a => a.length) &&
  [foxImg, roseImg, normalMapImg].every(name => textures[name]) && window.cubeFaces.size === 6"""
CHROMIUM_ARGS = ["--renderer-process-limit=1", "--num-raster-threads=1", "--disable-background-networking",
                 "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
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
    page.wait_for_function(FINAL_READY, timeout=55000, polling=100)
    data = page.evaluate("""() => {
      let bootErrors=[];
      for (let i=0; i<16; i++) {
        const error=gl.getError(); if(error===gl.NO_ERROR) break; bootErrors.push(error);
      }
      const drawBefore=drawCount; draw();
      return {view, moveX, moveZ, score:currentScore, draw:drawCount-drawBefore,
              bootErrors, finalError:gl.getError(), cubeFaces:cubeFaces.size, cubeMipmaps, planeAngle};
    }""")
    assert data["view"] == "fpv" and data["score"] == 0 and data["moveX"] == .005
    assert data["moveZ"] == 0 and data["draw"] > 0 and data["cubeFaces"] == 6
    assert data["bootErrors"] == [] and data["finalError"] == 0 and data["cubeMipmaps"] == 2, data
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


def missing_model(browser, url):
    page = browser.new_page(viewport={"width": 800, "height": 800})
    page.add_init_script(INIT)
    page.route(url + "rose.obj", lambda route: route.fulfill(status=404, body="Not found"))
    warnings = []
    page.on("console", lambda message: warnings.append(message.text) if message.type == "warning" else None)
    page.goto(url)
    page.wait_for_function("document.body.dataset.originalState === 'unavailable'", polling=100)
    assert page.evaluate("window.frame === null")
    assert any("rose.obj (HTTP 404)" in warning for warning in warnings), warnings
    assert page.locator("[data-original-error]").is_visible()
    page.close()
    print("PASS: missing rose model stops startup, shows the built-in fallback and reports HTTP 404", flush=True)


def sample_framebuffers(browser, url, sky_first):
    page = browser.new_page(viewport={"width": 1280, "height": 1080})
    page.add_init_script(INIT + "\nwindow.archiveComparisonSkyFirst = " + str(sky_first).lower() + ";")
    page.goto(url, wait_until="networkidle", timeout=55000)
    page.wait_for_function(FINAL_READY, timeout=55000, polling=100)
    result = page.evaluate("""async () => {
      let bootErrors = [];
      for (let i=0; i<16; i++) {
        const error=gl.getError(); if(error===gl.NO_ERROR) break; bootErrors.push(error);
      }
      const ops = {setPerspective:0, lookAt:0};
      const original = {};
      for (const key of Object.keys(ops)) {
        original[key] = Matrix4.prototype[key];
        Matrix4.prototype[key] = function(...args) { ops[key]++; return original[key].apply(this,args); };
      }
      async function sample() {
        const start = drawCount;
        const counts = {...ops};
        draw();
        const bytes = new Uint8Array(canvas.width * canvas.height * 4);
        gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        if (gl.getError() !== gl.NO_ERROR || bytes.every(byte => byte === 0)) throw Error('readPixels failed');
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
        return {
          hash:Array.from(digest,b=>b.toString(16).padStart(2,'0')).join(''),
          draws:drawCount-start, perspective:ops.setPerspective-counts.setPerspective,
          lookAt:ops.lookAt-counts.lookAt, pixels:canvas.width*canvas.height
        };
      }
      if (view !== 'fpv') throw Error('Initial camera changed');
      const fpv = await sample();
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'v'}));
      if (view !== 'tpv') throw Error('V no longer changes camera');
      const tpv = await sample();
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'w'}));
      for (let i=0; i<3; i++) window.frame();
      const moved = await sample();
      for (const key of Object.keys(ops)) Matrix4.prototype[key] = original[key];
      return {fpv,tpv,moved,bootErrors,cubeMipmaps,cubeFaceFlips,moveX,moveZ,planeAngle,currentScore};
    }""")
    page.close()
    return result


def archive_parity(runner, chromium, base, url):
    for sky_first in (True, False):
        scenario = "sky-first unpack state" if sky_first else "normal-map-first unpack state"
        profiles = []
        for entry in (base, url):
            browser = runner.chromium.launch(executable_path=chromium, args=CHROMIUM_ARGS)
            try:
                profiles.append(sample_framebuffers(browser, entry, sky_first))
            finally:
                browser.close()
        archived, maintained = profiles
        assert archived["cubeFaceFlips"] == maintained["cubeFaceFlips"], profiles
        assert archived["cubeFaceFlips"]["ny.png"] != sky_first, profiles
        for state in ("fpv", "tpv", "moved"):
            a, b = archived[state], maintained[state]
            assert a["hash"] == b["hash"] and a["draws"] == b["draws"] and a["pixels"] == b["pixels"], profiles
            assert a["perspective"] == b["perspective"] + 1 and a["lookAt"] == b["lookAt"] + 1, profiles
            print("Exact original framebuffer", scenario, state, b["hash"], b["pixels"], "pixels", flush=True)
        for field in ("moveX", "moveZ", "planeAngle", "currentScore"):
            assert archived[field] == maintained[field], profiles
        assert maintained["bootErrors"] == [] and maintained["cubeMipmaps"] == 2, profiles
        assert archived["cubeMipmaps"] == 7, profiles
        print("Measured per frame:", archived["fpv"], "=>", maintained["fpv"],
              "; cubemap mipmap calls", archived["cubeMipmaps"], "=>", maintained["cubeMipmaps"],
              "; boot GL errors", archived["bootErrors"], "=>", maintained["bootErrors"], flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium")
    parser.add_argument("--screenshots", type=Path)
    parser.add_argument("--compare-archive", action="store_true", help="Compare exact original framebuffers and WebGL operation counts")
    run(parser.parse_args())


def run(args):
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    packed = Path("_site")
    assert {p.relative_to(packed).as_posix() for p in packed.rglob("*") if p.is_file()} == ORIGINAL_FILES
    archive = Path("course-originals/final/WebGL.js").read_bytes()
    assert sha256(archive).hexdigest() == "f47ebb24735a6d63b7ddc8ea0708f990b4796e1c1196842fc3d1b819b2c3615d"
    assert (packed / "WebGL.js").read_text().startswith("// Maintained derivation of the archived Little Prince renderer")
    with TemporaryDirectory() as tmp:
        copytree(packed, Path(tmp) / PROJECT.strip("/"))
        if args.compare_archive:
            copytree(packed, Path(tmp) / "archive")
            (Path(tmp) / "archive/WebGL.js").write_bytes(archive)
        handler = partial(Quiet, directory=tmp)
        with ThreadingHTTPServer(("127.0.0.1",0), handler) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            try:
                host = f"http://127.0.0.1:{server.server_port}"
                url = host + PROJECT
                with sync_playwright() as runner:
                    for label,w,h in [("desktop",1280,1080),("phone",390,844)]:
                        browser = runner.chromium.launch(executable_path=args.chromium, args=CHROMIUM_ARGS)
                        try:
                            page = browser.new_page(viewport={"width":w,"height":h},has_touch=label=="phone")
                            check(page,url,label,args.screenshots)
                        finally:
                            browser.close()
                    browser = runner.chromium.launch(executable_path=args.chromium, args=CHROMIUM_ARGS)
                    try:
                        fallback(browser,url,args.screenshots)
                        missing_model(browser,url)
                    finally:
                        browser.close()
                    if args.compare_archive:
                        archive_parity(runner, args.chromium, host + "/archive/", url)
            finally:
                server.shutdown()


if __name__ == "__main__":
    main()
