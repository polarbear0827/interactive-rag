# 可互動式 RAG 教學遊戲

「未來知識圖書館」是一個部署於 GitHub Pages 的純前端 RAG 教學遊戲。學員可在三個主題中操作 Chunking、Embedding、Retrieval、Augmentation、Generation 與綜合除錯；Embedding、cosine similarity 與 Top-K 都以預先產生的真實向量在瀏覽器即時計算，Generation 則明確標示為預製教學模擬。

## 本機啟動

需求：Node.js 22 以上。

```bash
npm ci
npm run dev
```

開發站預設位於 `http://localhost:5173`。完整驗證：

```bash
npm run check
```

這會依序執行 Vitest 單元測試、資料索引驗證、TypeScript build 與 Vite production build。

## 架構

- React 19、TypeScript、Vite、Hash Router。
- `public/data/manifest.json` 只包含三個主題的摘要；選定主題後才載入對應的 `theme.json` 與 `vectors.bin`。
- 向量以 little-endian Float32 儲存。瀏覽器用 `Float32Array` 執行精確線性 cosine search。
- 768 維向量可截取為 256／128 維並重新正規化，用來呈現 EmbeddingGemma 的 Matryoshka 維度取捨。
- UMAP 2D 座標只用於視覺投影；實際檢索始終使用所選高維向量。
- 進度以 `ProgressV1` 儲存於 `localStorage`，不含帳號、個資、分析事件或成績。

主要目錄：

```text
src/                    教學 UI、向量搜尋與進度狀態
scripts/corpora/        三個版本化來源語料
scripts/build_themes.py 離線 EmbeddingGemma／UMAP 建置工具
public/data/            瀏覽器使用的主題包與 Float32 索引
tests/                  chunk、向量、預算、進度與匯出測試
.github/workflows/      GitHub Pages 建置與部署
```

## 重新產生向量資料

預設工具使用 Sentence Transformers 載入 `google/embeddinggemma-300m`。先在 Hugging Face 接受 Gemma 使用條款，並只在本機環境設定 `HF_TOKEN`；模型不會下載到瀏覽器或進入 GitHub Actions。

```bash
npm run data:build
npm run data:validate
```

若希望使用無 Hugging Face token 的本機 Ollama 發行版（目前 repository 內附的靜態資料包即由此等價模型產生）：

```bash
ollama pull embeddinggemma
ollama serve
npm run data:build:ollama
```

建置工具會：

1. 依 128／256／512 tokens 與 0／20% overlap 建立所有 Chunk preset。
2. 文件使用 `title: … | text: …` 並交由 `encode_document` 加上 Retrieval-document prompt；查詢由 `encode_query` 加上 Retrieval-query prompt。
3. 產生正規化 768 維向量、固定 seed 的 UMAP 2D 投影與 query 預期排名。
4. 驗證 offset、向量維度、空內容、Top-3 人工相關文件與 Float32 輸出。

若改用 Hugging Face 的 `google/embeddinggemma-300m`，需先接受 Gemma 使用條款；token 只應存在本機環境，不可寫入語料、網站、Git 或 GitHub Actions。產生後的靜態向量不包含 token。

## GitHub Pages

推送至 `main` 後，`Deploy GitHub Pages` workflow 會執行 `npm ci`、`npm run check`，再以官方 Pages action 發布 `dist/`。Vite 的相對 `base` 搭配 Hash Router，支援 repository 子路徑與重新整理。

在 GitHub repository 的 **Settings → Pages → Build and deployment** 選擇 **GitHub Actions** 即可。

## 教學資料與授權註記

- 植物艙與員工手冊為原創合成教學內容，文件 metadata 標示 CC BY 4.0。
- 台灣旅行主題保存每份文件的來源網址、授權說明與 `accessedAt` 快照日期；內容為教學目的的節錄改寫。
- 旅遊班次、票價、開放狀態等會變動，主題內容只供 RAG 教學，不應視為即時旅遊建議。
- EmbeddingGemma 模型與權重受其原始授權條款約束，本 repository 不包含模型權重。

## 隱私與教學邊界

所有檢索都在瀏覽器完成。網站不呼叫外部 AI API、不收集分析資料，也不接受任意文件或 query。自由實驗室只在任一主題六關都完成核心互動後解鎖；學習摘要可匯出為不含個資的 Markdown。
