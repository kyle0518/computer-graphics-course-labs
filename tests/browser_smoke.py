"""Optional browser check: run from the repository root with Playwright."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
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

    page.keyboard.press("Space")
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


def check_pages(page, url):
    requested, errors = [], []
    page.on("request", lambda request: requested.append(request.url))
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.clock.install()
    page.goto(url)
    page.clock.pause_at(page.evaluate("Date.now() + 500"))
    assert page.locator("#view").is_hidden() and page.locator("#view-key").is_hidden()
    assert "平面版" in page.locator("#view-note").inner_text()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.keyboard.press("v")
    assert page.locator("#flat").is_visible()
    page.locator("#play").click()
    page.clock.run_for(1200)
    page.locator("#play").click()
    assert page.locator("#current-score").inner_text() == "1"
    page.reload()
    page.locator("#resume").click()
    assert "已暫停" in page.locator("#status").inner_text()
    page.keyboard.press("Space")
    page.locator('[data-turn="up"]').click()
    page.clock.run_for(1300)
    assert "尋找玫瑰" in page.locator("#status").inner_text()
    page.clock.run_for(1300)
    assert "邊界" in page.locator("#status").inner_text()
    page.locator("#reset").click()
    page.locator("#assist").click()
    assert "練習局" in page.locator("#status").inner_text()
    assert set(requested) == {url, url + "game.js", url + "play.js"}, requested
    assert not errors, errors
    print("PASS: Canvas-only Pages, scoring, recovery, turn, collision and practice",
          page.viewport_size)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium", help="use a local Chromium executable")
    parser.add_argument("--pages", action="store_true", help="check the packaged Canvas-only site")
    args = parser.parse_args()
    if args.pages:
        assert {p.name for p in Path("_site").iterdir()} == {"index.html", "game.js", "play.js"}
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(
                    executable_path=args.chromium, headless=True,
                    args=["--use-gl=angle", "--use-angle=swiftshader"])
                url = f"http://127.0.0.1:{server.server_port}/"
                mobile = browser.new_page(
                    viewport={"width": 375, "height": 810}, has_touch=True)
                if args.pages:
                    check_pages(mobile, url + "_site/")
                    check_pages(browser.new_page(), url + "_site/")
                else:
                    check(mobile, url)
                browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
