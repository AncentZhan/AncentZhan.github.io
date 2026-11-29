# Yongan (Ancent) Zhan — personal site

Data Cosmos：深色粒子宇宙＋視差捲動的個人簡介網站。Astro 7、GSAP（ScrollTrigger、SplitText）、Lenis、Three.js，部署到 GitHub Pages。

## 內容從哪來

`src/data/profile.*.json` **不要手改**。它們由私有 repo 的 `site/export_site.py` 稽核後產生（擋數字、未確認事實、個資、缺譯）。
要改內容：改私有 repo 的主版 Dashboard 或 `site/` 底下的檔案 → 重新匯出 → 回來建置。

介面字串（按鈕、段落標題）在 `src/i18n/ui.ts`。

## 開發

```powershell
npm install
npm run dev               # http://localhost:4321
npm run build             # → dist/
npm run check:privacy     # 掃 dist/：電話、明文 Email、身分資訊（CI 也會跑，沒過不部署）
npm run preview
```

照片：放 `public/photo.webp`（建議 800×1000）就會取代 AZ 徽章。

## 結構

| 路徑 | 作用 |
|---|---|
| `src/components/` | Hero（繁中版主標題是中文名）、About、Journey（詞雲星系）、Capabilities（雷達＋工具箱）、Featured（疊放卡片）、Credentials、Contact |
| `src/scripts/galaxy.ts` | 歷程詞雲星系：越早越靠近核心、緩慢公轉漂浮；點擊 → 飛到眼前展開細節（←／→ 切換、Esc 回去）；字框重疊時自動上下避讓 |
| `src/scripts/main.ts` | Lenis ↔ ScrollTrigger、視差（`data-speed`）、浮入（`data-reveal`／`data-stagger`）、動效開關、Email |
| `src/scripts/cosmos.ts` | Three.js 粒子：四組形狀由 `uMorph` 在 GPU 插值；段落用 `data-morph`／`data-dim` 指定；雷達對齊頁面上的 SVG |
| `src/styles/global.css` | 全部樣式與色彩變數 |
| `.github/workflows/deploy.yml` | push 到 `main` → 建置 → 個資掃描 → 部署 |

## 動效與無障礙

- 系統開了「減少動態效果」或按了頂列的動效開關：不載入粒子與平滑捲動，內容全部直接顯示
- 觸控裝置用原生捲動（不啟用 Lenis）；手機的粒子數約為桌機的四分之一
- 文字不做視差位移；粒子只在文字後面，且各段形狀避開文字（星雲偏右、地形壓底、雷達對齊 SVG、光環繞住聯絡區塊），字有深色光暈
- 頂列固定在頂端，不隨捲動隱藏
- 分頁不可見時粒子停止繪製

## 部署（第一次）

網址：https://ancentzhan.github.io（repo `AncentZhan/AncentZhan.github.io`，設定在 `astro.config.mjs`）

1. GitHub 建公開 repo `AncentZhan.github.io`（不要勾選建立 README）
2. （網址已設定好）
3. repo Settings → Pages → Source 選 **GitHub Actions**
4. `git init -b main`、`git add -A`、`git commit`、`git remote add origin https://github.com/AncentZhan/AncentZhan.github.io.git`、`git push -u origin main`
