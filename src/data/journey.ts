import type { MissionId } from '../types'

export type JourneyPhase = 'indexing' | 'query'

export interface JourneyScene {
  id: number
  missionId: MissionId
  phase: JourneyPhase
  shortLabel: string
  title: string
  subtitle: string
  focus: string
  rag?: 'R' | 'A' | 'G'
}

export const journeyScenes: JourneyScene[] = [
  {
    id: 1,
    missionId: 1,
    phase: 'indexing',
    shortLabel: '文件',
    title: '知識來源：企業自有文件',
    subtitle: 'RAG 不改動模型權重，而是先把可信文件整理成可以搜尋的外部記憶。',
    focus: '先確認來源完整、正確而且有版本；資料品質就是回答品質的上限。',
  },
  {
    id: 2,
    missionId: 1,
    phase: 'indexing',
    shortLabel: 'Chunking',
    title: '把整份文件拆成較小的資料片段',
    subtitle: '搜尋的不是整本手冊，而是一段能獨立回答問題的 Chunk。',
    focus: 'Chunk 是檢索的最小單位；切點會直接決定之後找得到什麼。',
  },
  {
    id: 3,
    missionId: 1,
    phase: 'indexing',
    shortLabel: 'Chunk Size',
    title: '太小、剛好、太大，會差在哪裡？',
    subtitle: '用同一份文件比較三種大小，觀察每一塊能否自己說清楚。',
    focus: '太小容易缺主詞與條件；太大容易混入其他主題與雜訊。',
  },
  {
    id: 4,
    missionId: 1,
    phase: 'indexing',
    shortLabel: '策略與 Overlap',
    title: '怎麼切，以及為什麼要重疊？',
    subtitle: '拖動 Chunk Size 與 Overlap，完整看見每張卡片與橘色重疊內容。',
    focus: 'Overlap 保護邊界語意，但過多會增加成本、重複命中與 Context 雜訊。',
  },
  {
    id: 5,
    missionId: 2,
    phase: 'indexing',
    shortLabel: 'Tokenization',
    title: '文字轉成模型看得懂的 Token ID',
    subtitle: 'Token 是模型輸入、Chunk 大小、Context Window 與成本的共同計量單位。',
    focus: 'Token ID 是文字的編號，不是語意座標；Embedding 才負責表達意思。',
  },
  {
    id: 6,
    missionId: 2,
    phase: 'indexing',
    shortLabel: 'Embedding',
    title: '把文字轉成具有語意的向量',
    subtitle: '每個 Chunk 會變成一串高維數字；意思接近的文字在向量空間也較接近。',
    focus: '向量不是摘要，而是可用距離比較的語意座標。',
  },
  {
    id: 7,
    missionId: 3,
    phase: 'indexing',
    shortLabel: '向量資料庫',
    title: '保存 Chunk、向量與來源 Metadata',
    subtitle: '離線建庫只做一次；文件更新時，只需重建受影響的 Chunk 與向量。',
    focus: '向量資料庫保存的不只是數字，還要能回到原文、來源、權限與版本。',
  },
  {
    id: 8,
    missionId: 3,
    phase: 'query',
    shortLabel: '提問',
    title: '使用者提出企業內部問題',
    subtitle: '直接問通用 LLM 可能不知道；RAG 會先查企業文件，再回答。',
    focus: 'RAG 的目的不是讓模型背下文件，而是回答前取得這次需要的證據。',
  },
  {
    id: 9,
    missionId: 3,
    phase: 'query',
    shortLabel: '問題向量化',
    title: '問題也要用同一顆 Embedding 模型',
    subtitle: 'Query 與文件必須遵守相同語意規則，才能放在同一個向量空間比較。',
    focus: '只換 Query 的 Embedding 模型卻不重建索引，檢索品質會無聲地壞掉。',
  },
  {
    id: 10,
    missionId: 3,
    phase: 'query',
    shortLabel: '相似度',
    title: '計算相似度，找出語意最近的 Chunk',
    subtitle: 'Cosine Similarity 比較向量方向；分數越高，語意通常越接近。',
    focus: '畫面的 2D 投影只幫助觀察；真正排序仍使用 128／256／768 維向量。',
  },
  {
    id: 11,
    missionId: 4,
    phase: 'query',
    shortLabel: 'Top-K 檢索',
    title: 'Top-K 檢索：R = Retrieval',
    subtitle: '從排名中取前 K 個 Chunk；K 太小會漏證據，太大會帶入雜訊。',
    focus: 'Retrieval 只負責找資料，還沒有生成答案；常見起點可先試 K = 3–8。',
    rag: 'R',
  },
  {
    id: 12,
    missionId: 5,
    phase: 'query',
    shortLabel: '組合 Context',
    title: '組合回答資料：A = Augmentation',
    subtitle: '把問題、Top-K 片段、來源與回答規則組成這一次的 Model Context。',
    focus: 'Augmentation 是把資料放進 Prompt，不是重新訓練或改寫模型權重。',
    rag: 'A',
  },
  {
    id: 13,
    missionId: 6,
    phase: 'query',
    shortLabel: '生成回答',
    title: '生成可核對的回答：G = Generation',
    subtitle: 'LLM 閱讀 Context 後組織答案、附上來源；資料不足時應明確說不知道。',
    focus: 'RAG 能降低幻覺但不保證零錯誤；引用必須真的支持回答中的陳述。',
    rag: 'G',
  },
]

export function getJourneyScenes(missionId: MissionId) {
  return journeyScenes.filter((scene) => scene.missionId === missionId)
}
