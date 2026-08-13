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
    title: '把文件切成可檢索的書頁',
    instruction: '調整 Chunk 大小與重疊，觀察一段知識如何被保留或切斷。',
    action: '建立 Chunks',
    technicalTitle: 'Chunking：先決定檢索的最小單位',
    technicalBody: [
      'Chunk 太小，語意容易被截斷；Chunk 太大，單一向量會混合過多主題。',
      'Overlap 會重複保留邊界文字，提高上下文完整性，但也增加索引量與重複結果。',
    ],
  },
  {
    id: 2,
    shortLabel: '向量',
    title: '看見文字在向量空間的位置',
    instruction: '切換 Embedding 維度，觀察保留資訊量如何影響語意鄰居。',
    action: '投影向量',
    technicalTitle: 'Embedding：把語意編碼成高維數字',
    technicalBody: [
      'EmbeddingGemma 產生 768 維正規化向量；本教學也比較截取並重新正規化後的 256 與 128 維。',
      '畫面上的 2D 座標是 UMAP 投影，只用來建立直覺；真正檢索仍在 128、256 或 768 維中計算。',
    ],
  },
  {
    id: 3,
    shortLabel: '檢索',
    title: '找出最接近問題的書頁',
    instruction: '調整 Top-K，觀察檢索範圍如何改變。',
    action: '執行檢索',
    technicalTitle: 'Retrieval：依相似度找出最近鄰居',
    technicalBody: [
      'Cosine Similarity 比較兩個向量的方向。向量都正規化後，內積就是 cosine 分數。',
      'Top-K 決定回傳幾個鄰居。K 太小可能漏掉證據，K 太大則會把雜訊送進 Context。',
    ],
  },
  {
    id: 4,
    shortLabel: '增強',
    title: '在有限預算內組成 Context',
    instruction: '選擇要交給模型的書頁，觀察相關性、雜訊與 Token 預算。',
    action: '組成 Context',
    technicalTitle: 'Augmentation：把檢索結果放進提示',
    technicalBody: [
      '檢索到的內容不會自動成為答案；它們要先被排序、裁切，再組成模型可讀的 Context。',
      '正式系統也常加入 metadata filter、reranker、去重與來源標記。',
    ],
  },
  {
    id: 5,
    shortLabel: '生成',
    title: '比較 Context 如何改變回答',
    instruction: '切換三種 Context 情境，辨認有根據的回答與幻覺。',
    action: '比較回答',
    technicalTitle: 'Generation：答案品質取決於可用證據',
    technicalBody: [
      '這一關使用預製教學回覆，不會在瀏覽器執行 LLM；目的是穩定比較輸入 Context 的影響。',
      '有引用不等於引用正確，仍要確認陳述能否被對應的 Chunk 直接支持。',
    ],
  },
  {
    id: 6,
    shortLabel: '除錯',
    title: '修復一條失準的 RAG 管線',
    instruction: '從症狀回推錯誤環節，觀察修正前後的資料流。',
    action: '套用修復',
    technicalTitle: 'RAG Debugging：錯答不一定是模型的錯',
    technicalBody: [
      '錯答可能來自切塊、Embedding prompt、Retrieval、Context 組裝或 Generation 任一環節。',
      '先記錄每個階段的輸入輸出，再以可重現查詢逐段定位，比只調 LLM prompt 更有效。',
    ],
  },
]

export function getMission(id: number) {
  return missions.find((mission) => mission.id === id) ?? missions[0]
}
