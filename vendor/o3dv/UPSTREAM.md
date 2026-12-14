# Online 3D Viewer 原始碼

- 來源：https://github.com/kovacsv/Online3DViewer
- 版本：0.19.0 開發版
- Commit：`d025663dcdd101527e87971d9ae2cf16f02949b4`
- 授權：MIT，見 `LICENSE.md`

## 本專案對原始碼的修改

### `source/website/website.js`

- 強制使用深色主題，背景色改為 `#100d18`
- 載入模型後依 `VIEWER_CONFIG.upAxis` 設定上下軸（本專案使用 Y 軸）
- 支援 `VIEWER_CONFIG.initialView` 設定初始鏡頭的仰角與方位角
- 支援 `VIEWER_CONFIG.fitScale`，讓模型在畫面中占比更大
- 支援 `VIEWER_CONFIG.sectionEnabled`、`sectionMode` 與 `sectionDepth`，依面的方向移除天花板或地板
- 用 `onBeforeCompile` 注入 shader：只丟棄水平面（`abs(normal.y) >= 0.65`），牆面不動
- 天花板模式：移除高於「地板保留高度」的所有水平面，低的天花板也會消失
- 地板模式：移除低於指定高度的水平面
- 用 1% / 99% 百分位計算穩健 bounding box，並自動找出地板高度
- 剖面會依相機位置自動判斷：相機進入房間 bounding box 內部時自動暫停
- 量測射線會跳過被移除的水平面，避免標記附著在看不見的面
- 剖面狀態改變時發出 `o3dv-section-state` 事件，讓頁面更新按鈕、模式和深度
- 提供 `ToggleSectionCut`、`SetSectionMode`、`SetSectionDepth`、`GetSectionState` 給頁面控制
- 左鍵點擊模型不再選取或顯示藍色高亮
- 工具列精簡：只保留重設視角、透視/正交、測量
- 測量按鈕在手機、平板也顯示（原版在 800px 以下會隱藏）
- 模型載入完成後發出 `o3dv-model-loaded` 事件

### `source/website/settings.js`

- 預設導航模式改為 `FreeOrbit`，可以自由轉到地板下方

### `source/engine/viewer/viewer.js`

- 新增 `SetBeforeRenderCallback`，在每次繪製前更新動態剖面
- 新增 `SetMeshIntersectionFilter`，讓量測可以跳過透明面

### `source/engine/viewer/viewermodel.js`

- `GetMeshIntersectionUnderMouse` 支援 intersection filter

### `source/website/measuretool.js`

- 量測標記改為琥珀色小點，兩點之間加上琥珀色粗線
- 量測面板改為中文標籤
- 新增 m / cm / mm 單位切換，並記住上次選擇
- 面板改成奶油色便條紙樣式，搭配網站的床邊主題

### `source/website/index.js`

- 將 Website 實體掛到 `window.O3DV_WEBSITE`，讓頁面可以呼叫剖面切換

### `source/website/css/website.css`

- 新增量測面板的樣式

### `source/website/css/themes.css`

- 深色主題的顏色改為深夜藍紫、黃銅與暖琥珀色系

其餘檔案與上游一致。
