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
    title: '親手把長文件切成可搜尋的片段',
    instruction: '拖動兩支滑桿，立刻看見切點與重疊內容。',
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
    title: '讓電腦看懂「意思有多近」',
    instruction: '依序看文字變數字，再比較語意距離；每次只改變一件事。',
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
    shortLabel: '檢索',
    title: '問題如何找到最相關的證據？',
    instruction: '拖動 Top-K 截止線，看證據如何被召回、也看雜訊如何混入。',
    action: '送進 Context',
    technicalTitle: 'Retrieval：把問題與文件放進同一個空間',
    technicalBody: [
      'Retrieval 的流程是：輸入問題 → 建立 Query Embedding → 搜尋向量索引 → 計算相關性 → 回傳 Top-K Chunks。它只找資料，不生成答案。',
      'Query 與文件必須使用相容的 Embedding 模型與檢索 prompt，否則兩組向量不在可比較的空間。',
      'Cosine Similarity 比較兩個向量的方向，範圍為 -1 到 1。向量正規化後，內積就是 cosine 分數；它衡量語意方向，不是字數。',
      'Top-K 決定回傳排名最前面的 K 個鄰居。K 太小可能漏掉互補證據，K 太大則把看似相關或無關內容送進 Context。',
    ],
  },
  {
    id: 4,
    shortLabel: '增強',
    title: '把證據組成模型讀得懂的 Context',
    instruction: '加入或移除片段，讓問題、證據、來源與回答規則都裝進預算。',
    action: '組成 Context',
    technicalTitle: 'Augmentation：把搜尋結果變成回答依據',
    technicalBody: [
      '檢索結果不會自動成為答案。Context 通常同時包含原始問題、Top-K 片段、來源資訊，以及「只依資料回答、資料不足就說明」等回答規則。',
      'Context Window 有上限；證據放得越多，留給問題與答案的空間越少。相關性、順序、重複內容與雜訊都會影響模型實際使用哪些資訊。',
      '正式系統常在這一步加入 metadata filter、reranker、去重、裁切、來源標記與權限檢查。',
    ],
  },
  {
    id: 5,
    shortLabel: '生成',
    title: '讓回答有依據，也知道何時不能回答',
    instruction: '切換三種 Context，直接比對答案、引用與幻覺。',
    action: '比較回答',
    technicalTitle: 'Generation：根據 Context 組織答案',
    technicalBody: [
      'LLM 會理解問題、資料與回答限制，再依 Context 組織自然語言；若來源不足，理想行為是明說「資料不足」，而不是靠語氣補完。',
      'RAG 能降低知識截止、內部資料缺口與無來源回答，但不保證答案必然正確。有引用也不等於引用正確，仍要確認陳述能被對應 Chunk 直接支持。',
      '這一關使用預製教學回覆，不會在瀏覽器執行 LLM，目的是讓三種 Context 的差異可以穩定重現。',
    ],
  },
  {
    id: 6,
    shortLabel: '全景',
    title: '知道何時用 RAG，也知道如何升級',
    instruction: '走過三張決策圖：為什麼用、資料放哪裡、何時升級 Advanced RAG。',
    action: '完成全景',
    technicalTitle: 'RAG 全景：場景、部署與進階檢索',
    technicalBody: [
      'RAG 不需要重新訓練模型，而是把檢索到的知識注入 Prompt。它適合需要最新資訊、內部資料、可追溯來源、搜尋範圍限制或共享知識庫的場景。',
      '資料匯入前要確認來源完整性與解析品質：影片可能需要逐字稿、動態網頁與圖片可能解析不全、沒有穩定網址的內容需要快照與版本。',
      '公開資料常適合雲端；員工薪資、客戶個資、醫療紀錄與未公開研發文件可能涉及契約、法規或競業風險，應優先評估地端與權限控管。',
      'Naive RAG 適合文件少、問題明確、結構單純的場景。Advanced RAG 會在搜尋前改寫問題或混合關鍵字與語意搜尋，搜尋後再 rerank、去重與保留真正支持答案的資訊；不一定要更換 LLM。',
    ],
  },
]

export function getMission(id: number) {
  return missions.find((mission) => mission.id === id) ?? missions[0]
}
