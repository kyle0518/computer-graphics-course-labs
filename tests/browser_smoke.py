"""Optional browser check: run from the repository root with Playwright."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial
from shutil import copytree
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from threading import Thread

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(page, url):
    errors, assets = [], set()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: assets.add(request.url)
            if request.url.endswith((".png", ".jpg", ".obj")) else None)
    page.clock.install()
    page.add_init_script("""
        window.draws = 0;
        const gl = WebGL2RenderingContext.prototype;
        for (const name of ['drawArrays', 'drawArraysInstanced']) {
          const original = gl[name];
          gl[name] = function (...args) {
            draws++;
            return original.apply(this, args);
          };
        }
    """)
    page.goto(url)
    view = page.locator("#view")
    assert view.inner_text() == "載入 3D" and not assets
    page.clock.pause_at(page.evaluate("Date.now() + 500"))
    page.keyboard.press("Space")
    page.clock.run_for(1200)
    page.keyboard.press("Space")
    page.reload()
    page.click("#resume")
    assert page.locator("#current-score").inner_text() == "1"
    assert "已暫停" in page.locator("#status").inner_text()

    view.click()
    page.wait_for_function(
        "document.getElementById('view').textContent === '全景視角'",
        polling=100, timeout=60000)
    counts = page.evaluate("""
        () => {
          const gl = document.getElementById('webgl').getContext('webgl2');
          const camera = {time: 0, close: false, yaw: 0, pitch: 0};
          return [2, 60, 120].map(n => {
            const game = SnakeGame.create();
            game.body = Array.from({length: n + 1}, (_, i) => {
              const row = Math.floor(i / 11);
              return row * 11 + (row % 2 ? 10 - i % 11 : i % 11);
            });
            game.rose = n === 120 ? null : 120;
            draws = 0;
            GameRenderer.render(game, camera);
            if (gl.getError() !== gl.NO_ERROR) throw Error("WebGL error");
            return draws;
          });
        }
    """)
    assert len(set(counts)) == 1 and counts[0] > 0, counts
    print("Draw calls with 2, 60 and 120 tail segments:", counts)

    page.locator("#play").click()
    page.evaluate("""() => {
        GameRenderer.render = () => { throw Error("simulated draw failure"); };
    }""")
    page.clock.run_for(80)
    assert view.is_disabled() and page.locator("#flat").is_visible()
    page.clock.run_for(1300)
    assert "邊界" in page.locator("#status").inner_text()
    page.reload()
    assert page.locator("#resume").is_hidden()
    assert not errors, errors
    print("PASS: deferred assets, paused recovery, WebGL, fallback and game over")


PROJECT = "/computer-graphics-course-labs/"
PAGES = {
    "index.html", "game.js", "play.js", "renderer/planet.mjs", "renderer/planet-geometry.mjs",
    "labs/index.html", "labs/shared/labs.css", "labs/shared/model.mjs", "labs/shared/stage.mjs",
    "labs/geometry/index.html", "labs/geometry/geometry.mjs",
    "labs/articulated-arm/index.html", "labs/articulated-arm/arm.mjs",
}

COUNT_DRAWS = """
    window.actualDraws = 0;
    const proto = WebGL2RenderingContext.prototype;
    for (const method of ['drawArrays', 'drawArraysInstanced']) {
      const native = proto[method];
      proto[method] = function (...args) { ++window.actualDraws; return native.apply(this, args); };
    }
"""
NO_GL = """
    const native = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : native.call(this, type, ...args);
    };
