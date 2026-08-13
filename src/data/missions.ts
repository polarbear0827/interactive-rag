import type { MissionId } from '../types'

export interface MissionDefinition {
  id: MissionId
  shortLabel: string
  title: string
  instruction: string
  action: string
  technicalTitle: string
  technicalBody: string[]
}

export const missions: MissionDefinition[] = [
  {
    id: 1,
    shortLabel: '切塊',
    title: '文件來源、Chunking 與 Overlap',
    instruction: '從可信文件開始，逐幕比較大小、切法與重疊。',
    action: '建立 Chunks',
    technicalTitle: 'Chunking：先決定檢索的最小單位',
    technicalBody: [
      'Chunking 把長文件拆成可獨立檢索的最小單位。太小會失去主詞或前後條件；適中能獨立回答；太大則把多個主題混成同一個向量。',
      '固定 token 切塊速度快但可能切斷句子；依標題、段落或語意切塊較完整，卻仰賴文件結構與解析品質。',
      'Overlap 會把上一塊尾端重複放進下一塊，降低關鍵句卡在邊界的風險；代價是索引量、嵌入成本與重複命中都會增加。',
    ],
  },
  {
    id: 2,
    shortLabel: '向量',
    title: 'Tokenization 與 Embedding',
    instruction: '先分清 Token ID，再理解高維語意座標。',
    action: '把文字轉成向量',
    technicalTitle: 'Embedding：把語意編碼成高維數字',
    technicalBody: [
      'Tokenization 只把文字切成模型可讀的 Token ID；Embedding 才會把整段語意編成高維向量。兩者不是同一件事。',
      '同一個向量空間裡，語意越接近的文字方向越一致，即使關鍵字不同也可能靠近；共享關鍵字卻意思不同的文字不一定靠近。',
      '離線建庫時，文件使用 Retrieval-document／title／text 形式的 prompt；線上提問使用 Retrieval-query prompt，讓文件與問題被放進相容的檢索空間。',
      'EmbeddingGemma 產生 768 維正規化向量；本教學也比較 Matryoshka 截取並重新正規化後的 256 與 128 維。維度較少更省空間與計算，但可能失去細節。',
      '畫面上的 2D 座標是 UMAP 投影，只用來建立直覺；真正檢索仍在 128、256 或 768 維中計算。',
    ],
  },
  {
    id: 3,
    shortLabel: '查詢',
    title: '向量索引、提問與相似度',
    instruction: '接起離線建庫與線上查詢，理解同一個向量空間。',
    action: '完成查詢流程',
    technicalTitle: 'Vector Index 與 Query Embedding',
    technicalBody: [
      'Retrieval 的流程是：輸入問題 → 建立 Query Embedding → 搜尋向量索引 → 計算相關性 → 回傳 Top-K Chunks。它只找資料，不生成答案。',
      'Query 與文件必須使用相容的 Embedding 模型與檢索 prompt，否則兩組向量不在可比較的空間。',
      'Cosine Similarity 比較兩個向量的方向，範圍為 -1 到 1。向量正規化後，內積就是 cosine 分數；它衡量語意方向，不是字數。',
      'Top-K 決定回傳排名最前面的 K 個鄰居。K 太小可能漏掉互補證據，K 太大則把看似相關或無關內容送進 Context。',
    ],
  },
  {
    id: 4,
    shortLabel: '檢索',
    title: 'Top-K 檢索：R = Retrieval',
    instruction: '調整 K，觀察召回率、雜訊與成本如何互相拉扯。',
    action: '儲存 Top-K',
    technicalTitle: 'Retrieval：從相似度排名取回證據',
    technicalBody: [
      'Retrieval 的流程是：輸入問題 → 建立 Query Embedding → 搜尋向量索引 → 計算相關性 → 回傳 Top-K Chunks。它只找資料，不生成答案。',
      'Cosine Similarity 比較兩個向量的方向，範圍為 -1 到 1。向量正規化後，內積就是 cosine 分數；它衡量語意方向，不是字數。',
      'Top-K 決定回傳排名最前面的 K 個鄰居。K 太小可能漏掉互補證據，K 太大則把看似相關或無關內容送進 Context。實務上可從 3–8 開始，再用真實問題評估。',
    ],
  },
  {
    id: 5,
    shortLabel: '增強',
    title: '組合回答資料：A = Augmentation',
    instruction: '把問題、證據、來源與規則組成 Model Context。',
    action: '儲存 Context',
    technicalTitle: 'Augmentation：把搜尋結果變成回答依據',
    technicalBody: [
      '檢索結果不會自動成為答案。Context 通常同時包含原始問題、Top-K 片段、來源資訊，以及「只依資料回答、資料不足就說明」等回答規則。',
      'Context Window 有上限；證據放得越多，留給問題與答案的空間越少。相關性、順序、重複內容與雜訊都會影響模型實際使用哪些資訊。',
      '正式系統常在這一步加入 metadata filter、reranker、去重、裁切、來源標記與權限檢查。這些資料只支援當次回答，不會改寫模型權重。',
    ],
  },
  {
    id: 6,
    shortLabel: '生成',
    title: '生成回答：G = Generation',
    instruction: '比較三種 Context 如何改變回答、引用與幻覺。',
    action: '完成 RAG',
    technicalTitle: 'Generation：根據 Context 組織答案',
    technicalBody: [
      'LLM 會理解問題、資料與回答限制，再依 Context 組織自然語言；若來源不足，理想行為是明說「資料不足」，而不是靠語氣補完。',
      'RAG 能降低知識截止、內部資料缺口與無來源回答，但不保證答案必然正確。有引用也不等於引用正確，仍要確認陳述能被對應 Chunk 直接支持。',
      '這一關使用預製教學回覆，不會在瀏覽器執行 LLM，目的是讓無 Context、錯誤 Context 與良好 Context 的差異可以穩定重現。',
      '延伸到正式系統時，還需評估雲端／地端、資料權限與法規；Advanced RAG 可加入 Query Rewrite、Hybrid Search、Rerank 與去重，不一定要更換 LLM。',
    ],
  },
]

export function getMission(id: number) {
  return missions.find((mission) => mission.id === id) ?? missions[0]
}
