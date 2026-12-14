# 睡前故事

睡前故事主題的 3D 模型檢視器，用 [Online 3D Viewer](https://github.com/kovacsv/Online3DViewer)（MIT）建置。

- 電腦、平板、手機瀏覽
- 滑鼠或觸控旋轉、縮放、平移
- 兩個模型切換
- 剖面：依面方向移除天花板或地板（只處理水平面，牆面不動），深度可調
- 預設自由旋轉，可以轉到地板下方查看
- 放大進入模型內部時，剖面會自動暫停
- 兩點距離、平行面距離、面夾角量測
- 量測單位切換：公尺（m）、公分（cm）、公釐（mm）
- 透視視角 / 正交視角
- 標準畫質與高畫質切換
- 床邊小夜燈主題：彎月、星點、暖黃檯燈與書本，奶油色便條量測面板

## 視覺主題

標題是直書的奶油色書籤「睡前故事」，背景是深夜藍紫，右下角是剖面面板，左下角有一盞小夜燈、幾本書和木質桌面，右上角是彎月與星點。模型本身、量測線和介面操作都沒有改變。

主題樣式集中在 `assets/theme.css`，要調整顏色、字體、星點或場景裝飾都改這個檔案；3D 檢視器的深色變數在 `vendor/o3dv/source/website/css/themes.css`，改完要執行 `npm run build:viewer`。

## 目錄結構

```
index.html              網站首頁
o3dv/                   建置後的 Online 3D Viewer（JS、CSS、字型）
assets/                 環境貼圖、Logo、favicon
i18n/zh.js              繁體中文介面字串
models/1/               模型 1 的 GLB（含內嵌貼圖）
models/2/               模型 2 的 GLB
vendor/o3dv/            Online 3D Viewer 原始碼（固定版本，供重建）
tools/                  建置與測試腳本
model/1/、model/2/      原始 OBJ、MTL、PNG（不進 Git，只留本機）
serve.mjs               區網測試伺服器
```

## 本機執行

需要 Node.js 18 以上。

```powershell
npm install
npm run serve
```

終端機會印出：

```
Computer: http://localhost:8080/
Phone / tablet: http://192.168.x.x:8080/  (Wi-Fi 名稱)
Tailscale: http://100.x.x.x:8080/
```

手機或平板連到同一個 Wi-Fi，打開印出的區網網址即可。如果有使用 Tailscale，也可以直接用 Tailscale 的 `100.x.x.x:8080` 網址。

第一次啟動時，Windows 防火牆會詢問是否允許 Node.js，請選「允許」並勾選「私人網路」。如果手機連不上，可能是分享器開啟了 AP 隔離，或防毒軟體阻擋。

要停止伺服器：

```powershell
npm run stop
```

如果 8080 已經被其他程式佔用，可以換一個 port：

```powershell
$env:PORT=8090; npm run serve
```

## 模型快取

本機伺服器使用 ETag / Last-Modified：

- 第一次載入模型會完整下載
- 之後切換回同一個模型，瀏覽器只會收到 304，不會重新下載
- 模型 2 會在首頁 prefetch，切換過去會比較快
- 模型重新轉檔後，mtime 和大小會改變，下一次切換會自動下載新版本

GitHub Pages 本身也會快取靜態檔案。如果覺得第一次載入很慢，通常是 Tailscale 當下的網路速度；在同一個 Wi-Fi 下開區網網址會快很多。

## 模型

原始檔放在 `model/1/` 和 `model/2/`，`model/` 已加入 `.gitignore`，不會上傳到 GitHub。

網站實際使用的是：

| 模型 | 檔案 | 大小 | 說明 |
|---|---|---|---|
| 模型 1 | `models/1/model-1024.glb` | 約 7.4 MB | 手機、平板（標準畫質） |
| 模型 1 | `models/1/model-2048.glb` | 約 9.9 MB | 電腦（高畫質） |
| 模型 2 | `models/2/model.glb` | 約 2.2 MB | 原始檔沒有貼圖，使用材質顏色 |

模型 1 的貼圖是從原始 4096 PNG 轉成 JPEG 後內嵌在 GLB，幾何、17 個材質都保留。

要重新轉換模型：

```powershell
npm run build:model -- 1
npm run build:model -- 2
```

只寫 `npm run build:model` 等於轉換模型 1。

如果原始模型沒有 `Material_*_diffuseColor.png` 貼圖，轉檔腳本會自動改用 MTL 的材質顏色，不需要另外處理。

## 模型切換

頁面右上角有「模型 1 / 模型 2」下拉選單，切換時會直接載入另一個 GLB，不需要重新整理頁面。

網址也可以指定模型：

- `?m=1`：模型 1
- `?m=2`：模型 2

要新增第三個模型：

1. 把原始檔放進 `model/3/`
2. 執行 `npm run build:model -- 3`
3. 在 `index.html` 的 `MODELS` 加上第 3 個項目
4. 在下拉選單加上 `<option value="3">模型 3</option>`

## 剖面

- 只處理**水平面**，牆面不會被切
- 切天花板：所有高於「地板保留高度」的水平面（天花板、屋頂、上層地板、桌面）都會透明，**不管高度**，所以低的天花板也會消失
- 切地板：所有低於指定高度的水平面透明
- 深度滑桿範圍 0-50%，預設 10%
  - 深度是「分界高度」（從地板往上算）
  - 天花板模式：移除分界高度以上的水平面
  - 地板模式：移除分界高度以下的水平面
- 切掉的水平面不會擋住視線
- 放大進入模型內部時，剖面會自動暫停，按鈕會顯示「室內暫停」；離開模型內部後自動恢復
- 點擊模型不會再選取或出現藍色標記
- 模型 1 預設開啟，模型 2 預設關閉

切換方式和深度在右下角面板，會記住上次的選擇。

## 重建 Viewer

```powershell
npm run build:viewer
```

會用 `vendor/o3dv/source` 重新產生 `o3dv/` 裡的檔案。

## 畫質切換

頁面左下角有「高畫質 / 標準畫質」切換，也可以用網址參數：

- `?hd=1`：強制高畫質（2048 貼圖）
- `?hd=0`：強制標準畫質（1024 貼圖）

預設規則：電腦且螢幕寬度 1024 以上用高畫質，觸控裝置用標準畫質。手機切到高畫質會下載約 9.9 MB，且顯示記憶體用量較高，如果閃退請切回標準畫質。

模型 2 沒有分畫質，切換到模型 2 時左下角的畫質連結會自動隱藏。

## 量測

1. 點工具列的「測量」（尺規圖示）
2. 在模型上點第一個點
3. 再點第二個點

面板會顯示：

- 兩點距離
- 平行面距離（兩個面平行時才顯示）
- 面夾角
- 單位切換（m / cm / mm）

量測是對網格表面取點，不是 CAD 的頂點吸附，精度大約是模型本身的精度。

- 標記是琥珀色小點，兩點之間會有一條琥珀色粗線
- 剖面開啟時，切掉的部分不會被量測，標記會自動避開

## 模型方向與視角

兩個模型都是 Y 軸朝上（`index.html` 的 `VIEWER_CONFIG.upAxis` 設為 `Y`），預設鏡頭是從上方 55 度看，方便看到房間內部。

如果之後換成其他方向的模型，可以修改 `upAxis` 為 `Z`，或調整 `initialView` 的 `elevation`、`azimuth`。

相機預設是**自由旋轉（FreeOrbit）**，可以自由轉到地板下方，不會卡在上下極點。工具列的「重設視角」可以回到初始視角。

## 部署到 GitHub Pages

先在本機確認沒問題，再建立 repo。

1. 建立一個 public repo（private repo 需要 GitHub Pro 才能使用 Pages）
2. 在本資料夾執行：

```powershell
git init -b main
git add .
git commit -m "Add 3D viewer"
git remote add origin https://github.com/你的帳號/你的-repo.git
git push -u origin main
```

3. 到 GitHub repo 的 Settings → Pages
4. Source 選「Deploy from a branch」，Branch 選 `main`、資料夾選 `/ (root)`，按 Save
5. 等 1-2 分鐘，網址會是：

```
https://你的帳號.github.io/你的-repo/
```

`.nojekyll` 已經放在根目錄，避免 GitHub Pages 用 Jekyll 處理。

注意：public repo 代表任何人都能下載 `models/` 裡的模型。

## 授權

Online 3D Viewer 使用 MIT 授權，原始授權文件在 `vendor/o3dv/LICENSE.md`。頁面左下角也有標註。

模型本身的著作權屬於模型所有者。