"""


def audit(page, url):
    """No artifact page should request a URL outside its exact public tree."""
    requests, errors, failures = set(), [], []
    page.on("request", lambda req: requests.add(req.url))
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("response", lambda response: failures.append(response.url) if response.status >= 400 else None)

    def check():
        for request in requests:
            assert request.startswith(url), request
            file = urlsplit(request).path[len(PROJECT):]
            assert (file + "index.html" if not file or file.endswith("/") else file) in PAGES, request
        assert not errors and not failures, (errors, failures)

    return requests, check


def screenshot(page, directory, label, name):
    if directory is not None:
        page.screenshot(path=directory / f"cg-{label}-{name}.png", full_page=True)


def check_game(page, url, directory, label):
    requests, clean = audit(page, url)
    page.clock.install()
    page.add_init_script(COUNT_DRAWS)
    page.goto(url)
    view = page.locator("#view")
    webgl = page.locator("#webgl")
    page.wait_for_function("document.querySelector('#webgl').dataset.renderer === 'procedural-webgl2'")
    assert view.inner_text() == "全景視角" and webgl.is_visible()
    assert page.evaluate("actualDraws === 5"), "default camera must draw the sky, island, fox, tail and rose"
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    screenshot(page, directory, label, "game")
    page.clock.pause_at(page.evaluate("Date.now() + 500"))

    play = page.locator("#play")
    play.click()
    page.clock.run_for(1200)
    play.click()
    assert page.locator("#current-score").inner_text() == "1"
    assert "已暫停" in page.locator("#status").inner_text()
    assert page.evaluate("actualDraws > 5")
    view.click()
    assert view.inner_text() == "跟隨視角" and page.locator("#flat").evaluate("node => node.classList.contains('mini')")
    view.click()
    assert view.inner_text() == "平面視角" and page.locator("#flat").is_visible() and webgl.is_hidden()
    view.click()
    assert webgl.is_visible() and page.locator("#current-score").inner_text() == "1"

    page.reload()
    page.wait_for_function("document.querySelector('#webgl').dataset.renderer === 'procedural-webgl2'")
    page.locator("#resume").click()
    assert "已暫停" in page.locator("#status").inner_text()
    assert page.locator("#current-score").inner_text() == "1"

    # Release a real WebGL context and check that rendering mode changes without dropping the round.
    page.evaluate("""() => {
      const gl = document.querySelector('#webgl').getContext('webgl2');
      if (gl.getError() !== gl.NO_ERROR) throw Error('unexpected WebGL error');
      gl.getExtension('WEBGL_lose_context').loseContext();
    }""")
    page.locator("#flat").wait_for(state="visible")
    assert webgl.is_hidden() and view.is_disabled()
    assert page.locator("#current-score").inner_text() == "1"
    play.click()
    up = page.locator('[data-turn="up"]')
    up.tap() if label == "mobile" else up.click()
    page.clock.run_for(1300)
    assert "尋找玫瑰" in page.locator("#status").inner_text()
    page.clock.run_for(1300)
    assert "邊界" in page.locator("#status").inner_text()
    page.locator("#reset").click()
    assert page.locator("#current-score").inner_text() == "0"
    assert set(requests) == {url, url + "game.js", url + "play.js",
                             url + "renderer/planet.mjs", url + "renderer/planet-geometry.mjs"}, requests
    clean()
    print(f"PASS {label}: default real WebGL, score, views, resume, context loss, turn and collision")


def check_planet_batch(browser, url):
    page = browser.new_page()
    page.add_init_script(COUNT_DRAWS)
    page.goto(url + "?view=2d")
    assert page.locator("#flat").is_visible()
    assert page.evaluate("actualDraws === 0")
    page.locator("#view").click()
    page.wait_for_function("document.querySelector('#webgl').dataset.renderer === 'procedural-webgl2'")
    dense = page.evaluate("""async () => {
        const {createPlanet} = await import('./renderer/planet.mjs');
        const canvas = document.createElement('canvas');
        canvas.style.cssText = 'position:absolute;width:320px;height:320px;left:-400px';
        document.body.append(canvas);
        const scene = createPlanet(canvas, 11);
        const camera = {close: false, yaw: 0, pitch: 0};
        const gl = canvas.getContext('webgl2');
        const calls = [2, 60, 119, 120].map(tail => {
          const game = SnakeGame.create();
          game.body = Array.from({length: tail + 1}, (_, i) => {
            const row = Math.floor(i / 11);
            return row * 11 + (row % 2 ? 10 - i % 11 : i % 11);
          });
          game.rose = tail === 120 ? null : 120;
          const before = actualDraws;
          scene.render(game, camera);
          if (gl.getError() !== gl.NO_ERROR) throw Error('unexpected WebGL error');
          return actualDraws - before;
        });
        canvas.remove();
        return calls;
    }""")
    assert dense == [5, 5, 5, 4], dense
    page.close()
    print("PASS explicit Canvas start and dense-tail actual WebGL draw calls:", dense)


def check_labs(page, url, directory, label, software=False):
    _, clean = audit(page, url)
    page.add_init_script(NO_GL if software else COUNT_DRAWS)
    page.goto(url)
    page.get_by_role("link", name="電腦圖學作品集 · Graphics Labs").click()
    assert page.url == url + "labs/"
    assert page.get_by_role("link", name="Play Final Project").get_attribute("href") == "../"
    if not software:
        screenshot(page, directory, label, "hub")
    backend = "canvas2d" if software else "webgl2"
    mobile = label == "mobile"
    page.get_by_role("link", name="Open Geometry Lab").click()
    assert page.url == url + "labs/geometry/"
    plane = page.locator('[data-stage][data-backend="' + backend + '"]')
    plane.wait_for()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.locator("[data-count]").inner_text() == "6 marks · 27 fill triangles"
    if not software:
        screenshot(page, directory, label, "geometry")
    page.get_by_role("button", name="Clear", exact=True).click()
    page.get_by_role("button", name="Circle", exact=True).click()
    page.locator("#segments").press("Home")
    if mobile:
        plane.tap(position={"x": 67, "y": 58})
    else:
        plane.press("ArrowUp")
        plane.press("Enter")
    assert page.locator("[data-count]").inner_text() == "1 mark · 1 fill triangle"
    page.locator("#segments").press("End")
    if mobile:
        plane.tap(position={"x": 155, "y": 94})
    else:
        plane.press("ArrowRight")
        plane.press("Enter")
    assert page.locator("[data-count]").inner_text() == "2 marks · 63 fill triangles"
    page.get_by_role("button", name="Show triangles").click()
    assert page.get_by_role("button", name="Show triangles").get_attribute("aria-pressed") == "true"
    page.get_by_role("button", name="Undo", exact=True).click()
    assert page.locator("[data-count]").inner_text() == "1 mark · 1 fill triangle"
    if not software:
        assert page.evaluate("actualDraws >= 5"), "Geometry never submitted WebGL triangles"

    page.get_by_role("link", name="Transform Lab").click()
    assert page.url == url + "labs/articulated-arm/"
    stage = page.locator('[data-stage][data-backend="' + backend + '"]')
    stage.wait_for()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    if not software:
        screenshot(page, directory, label, "arm")
    page.get_by_role("button", name="Fold", exact=True).click()
    assert page.locator("#elbow").input_value() == "142"
    page.get_by_role("button", name="Reset", exact=True).click()
    assert page.locator("#shoulder").input_value() == "-132"
    box = stage.bounding_box()
    target = {"x": box["width"] * 0.53, "y": box["height"] * 0.43}
    stage.tap(position=target) if mobile else stage.click(position=target)
    assert "Target reached" in page.locator("[data-status]").inner_text()
    wrist, elbow = page.locator("[data-coordinates]").inner_text(), int(page.locator("#elbow").input_value())
    page.get_by_role("button", name="Flip elbow bend").click()
    assert int(page.locator("#elbow").input_value()) == -elbow
    assert page.locator("[data-coordinates]").inner_text() == wrist
    stage.press("ArrowRight")
    assert page.locator("[data-coordinates]").inner_text() != wrist
    stage.press("Escape")
    assert page.get_by_role("button", name="Release target").is_disabled()
    stage.click(position={"x": 3, "y": 3})
    assert "Target is too far" in page.locator("[data-status]").inner_text()
    if not software:
        assert page.evaluate("actualDraws >= 5"), "Arm never submitted WebGL triangles"
    clean()
    print(f"PASS {label}: all relative links, geometry tessellation & undo, arm pose, reachable/unreachable targets ({backend})")


def check_no_gl(browser, url):
    page = browser.new_page(viewport={"width": 320, "height": 640})
    page.add_init_script(NO_GL)
    page.goto(url)
    page.wait_for_function("document.querySelector('#view-note').textContent.includes('無法載入 WebGL 2')")
    assert page.locator("#flat").is_visible() and page.locator("#webgl").is_hidden()
    assert page.locator("#view").is_disabled()
    page.close()
    print("PASS unsupported WebGL starts the original Canvas game")

    page = browser.new_page(viewport={"width": 320, "height": 640})
    check_labs(page, url, None, "compact", software=True)
    page.close()


def run_browser(args, url):
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=args.chromium, headless=True,
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        try:
            if not args.pages:
                check(browser.new_page(viewport={"width": 375, "height": 810}, has_touch=True), url)
                return
            for label, width, height in [("desktop", 1280, 800), ("mobile", 390, 844)]:
                for walk in [check_game, check_labs]:
                    page = browser.new_page(viewport={"width": width, "height": height}, has_touch=label == "mobile")
                    try:
                        walk(page, url, args.screenshots, label)
                    finally:
                        page.close()
            check_planet_batch(browser, url)
            check_no_gl(browser, url)
        finally:
            browser.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium", help="use a local Chromium executable")
    parser.add_argument("--pages", action="store_true", help="check the exact packaged project site")
    parser.add_argument("--screenshots", type=Path, help="optional directory for screenshot evidence")
    args = parser.parse_args()
    if args.pages:
        from original_smoke import run as run_original
        run_original(args)
        return
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as tmp:
        if args.pages:
            root = Path("_site")
            assert {p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()} == PAGES
            copytree(root, Path(tmp) / PROJECT.strip("/"))
        server_root = tmp if args.pages else "."
        handler = partial(Handler, directory=server_root)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            try:
                prefix = PROJECT if args.pages else "/"
                run_browser(args, f"http://127.0.0.1:{server.server_port}{prefix}")
            finally:
                server.shutdown()


if __name__ == "__main__":
    main()
