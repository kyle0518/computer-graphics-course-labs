# Computer Graphics Course Labs · 電腦圖學作品集

兩個互動圖學實驗與期末作品 **The Little Prince Snake Game · 星途貪食蛇**。瀏覽器就能運作，不需要登入或安裝前端套件。

**[Live Demo →](https://kyle0518.github.io/computer-graphics-course-labs/labs/)** · 從作品集挑選實驗或期末遊戲。

| 作品 | 可以做什麼 | 線上體驗 | 原始碼入口 |
| --- | --- | --- | --- |
| Lab 01 · Geometry Playground | 畫出六種幾何圖元，檢視三角扇如何填滿多邊形。 | [開啟繪圖實驗](https://kyle0518.github.io/computer-graphics-course-labs/labs/geometry/) | [原始碼](labs/geometry/index.html) |
| Lab 02 · Articulated Arm | 移動底座、父子關節、前臂與夾爪，或指定手腕目標求解。 | [開啟關節實驗](https://kyle0518.github.io/computer-graphics-course-labs/labs/articulated-arm/) | [原始碼](labs/articulated-arm/index.html) |
| Final Project · The Little Prince Snake Game | 在 11 × 11 的小星球上收集玫瑰，避開邊界與星尾。 | [玩期末遊戲](https://kyle0518.github.io/computer-graphics-course-labs/) | [原始碼](index.html) |

## 在本機開啟

支援 ES modules 和 Canvas 的現代瀏覽器即可。支援 WebGL 2 時可玩立體遊戲並使用實驗的 GPU 繪圖；否則使用 Canvas 2D。下載並解壓縮 repo，或用 Git 取得，在根目錄啟動靜態伺服器：

```sh
python -m http.server 8000 --bind 127.0.0.1
```

- [實驗首頁](http://127.0.0.1:8000/labs/)：挑選兩個實驗與期末遊戲。Windows 若只有 Python Launcher，請以 `py -3` 代替 `python`；用完按 **Ctrl+C**。
- [公開版同款 WebGL 遊戲](http://127.0.0.1:8000/?view=procedural)：狐狸、玫瑰、小行星和星空由程式生成。公開版預設使用這個視角；WebGL 不支援或中斷時，保留當前進度並切回 Canvas。
- [平面遊戲](http://127.0.0.1:8000/?view=2d)：從 Canvas 開始。沒有伺服器時也可雙擊本機的 `index.html` 玩平面版。
- [原始本機 WebGL 遊戲](http://127.0.0.1:8000/)：保留原有 OBJ、材質、陰影及天空盒。桌機自動載入，小螢幕、觸控或省流量模式可按「載入 3D」。完整資源約 26.4 MiB，不進入 GitHub Pages 展示包。

## Lab 01：Geometry Playground

1. 在[繪圖實驗](http://127.0.0.1:8000/labs/geometry/)按 **Clear**，選 **Circle**，把 **Circle segments** 調到 3，點一下畫板。
2. 將 segments 調到 48，再蓋第二個圖形。切換 **Show triangles**；兩個 Circle 分別用 1 和 46 個三角形。
3. 換點、橫線、直線、三角形或正方形。墨色、尺寸與分段數只作用於下一筆。畫板最多 128 筆，可復原、清空或重載範例。

用滑鼠、觸控蓋印，或聚焦畫板後用方向鍵移動游標、**Shift+方向鍵** 微調、**Enter** 蓋印。*Fill triangles* 只計入形狀本身，不計拆解線或游標。

## Lab 02：Articulated Arm

1. 在[關節實驗](http://127.0.0.1:8000/labs/articulated-arm/)選 **Inspect** 並調整 **Shoulder**，觀察下游結構如何跟著移動。
2. 點一下底座上方。若可及，顯示 **Target reached**，下方列出手腕座標。
3. 按 **Flip elbow bend**，肩、肘角度改變，但手腕留在同一點。移動底座或調整前臂長度，手臂會重新解算；若目標超出可及範圍，手腕停在最近的可及位置。

畫板原點在左上，x 向右、y 向下。目標是手腕，不是夾爪尖端。聚焦畫板後可用方向鍵調整目標、**Shift** 微調，按 **Esc** 或 **Release target** 解除。直接調整肩或肘也會退出追蹤。

## Final Project：星途貪食蛇

1. 按 **空白鍵** 或「開始遊戲」。先不要轉彎：狐狸朝右走三格，就能摘到第一朵玫瑰。
2. 「玫瑰」會顯示 **1**，身體從三格變成四格。再直走兩格就到最右側，請在下一步前轉向上或下。
3. 按空白鍵暫停，確認狐狸停止移動，再按一次繼續。碰到邊界或自己的星尾，畫面會保留最後的棋盤、得分和失敗原因。
4. 按「再玩一局」立即重新開始，或按 **R** 回到準備畫面。一般對局最高紀錄會保存在此瀏覽器；若瀏覽器不允許儲存，則只保留到分頁關閉或重新整理為止。

| 操作 | 鍵盤 | 觸控／滑鼠 |
| --- | --- | --- |
| 移動 | WASD 或方向鍵 | 方向按鈕或在棋盤上滑動 |
| 開始、暫停、繼續、再玩 | 空白鍵 | 對應的黃色按鈕 |
| 回到準備畫面 | R | 重置 |
| 全景 → 跟隨 → 平面 | V | 視角按鈕；跟隨視角可用滑鼠拖曳，右上角有小地圖 |
| 切換自動尋路 | C | 自動 |

轉向以棋盤為準，不隨鏡頭旋轉。最多可預先輸入兩次轉彎，不能原地迴轉。切換分頁或視窗失去焦點會自動暫停。

**中途離開：** 暫停時會把棋盤、方向和練習狀態存在瀏覽器，不會上傳。用同一個瀏覽器重開同一網站，按「載入上局」先查看盤面，再按空白鍵繼續。先前排隊的轉向和未走完的時間不會沿用。開始新局、重置、過關或失敗會清除存檔。瀏覽器禁止儲存時仍可遊玩，但重新整理後無法復原。

**練習局：** 按 C 再開始，觀察自動尋路如何繞開星尾。它每步重新計算到玫瑰的路線，不保證一定過關。只要本局開過自動，之後的分數就不再更新最佳紀錄，即使中途關閉也一樣。重置或再玩一局可恢復正常計分。

## 測試與開發

規則和繪圖分開。蛇每步從 380 毫秒開始，每朵玫瑰縮短 12 毫秒，最快 115 毫秒；可進入同一步將離開的尾端。起始佔三格，最高分為 **118**。

在 Node.js 22 或以上執行，不需要 npm 安裝：

```sh
node --test
node build-pages.js
```

測試涵蓋遊戲規則、三角扇面積與片數、指標座標、正逆向運動學和程序幾何。打包目錄 `_site` 必須尚未存在；若已用過，先把舊目錄移開。

可在 Python 虛擬環境中執行瀏覽器測試：

```sh
python -m pip install "playwright>=1.45,<2"
python -m playwright install chromium
python tests/browser_smoke.py --pages
python tests/browser_smoke.py
```

已有 Chromium 時可加 `--chromium /path/to/chromium`。前一個測試用實際專案子路徑開啟打包結果，走桌機、手機、遊戲得分與續玩、視角、WebGL 中斷、兩個實驗及 Canvas 備援；後一個保護原有本機 WebGL。測試只用本機伺服器，遊玩不需要這些套件。

- 實驗核心：[幾何與運動學](labs/shared/model.mjs)、[WebGL／Canvas 繪圖](labs/shared/stage.mjs)。
- 期末作品：[遊戲規則](game.js)、[控制與畫面切換](play.js)、[程序式 WebGL](renderer/)。
- 原始本機版保留 [WebGL.js](WebGL.js)、[cuon-matrix.js](cuon-matrix.js) 作者標註與 [webgl-utils.js](webgl-utils.js) 聲明。舊狐狸檔案標有 PixelMannen，但模型、材質與天空盒的來源或再發布條件未完整確認，不收進展示包。

回報問題時請提供瀏覽器、顯示模式與重現步驟。修改規則請附回歸測試；修改實驗請用桌機及觸控尺寸操作一次。公開版使用實例繪製星尾，尾巴變長不需增加繪圖呼叫數，不代表已量測實體裝置的 FPS。

### GitHub Pages

[工作流程](.github/workflows/pages.yml)只接受手動執行。前往 **Actions → Computer Graphics Pages → Run workflow**，選擇 `main`，先不要勾選 **publish**，即可測試與打包。[打包清單](build-pages.js)不含作業文件、備份、測試、舊模型／貼圖或第三方 3D 輔助程式。

Pages 的 **Source** 設為 **GitHub Actions**，部署使用 `github-pages` 環境且限於 `main`。核對打包結果後才勾選 **publish**。網站根路徑開啟期末遊戲，作品集入口在 `labs/`。
