"""Browser regression for real mouse/touch drag on the packed final project."""
import argparse
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import sync_playwright

from original_smoke import CHROMIUM_ARGS, FINAL_READY, INIT, PROJECT, Quiet

ORIENTATION = """() => {
    const [x,y,z] = newViewDir.elements;
    const d = 180 / Math.PI;
    return {yaw:Math.atan2(x,-z)*d, pitch:Math.atan2(y,Math.hypot(x,z))*d,
            spin:angleX, tilt:angleY, view, x:cameraX, y:cameraY, z:cameraZ};
}"""


def close(actual, expected, tolerance=.25):
    assert abs(actual - expected) <= tolerance, (actual, expected, tolerance)


def drag(page, x, y, dx, dy, session=None):
    if session:
        for mode, t in [("touchStart", 0), ("touchMove", .5), ("touchMove", 1), ("touchEnd", 1)]:
            points = [] if mode == "touchEnd" else [{"x": x+dx*t, "y": y+dy*t, "id": 1}]
            session.send("Input.dispatchTouchEvent", {"type": mode, "touchPoints": points})
    else:
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + dx, y + dy, steps=5)
        page.mouse.up()


def camera_check(browser, url, viewport, touch, screenshots):
    page = browser.new_page(viewport=viewport, has_touch=touch)
    page.add_init_script(INIT)
    page.goto(url, wait_until="networkidle", timeout=55000)
    page.wait_for_function(FINAL_READY, polling=100, timeout=55000)
    canvas = page.locator("#webgl")
    assert canvas.evaluate("(canvas) => getComputedStyle(canvas).touchAction") == "none"
    box = canvas.bounding_box()
    w, h = box["width"], box["height"]
    x, y = box["x"] + w*.42, box["y"] + h*.43
    session = page.context.new_cdp_session(page) if touch else None
    default = page.evaluate(ORIENTATION)
    assert default["view"] == "fpv" and (default["x"], default["y"], default["z"]) == (.005, 0, 0)
    drag(page, x, y, w*.25, 0, session)
    quarter = page.evaluate(ORIENTATION)
    close(quarter["yaw"] - default["yaw"], 25)
    close(quarter["pitch"] - default["pitch"], 0)
    drag(page, x, y, w*.325, 0, session)
    drag(page, x, y, w*.325, 0, session)
    side = page.evaluate(ORIENTATION)
    close(side["spin"], 90)
    drag(page, x, y, 0, -h*.16, session)
    raised = page.evaluate(ORIENTATION)
    close(raised["yaw"], side["yaw"])
    close(raised["pitch"] - side["pitch"], 16)
    if screenshots:
        page.screenshot(path=screenshots / ("after-" + ("touch" if touch else "mouse") + "-yaw-pitch.png"))

    # Changing views keeps the exact authored first TPV frame, then restores
    # each view's own look when going back and forth.
    page.keyboard.press("v")
    third = page.evaluate(ORIENTATION)
    assert third["view"] == "tpv" and (third["x"], third["y"], third["z"]) == (.1, 15, 15)
    assert (third["spin"], third["tilt"]) == (0, 0)
    drag(page, x, y, w*.14, -h*.13, session)
    third_aimed = page.evaluate(ORIENTATION)
    close(third_aimed["yaw"] - third["yaw"], 14)
    close(third_aimed["pitch"] - third["pitch"], 13)
    page.keyboard.press("v")
    assert page.evaluate(ORIENTATION) == raised
    page.keyboard.press("v")
    assert page.evaluate(ORIENTATION) == third_aimed

    if not touch:
        # Drag end outside, reenter, and move without pressing. Old code
        # left its mouseDragging flag set after this.
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(box["x"] + w + 22, y, steps=5)
        page.mouse.up()
        after_release = page.evaluate(ORIENTATION)
        page.mouse.move(x, y, steps=5)
        page.mouse.move(x + 17, y - 23)
        assert page.evaluate(ORIENTATION) == after_release
    else:
        # Touch cancellation releases capture. A fresh finger continues normally.
        session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y, "id": 1}]})
        session.send("Input.dispatchTouchEvent", {"type": "touchCancel", "touchPoints": []})
        old = page.evaluate(ORIENTATION)
        drag(page, x, y, -w*.12, 0, session)
        close(page.evaluate(ORIENTATION)["yaw"] - old["yaw"], -12)

    # Repeated vertical strokes cannot flip the scene through the pole.
    for _ in range(5):
        drag(page, x, y, 0, -h*.32, session)
    close(page.evaluate(ORIENTATION)["pitch"], 89.0, .001)
    for _ in range(6):
        drag(page, x, y, 0, h*.36, session)
    close(page.evaluate(ORIENTATION)["pitch"], -89.0, .001)

    page.keyboard.press("w")
    page.evaluate("window.frame()")
    assert page.evaluate("dir === 'up' && moveZ < 0")
    page.evaluate("roseX=moveX; roseZ=moveZ; window.frame()")
    assert page.locator("#current-score").inner_text().strip() == "Current Score: 1"
    assert page.evaluate("gl.getError()") == 0
    page.close()
    return dict(display_width=w, yaw_for_quarter_drag=quarter["yaw"]-default["yaw"],
                pitch_after_side_drag=raised["pitch"]-side["pitch"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium")
    parser.add_argument("--screenshots", type=Path)
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as tmp:
        copytree("_site", Path(tmp) / PROJECT.strip("/"))
        handler = partial(Quiet, directory=tmp)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            url = f"http://127.0.0.1:{server.server_port}{PROJECT}"
            reports = []
            with sync_playwright() as runner:
                for viewport, touch in [({"width":1280,"height":1080}, False), ({"width":390,"height":844}, True)]:
                    browser = runner.chromium.launch(executable_path=args.chromium, args=CHROMIUM_ARGS)
                    try:
                        result = camera_check(browser, url, viewport, touch, args.screenshots)
                        reports.append(result)
                        print("PASS real " + ("touch" if touch else "mouse"), result, flush=True)
                    finally:
                        browser.close()
            close(reports[0]["yaw_for_quarter_drag"], reports[1]["yaw_for_quarter_drag"])


if __name__ == "__main__":
    main()
