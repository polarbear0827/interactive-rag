import { useEffect } from 'react'
import type { ThemePack, WorkstationId } from '../types'
import { CloseIcon } from './Icons'

const details: Record<WorkstationId, { title: string; points: string[] }> = {
  1: { title: '資料品質是回答上限', points: ['先處理正確性、版本、解析、權限與個資。', 'RAG 能接上模型知識斷點與內部資料，但不能修復錯誤來源。'] },
  2: { title: 'Chunk 是檢索單位', points: ['文件不會整份送進搜尋；每個 Chunk 各自 Embedding。', '切點決定一段證據能否獨立回答問題。'] },
  3: { title: 'Chunk Size 是取捨', points: ['太小容易失去主詞與條件；太大會混入別的主題。', '沒有通用最佳值，應用真實問題做 retrieval evaluation。'] },
  4: { title: '策略與 Overlap', points: ['固定長度容易實作；結構／語意切分較能保留段落。', 'Overlap 保護邊界，但過高會重複命中並擠壓 Context。'] },
  5: { title: 'Token 不等於語意', points: ['Tokenizer 將文字映射成離散 Token ID。', '相同 Token ID 只代表相同詞彙單位，語意位置要等 Embedding。'] },
  6: { title: 'Embedding 是高維語意座標', points: ['本資料使用 EmbeddingGemma 768D，並以 Matryoshka 截短到 256D／128D後重新正規化。', 'UMAP 2D 只觀察群聚，不能用畫面距離代替 cosine 排名。'] },
  7: { title: '索引不只是向量', points: ['每筆需保存 Chunk、向量、原文來源、版本與權限 metadata。', '教學站用精確線性搜尋；正式系統常用 HNSW／IVF 等 ANN 索引與 metadata filter。'] },
  8: { title: '提問時還沒有答案', points: ['RAG 的線上管線從 Query 開始，先取證再回答。', '直接問 LLM 容易遇到幻覺、知識截止與看不到內部資料。'] },
  9: { title: 'Query 與文件必須相容', points: ['兩邊使用同一 Embedding 模型、同一維度，但可使用 query/document 專用 prompt。', '只更換 Query 模型而不重建索引，分數仍存在，語意卻已不可比較。'] },
  10: { title: 'Cosine Similarity', points: ['比較兩向量方向：越接近 1 通常越相似。', '這一站的節點距離直接由真實分數映射，所以排名第一一定最近。'] },
  11: { title: 'R = Retrieval', points: ['Top-K 只決定取回前幾段，尚未產生回答。', 'K 太小可能漏證據；K 太大增加雜訊、成本與 Context 壓力。'] },
  12: { title: 'A = Augmentation', points: ['把 Query、Top-K 證據、來源與回答規則組成一次 Model Context。', '去重、排序、token budget 與權限檢查都在這裡完成，不會改動模型權重。'] },
  13: { title: 'G = Generation', points: ['回答只應使用實際 Context，引用也必須真的支持陳述。', 'RAG 降低但不消除幻覺；資料不足時，正確行為是說不知道。'] },
}

export function FactoryTechnicalDrawer({
  open,
  onClose,
  station,
  pack,
}: {
  open: boolean
  onClose: () => void
  station: WorkstationId
  pack: ThemePack
}) {
  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [onClose, open])
  const item = details[station]
  return (
    <>
      <button className={`drawer-backdrop${open ? ' is-open' : ''}`} onClick={onClose} aria-label="關閉技術透視" tabIndex={open ? 0 : -1} />
      <aside className={`factory-drawer${open ? ' is-open' : ''}`} aria-hidden={!open} aria-label="技術透視">
        <header><span>工作站 {station} · 技術透視</span><button onClick={onClose} aria-label="關閉"><CloseIcon /></button></header>
        <div>
          <h2>{item.title}</h2>
          <ul>{item.points.map((point) => <li key={point}>{point}</li>)}</ul>
          <section><span>目前資料</span><strong>{pack.embeddingIndex.model}</strong><p>{pack.embeddingIndex.dimensions} 維 · {pack.embeddingIndex.vectorCount} 筆 Float32 向量 · 瀏覽器精確線性 cosine search</p></section>
          {station === 13 && (
            <section className="drawer-extension">
              <span>完成後延伸</span>
              <h3>Naive → Advanced RAG</h3>
              <p>可加入 Query rewriting、Hybrid Search、metadata filter、Reranker、去重與評估集。敏感內部資料應評估地端部署、權限隔離與法規；公開資料才適合直接使用一般雲端方案。</p>
            </section>
          )}
        </div>
      </aside>
    </>
  )
}
