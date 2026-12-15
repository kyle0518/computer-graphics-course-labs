# Computer Graphics Course Labs · 電腦圖學作品集

期末作品使用原版 WebGL 程式及場景。HW1 和 HW2 忠實重現原作的圖元、機械臂及控制方式，沒有加入新的玩法。期末作品另有分開標示的平面改編版。

**[Live Demo →](https://kyle0518.github.io/computer-graphics-course-labs/labs/)** · 選擇原版作業或期末作品。

| 原版作品 | 線上入口 | 可以做什麼 |
| --- | --- | --- |
| HW1 · 幾何圖元 | [開啟原版 HW1](https://kyle0518.github.io/computer-graphics-course-labs/labs/geometry/) | 在黑色畫布蓋印點、線、三角形、正方形與圓。 |
| HW2 · 階層機械臂 | [開啟原版 HW2](https://kyle0518.github.io/computer-graphics-course-labs/labs/articulated-arm/) | 用七個滑桿觀察底座、比例、肩肘、前臂與夾爪變換。 |
| Final · The Little Prince | [開啟原版期末作品](https://kyle0518.github.io/computer-graphics-course-labs/) | 在原版星空與光影場景移動狐狸、收集玫瑰，切換原有的兩種攝影機。 |

## 原版操作

- **HW1：** `P` 點、`H` 橫線、`V` 直線、`T` 三角形、`Q` 正方形、`C` 圓；`R/G/B` 選色。按 `Q`、`B` 後點一下畫布會蓋印藍色正方形。每種圖元保留最近五筆。畫布旁的按鍵將觸控轉成相同的原版鍵盤指令。
- **HW2：** 使用畫布旁的七個滑桿（手機在畫布下方）。先改「水平位移」或「垂直位移」移動整個機械臂，再拖曳「第一關節」觀察它如何帶動前臂與夾爪。「整體尺寸」、「第二關節」、「連桿長度」與「夾爪角度」對應原作的其他控制。
- **期末：** 剛開啟是原版第一人稱，狐狸會持續移動。`W/A/S/D` 轉向，可用滑鼠或觸控拖曳畫布，向右看右、向上看上。`V` 切換原版全景（各視角會保留上次看向的方向）；全景可看到狐狸、玫瑰與投下陰影的紅色飛機。`C` 切換原版自動移動。撿玫瑰加速並得分，越界回到起點。原版不是後來改編的格子貪食蛇。

需要支援 **WebGL 2** 的現代瀏覽器。原版期末作品載入現有模型與大尺寸星空貼圖，需要等待下載；不支援 WebGL 2 時可手動選擇 [平面改編版（非原作）](https://kyle0518.github.io/computer-graphics-course-labs/alternate/)。改編版保留自己的 11×11 棋盤、星尾、觸控、存檔與練習模式，與原版規則不同。

## 本機使用

需 Node.js 22 或以上。於專案根目錄執行以下命令（不需要下載 npm 套件）：

```sh
node build-pages.js
python -m http.server 8000 --bind 127.0.0.1 --directory _site
```

開啟 [127.0.0.1:8000](http://127.0.0.1:8000/)。在 Windows，可用 `py -3` 代替 `python`。若 `_site` 已存在，請將它移開再重建，避免上一版檔案混入。`course-originals/final/` 保存原始 HTML 與 WebGL 程式；打包只加上導覽、清楚標示的錯誤狀態、觸控按鍵與手機尺度。本機源碼中的改編遊戲 `index.html` 與額外幾何、逆向運動學練習 `labs/` 保留作為獨立開發內容，不是線上三個原版的入口。

期末作品保留 [原始公開 commit `8be8c48`](https://github.com/kyle0518/computer-graphics-course-labs/tree/8be8c48f77b156cc1fb4d431d6c740e5826db707) 的逐位元組原始碼與素材。線上程式由該原始碼及 `course-runtime/` 的維護程式組成，修正啟動時的材質與載入錯誤、移除陰影繪製中未使用的相機計算，並修正拖曳鏡頭。沒有改動原版著色器、素材、兩種起始構圖、移動或計分。HW1/HW2 在 course-faithful/ 重新撰寫最小的 WebGL 接線與頁面，重現原作幾何、配色、控制及限制；沒有把課堂起始模板、講義、說明文字或繳交內容打包。這是非官方課程展示；[素材與程式來源](course-site/credits.html)列出可辨識的署名與尚未確認的第三方來源，不把它們一併宣告成可任意再利用。

## 驗證與發布

`node --test` 執行獨立的幾何、運動學與改編遊戲邏輯測試。另可在 Python 虛擬環境使用 Playwright 走原版入口：

```sh
python -m pip install "playwright>=1.45,<2"
python -m playwright install chromium
python tests/original_smoke.py
python tests/camera_smoke.py
```

有現成的 Chromium 可加 `--chromium /path/to/chromium`。這組測試用 GitHub Pages 的相對子路徑開啟 `_site`，檢查原版完整星空、相機切換、原版得分、兩個實驗原操作、手機縮放／觸控，以及模型載入失敗或不支援 WebGL 2 時的替代模式。`original_smoke.py` 加入 `--compare-archive`，可比較原始與維護版未拖曳時的起始畫面、像素雜湊及繪圖操作次數。`camera_smoke.py` 檢查滑鼠／觸控拖曳方向、不同畫布尺寸的靈敏度、切換視角、俯仰限制與放開後停止旋轉。

[Pages 工作流程](.github/workflows/pages.yml)僅能在 `main` 手動執行；未勾選 `publish` 只建置，不部署。`build-pages.js` 逐檔核對原版素材摘要並列出完整打包清單；不發布無關模型、資料夾、報告或其他課堂素材。
