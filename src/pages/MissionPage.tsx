import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ActionBar, SegmentedControl } from '../components/ActionBar'
import { AppHeader } from '../components/AppHeader'
import { CheckIcon, DocumentIcon, InfoIcon } from '../components/Icons'
import { ErrorScreen, LoadingScreen } from '../components/LoadingScreen'
import { TechnicalDrawer } from '../components/TechnicalDrawer'
import { getMission } from '../data/missions'
import { useProgress } from '../hooks/useProgress'
import { useTheme } from '../hooks/useTheme'
import { splitIntoChunkSegments } from '../lib/chunk'
import { estimateContextTokens, getVector, searchChunks } from '../lib/vector'
import type {
  EmbeddingDimension,
  LoadedTheme,
  MissionId,
  SearchResult,
  ThemeChunk,
} from '../types'

const TOKEN_BUDGET = 900
type Overlap = 0 | 10 | 20 | 30 | 40

interface StageProps {
  theme: LoadedTheme
  onComplete: (observation: string, parameters?: Record<string, unknown>) => void
  saved?: {
    presetId: string
    dimension: EmbeddingDimension
    topK: number
    contextChunkIds: string[]
    generationMode: 'no-context' | 'noisy' | 'grounded'
  }
}

function RangeField({
  label,
  value,
  min,
  max,
  step,
  suffix,
  ticks,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  suffix: string
  ticks: number[]
  onChange: (value: number) => void
}) {
  return (
    <label className="lesson-range">
      <span><strong>{label}</strong><output>{value}{suffix}</output></span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <span className="range-ticks" aria-hidden="true">
        {ticks.map((tick) => <i key={tick}>{tick}{suffix === '%' ? '%' : ''}</i>)}
      </span>
    </label>
  )
}

function ChunkStage({ theme, onComplete, saved }: StageProps) {
  const stored = theme.pack.presets.find((preset) => preset.id === saved?.presetId)
  const [size, setSize] = useState<128 | 256 | 512>(stored?.size ?? 256)
  const [overlap, setOverlap] = useState<Overlap>((stored?.overlap as Overlap | undefined) ?? 20)
  const document = theme.pack.documents[0]
  const documentText = document.paragraphs.join(' ')
  const chunks = useMemo(
    () => splitIntoChunkSegments(documentText, size, overlap),
    [documentText, overlap, size],
  )
  const presetId = `s${size}-o${overlap}`
  const sizeLesson = size === 128
    ? '切得精準，但單塊較容易少前後文'
    : size === 256
      ? '資訊完整度與檢索精準度較平衡'
      : '單塊資訊多，也更容易混入其他主題'

  return (
    <>
      <div className="single-stage chunk-stage-v2">
        <div className="chunk-legend-row">
          <span><i className="legend-swatch is-overlap" />橘色＝上一塊重複保留（Overlap）</span>
          <span><DocumentIcon width="16" />原始文件約 {splitIntoChunkSegments(documentText, 128, 0).length * 128} tokens</span>
        </div>
        <article className="long-document" aria-label={`原始文件：${document.title}`}>
          <header><DocumentIcon /><div><strong>{document.title}</strong><span>{document.category} · 長文件</span></div></header>
          <div className="long-document-body">
            {document.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
          </div>
        </article>
        <div className="chunk-flow" aria-live="polite">
          {chunks.map((chunk, index) => (
            <article className={`chunk-card-v2 tone-${index % 5}`} key={`${size}-${overlap}-${index}`}>
              <header><b>{index + 1}</b><strong>Chunk {index + 1}</strong><span>{chunk.tokenCount} tokens</span></header>
              <p>
                {chunk.overlapText && <mark>{chunk.overlapText}</mark>}
                {chunk.uniqueText}
              </p>
              {index > 0 && overlap > 0 && <small>↳ 保留上一塊末尾 {chunk.overlapCount} tokens</small>}
            </article>
          ))}
        </div>
        <div className="lesson-metrics chunk-metrics">
          <span><strong>{chunks.length}</strong> 個 Chunks</span>
          <span><strong>{overlap}%</strong> 邊界保留</span>
          <span className="metric-explanation">{sizeLesson}</span>
        </div>
      </div>
      <ActionBar
        actionLabel="建立這組 Chunks"
        onAction={() => onComplete(
          `${size} tokens、${overlap}% overlap 產生 ${chunks.length} 個片段；${sizeLesson}。`,
          { presetId },
        )}
      >
        <RangeField
          label="Chunk 大小"
          value={size}
          min={128}
          max={512}
          step={128}
          suffix=" tokens"
          ticks={[128, 256, 512]}
          onChange={(value) => setSize(value <= 128 ? 128 : value <= 256 ? 256 : 512)}
        />
        <RangeField
          label="Overlap"
          value={overlap}
          min={0}
          max={40}
          step={10}
          suffix="%"
          ticks={[0, 10, 20, 30, 40]}
          onChange={(value) => setOverlap(value as Overlap)}
        />
      </ActionBar>
    </>
  )
}

function uniqueCandidates(results: SearchResult[], relevantIds: string[]): SearchResult[] {
  const related = results.find((item) => relevantIds.includes(item.chunk.documentId)) ?? results[0]
  const keywordTrap = results.find((item) => item.chunk.id !== related.chunk.id && !relevantIds.includes(item.chunk.documentId) && item.score < related.score) ?? results.find((item) => item.chunk.id !== related.chunk.id) ?? results[1]
  const unrelated = [...results].reverse().find((item) => item.chunk.id !== related.chunk.id && item.chunk.id !== keywordTrap.chunk.id) ?? results[2]
  return [related, keywordTrap, unrelated].filter(Boolean)
}

function EmbeddingStage({ theme, onComplete, saved }: StageProps) {
  const [dimension, setDimension] = useState<EmbeddingDimension>(saved?.dimension ?? 768)
  const [phase, setPhase] = useState<0 | 1 | 2>(0)
  const [showMap, setShowMap] = useState(false)
  const presetId = saved?.presetId ?? 's256-o20'
  const query = theme.pack.queries[0]
  const ranked = useMemo(
    () => searchChunks(theme, query, presetId, dimension, 6),
    [dimension, presetId, query, theme],
  )
  const candidates = useMemo(
    () => uniqueCandidates(ranked, query.relevantDocumentIds),
    [query.relevantDocumentIds, ranked],
  )
  const [selectedId, setSelectedId] = useState(candidates[0]?.chunk.id)
  const selected = candidates.find((item) => item.chunk.id === selectedId) ?? candidates[0]
  const sample = getVector(theme.vectors, selected.chunk.vectorOffset, dimension)
  const information = dimension === 768 ? 100 : dimension === 256 ? 78 : 61
  const phaseLabel = phase === 0 ? '把文字轉成向量' : phase === 1 ? '比較語意距離' : '記錄這次觀察'

  const act = () => {
    if (phase === 0) return setPhase(1)
    if (phase === 1) return setPhase(2)
    onComplete(
      `${dimension} 維保留約 ${information}% 的教學資訊量；語意相近不等於關鍵字相同。`,
      { dimension },
    )
  }

  return (
    <>
      <div className={`single-stage embedding-stage-v2 phase-${phase}`}>
        <div className="embedding-journey" aria-label="文字轉為向量並比較距離">
          <section className="embedding-stop text-stop">
            <header><b>1</b><div><strong>文字</strong><span>原始語句</span></div></header>
            <article className="query-card-v2"><span>Query</span><strong>{query.text}</strong></article>
            <div className="candidate-stack">
              {candidates.map((result, index) => {
                const doc = theme.pack.documents.find((item) => item.id === result.chunk.documentId)
                return (
                  <button
                    key={result.chunk.id}
                    className={selected.chunk.id === result.chunk.id ? 'is-selected' : ''}
                    onClick={() => setSelectedId(result.chunk.id)}
                  >
                    <i>{index === 0 ? '語意相近' : index === 1 ? '看似相關' : '對照組'}</i>
                    <span>{result.chunk.text}</span>
                    <small>{doc?.title}</small>
                  </button>
                )
              })}
            </div>
          </section>

          <section className={`embedding-stop vector-stop ${phase >= 1 ? 'is-active' : ''}`}>
            <header><b>2</b><div><strong>Embedding</strong><span>每段文字 → 一個高維向量</span></div><em>不是 Token ID</em></header>
            <div className="vector-tunnel" aria-hidden="true"><i /><i /><i /></div>
            <div className="number-stream">
              {Array.from(sample.slice(0, 12)).map((value, index) => (
                <code key={index} style={{ opacity: phase >= 1 ? 1 : 0.12 }}>{value.toFixed(3)}</code>
              ))}
              <span>… 共 {dimension} 維</span>
            </div>
            <div className="matryoshka-visual" aria-label={`目前保留 ${dimension} 維`}>
              <i className="layer-768">768D</i>
              <i className={`layer-256 ${dimension >= 256 ? 'is-kept' : ''}`}>256D</i>
              <i className={`layer-128 ${dimension >= 128 ? 'is-kept' : ''}`}>128D</i>
            </div>
            <p>維度越少 → 更快、更省空間，也可能失去細節</p>
          </section>

          <section className={`embedding-stop distance-stop ${phase >= 2 ? 'is-active' : ''}`}>
            <header><b>3</b><div><strong>語意距離</strong><span>Cosine：越靠右越相近</span></div></header>
            <div className="cosine-axis"><span>−1 相反</span><span>0 無關</span><span>1 相近</span></div>
            <div className="similarity-list">
              {candidates.map((result, index) => {
                const normalized = Math.max(4, Math.min(100, (result.score + 1) * 50))
                return (
                  <button key={result.chunk.id} onClick={() => setSelectedId(result.chunk.id)}>
                    <b>{index + 1}</b>
                    <span><i style={{ width: phase >= 2 ? `${normalized}%` : '4%' }} /></span>
                    <strong>{phase >= 2 ? result.score.toFixed(3) : '—'}</strong>
                  </button>
                )
              })}
            </div>
            <p>方向越一致，語意通常越接近</p>
          </section>
        </div>

        <div className="embedding-detail">
          {showMap ? (
            <div className="mini-map" aria-label="2D UMAP 投影">
              {candidates.map((result, index) => (
                <i
                  key={result.chunk.id}
                  className={result.chunk.id === selected.chunk.id ? 'is-selected' : ''}
                  style={{ left: `${result.chunk.projection.x * 100}%`, top: `${result.chunk.projection.y * 100}%` }}
                >{index + 1}</i>
              ))}
            </div>
          ) : (
            <>
              <span><strong>目前選取</strong>{selected.chunk.text}</span>
              <span><strong>來源</strong>{theme.pack.documents.find((item) => item.id === selected.chunk.documentId)?.title}</span>
              <span className="vector-preview"><strong>向量預覽</strong>[{Array.from(sample.slice(0, 6)).map((value) => value.toFixed(4)).join(', ')}, …]</span>
            </>
          )}
          <button onClick={() => setShowMap((value) => !value)}>{showMap ? '返回向量預覽' : '查看 2D 地圖'}</button>
          <small>2D 只用來觀察；檢索仍算 {dimension} 維向量</small>
        </div>
      </div>
      <ActionBar actionLabel={phaseLabel} onAction={act}>
        <SegmentedControl
          label="保留向量維度"
          value={dimension}
          options={[128, 256, 768].map((value) => ({ value: value as EmbeddingDimension, label: `${value}D` }))}
          onChange={(value) => { setDimension(value); setPhase(1) }}
        />
        <div className="dimension-effect">
          <span><strong>保留資訊量</strong><output>{information}%</output></span>
          <i><b style={{ width: `${information}%` }} /></i>
          <small>同模型產生的向量才可直接比較</small>
        </div>
      </ActionBar>
    </>
  )
}

function resultLabel(result: SearchResult, relevantIds: string[]) {
  if (relevantIds.includes(result.chunk.documentId)) return { text: '相關', tone: 'relevant' }
  if (result.score > 0.45) return { text: '看似相關', tone: 'maybe' }
  return { text: '雜訊', tone: 'noise' }
}

function RetrievalStage({ theme, onComplete, saved }: StageProps) {
  const [topK, setTopK] = useState(saved?.topK ?? 3)
  const presetId = saved?.presetId ?? 's256-o20'
  const dimension = saved?.dimension ?? 768
  const query = theme.pack.queries[0]
  const results = useMemo(
    () => searchChunks(theme, query, presetId, dimension, 6),
    [dimension, presetId, query, theme],
  )
  const [selectedId, setSelectedId] = useState(results[0]?.chunk.id)
  const selected = results.find((item) => item.chunk.id === selectedId) ?? results[0]
  const selectedResults = results.slice(0, topK)
  const relevantCount = selectedResults.filter((item) => query.relevantDocumentIds.includes(item.chunk.documentId)).length
  const noiseCount = topK - relevantCount

  return (
    <>
      <div className="single-stage retrieval-stage-v2">
        <div className="retrieval-flow-rail" aria-label="Retrieval 四個步驟">
          <div><b>1</b><span><strong>輸入問題</strong><small>建立 Query</small></span></div><i>→</i>
          <div><b>2</b><span><strong>同一個 Embedding 模型</strong><small>Query 與文件才可比較</small></span><em>🔒</em></div><i>→</i>
          <div><b>3</b><span><strong>Cosine Similarity</strong><small>比方向，不比字數</small></span></div><i>→</i>
          <div><b>4</b><span><strong>Top-K 截止線</strong><small>取排名前 K 段</small></span></div>
        </div>
        <div className="retrieval-board">
          <aside className="retrieval-query-card">
            <span>Query</span><strong>{query.text}</strong>
            <div className="query-embedding"><i>Q</i><code>[0.08, −0.03, …]</code></div>
            <small>{dimension}D · Retrieval-query</small>
          </aside>
          <section className="ranking-panel">
            <header><div><strong>Cosine 排名</strong><span>−1</span><span>0</span><span>1</span></div><em>Top-{topK}</em></header>
            <div className="ranking-list">
              {results.map((result, index) => {
                const document = theme.pack.documents.find((item) => item.id === result.chunk.documentId)
                const label = resultLabel(result, query.relevantDocumentIds)
                const active = index < topK
                const width = Math.max(4, Math.min(100, (result.score + 1) * 50))
                return (
                  <button
                    key={result.chunk.id}
                    className={`${active ? 'is-retrieved' : ''} ${selected.chunk.id === result.chunk.id ? 'is-selected' : ''}`}
                    onClick={() => setSelectedId(result.chunk.id)}
                  >
                    <b>{index + 1}</b>
                    <span className="rank-copy"><strong>{document?.title}</strong><small>{document?.category}</small></span>
                    <span className="score-track"><i style={{ width: `${width}%` }} /></span>
                    <output>{result.score.toFixed(3)}</output>
                    <em className={`tone-${label.tone}`}>{label.text}</em>
                  </button>
                )
              })}
              <div className="topk-line" style={{ top: `${topK * 16.666}%` }}><span>Top-{topK} 截止</span></div>
            </div>
          </section>
          <aside className="retrieved-tray">
            <header><strong>送入 Context</strong><span>{topK} 段</span></header>
            {selectedResults.map((result) => (
              <div key={result.chunk.id}><b>{result.rank}</b><span>{theme.pack.documents.find((item) => item.id === result.chunk.documentId)?.title}</span><output>{result.score.toFixed(2)}</output></div>
            ))}
          </aside>
        </div>
        <div className="retrieval-detail">
          <span><DocumentIcon /><strong>{theme.pack.documents.find((item) => item.id === selected.chunk.documentId)?.title}</strong><small>{selected.chunk.id}</small></span>
          <p>{selected.chunk.text}</p>
        </div>
        <div className="lesson-metrics retrieval-metrics">
          <span><strong>{topK}</strong> 段召回</span><span><strong>{relevantCount}</strong> 段支持答案</span><span className={noiseCount ? 'has-noise' : ''}><strong>{noiseCount}</strong> 段可能是雜訊</span>
        </div>
      </div>
      <ActionBar
        actionLabel={`把 Top-${topK} 送進 Context`}
        onAction={() => onComplete(
          `Top-${topK} 召回 ${relevantCount} 個相關片段與 ${noiseCount} 個可能雜訊；Retrieval 只找資料，還沒有生成答案。`,
          { topK },
        )}
      >
        <RangeField label="Top-K" value={topK} min={1} max={6} step={1} suffix="" ticks={[1, 2, 3, 4, 5, 6]} onChange={setTopK} />
        <div className="retrieval-rule"><strong>K 太小會漏資料</strong><span>← 平衡 →</span><strong>K 太大會帶入雜訊</strong></div>
      </ActionBar>
    </>
  )
}

function ContextStage({ theme, onComplete, saved }: StageProps) {
  const query = theme.pack.queries[0]
  const presetId = saved?.presetId ?? 's256-o20'
  const candidates = useMemo(
    () => searchChunks(theme, query, presetId, saved?.dimension ?? 768, 6),
    [presetId, query, saved?.dimension, theme],
  )
  const [selected, setSelected] = useState<string[]>(
    saved?.contextChunkIds.length ? saved.contextChunkIds : candidates.slice(0, 3).map((item) => item.chunk.id),
  )
  const selectedResults = selected.map((id) => candidates.find((item) => item.chunk.id === id)).filter(Boolean) as SearchResult[]
  const selectedChunks = selectedResults.map((item) => item.chunk)
  const tokenCount = estimateContextTokens(selectedChunks) + 76
  const toggle = (chunk: ThemeChunk) => {
    setSelected((current) => current.includes(chunk.id)
      ? current.filter((id) => id !== chunk.id)
      : [...current, chunk.id])
  }
  const move = (id: string, delta: number) => {
    setSelected((current) => {
      const from = current.indexOf(id)
      const to = Math.max(0, Math.min(current.length - 1, from + delta))
      const next = [...current]
      next.splice(from, 1)
      next.splice(to, 0, id)
      return next
    })
  }

  return (
    <>
      <div className="single-stage context-stage-v2">
        <div className="context-builder">
          <section className="evidence-pool">
            <header><b>1</b><div><strong>Top-K 檢索片段</strong><span>點擊加入或移除</span></div></header>
            <div>
              {candidates.map((result) => {
                const active = selected.includes(result.chunk.id)
                const document = theme.pack.documents.find((item) => item.id === result.chunk.documentId)
                return (
                  <button key={result.chunk.id} className={active ? 'is-selected' : ''} onClick={() => toggle(result.chunk)}>
                    <i>{active && <CheckIcon width="13" />}</i><span><strong>{document?.title}</strong><small>{result.chunk.text}</small></span><output>{result.score.toFixed(2)}</output>
                  </button>
                )
              })}
            </div>
          </section>
          <div className="context-arrow">→<small>排序、去重、保留來源</small></div>
          <section className="model-context-card">
            <header><b>2</b><div><strong>Model Context</strong><span>{tokenCount} / {TOKEN_BUDGET} tokens</span></div></header>
            <div className="prompt-section"><span>問題</span><p>{query.text}</p></div>
            <div className="prompt-section evidence-section"><span>參考資料（順序可調）</span>
              {selectedResults.map((result, index) => (
                <article key={result.chunk.id}>
                  <b>{index + 1}</b><p>{result.chunk.text}</p>
                  <div><button onClick={() => move(result.chunk.id, -1)} disabled={index === 0} aria-label="向前移動">↑</button><button onClick={() => move(result.chunk.id, 1)} disabled={index === selectedResults.length - 1} aria-label="向後移動">↓</button></div>
                </article>
              ))}
            </div>
            <div className="prompt-section compact"><span>來源</span><p>{selectedResults.map((item) => theme.pack.documents.find((document) => document.id === item.chunk.documentId)?.title).join('、') || '尚未選擇'}</p></div>
            <div className="prompt-section compact rule"><span>回答規則</span><p>只依資料回答 · 保留來源 · 不足時說明</p></div>
          </section>
        </div>
        <div className="context-budget" aria-label="Context token 預算">
          <span><i style={{ width: `${Math.min(100, tokenCount / TOKEN_BUDGET * 100)}%` }} /></span>
          <strong className={tokenCount > TOKEN_BUDGET ? 'is-over' : ''}>{tokenCount > TOKEN_BUDGET ? '超出預算：請移除片段' : `剩餘 ${TOKEN_BUDGET - tokenCount} tokens 可留給回答`}</strong>
        </div>
      </div>
      <ActionBar
        actionLabel="組成 Context"
        actionDisabled={!selected.length || tokenCount > TOKEN_BUDGET}
        onAction={() => {
          const relevant = selectedChunks.filter((chunk) => query.relevantDocumentIds.includes(chunk.documentId)).length
          onComplete(`${selected.length} 個片段連同問題、來源與回答規則組成 Context；使用 ${tokenCount} tokens，其中 ${relevant} 段支持答案。`, { contextChunkIds: selected })
        }}
      >
        <div className="context-rule-strip"><strong>Context 不只是搜尋結果</strong><span>問題＋證據＋來源＋回答規則</span></div>
      </ActionBar>
    </>
  )
}

function GenerationStage({ theme, onComplete, saved }: StageProps) {
  const query = theme.pack.queries[0]
  const [mode, setMode] = useState<'no-context' | 'noisy' | 'grounded'>(saved?.generationMode ?? 'grounded')
  const response = mode === 'no-context' ? query.generation.noContext : mode === 'noisy' ? query.generation.noisyContext : query.generation.grounded
  const citations = theme.pack.chunks.filter((chunk) => query.generation.citationChunkIds.includes(chunk.id))
  const lessons = {
    'no-context': { label: '只能猜', tone: 'warning', context: '只有問題，沒有外部證據', quality: '流暢不代表正確；也無法追溯來源。' },
    noisy: { label: '證據錯', tone: 'danger', context: '放入看似相關、實際無關的片段', quality: '模型可能照著錯誤 Context 自信回答。' },
    grounded: { label: '有根據', tone: 'success', context: '問題＋相關片段＋來源＋回答規則', quality: '答案可引用、可核對；來源不足時應明說。' },
  } as const
  const lesson = lessons[mode]

  return (
    <>
      <div className="single-stage generation-stage-v2">
        <div className="simulation-label"><InfoIcon width="16" />預製教學模擬：瀏覽器沒有執行 LLM</div>
        <div className="generation-flow"><span><b>Model Context</b><small>{lesson.context}</small></span><i>→</i><span className="llm-node"><b>LLM</b><small>理解限制並組織語言</small></span><i>→</i><span><b>答案＋引用</b><small>仍需核對證據</small></span></div>
        <div className="generation-compare">
          <aside>
            <span>你的問題</span><strong>{query.text}</strong>
            <div className={`context-signal tone-${lesson.tone}`}><b>{lesson.label}</b><p>{lesson.context}</p></div>
            <small>RAG 是把資料放進 Prompt，不是重新訓練模型。</small>
          </aside>
          <article className={`answer-card-v2 tone-${lesson.tone}`}>
            <header><span>模型回答</span><em>{lesson.label}</em></header>
            <p>{response}</p>
            {mode === 'grounded' && <div className="citation-row">{citations.map((chunk) => <button key={chunk.id}>來源 · {theme.pack.documents.find((item) => item.id === chunk.documentId)?.title}</button>)}</div>}
            <footer><CheckIcon width="18" /><span>{lesson.quality}</span></footer>
          </article>
        </div>
        <div className="generation-lessons"><span>降低幻覺</span><span>補上知識截止後資料</span><span>能引用內部與最新來源</span><strong>但不保證答案必然正確</strong></div>
      </div>
      <ActionBar
        actionLabel="記錄這次比較"
        onAction={() => onComplete(mode === 'grounded' ? '良好 Context 讓回答可引用與核對；來源不足仍應明說。' : '這個情境證明：回答流暢不代表有根據。', { generationMode: mode })}
      >
        <SegmentedControl
          label="切換 Context 情境"
          value={mode}
          options={[{ value: 'no-context', label: '無 Context' }, { value: 'noisy', label: '錯誤 Context' }, { value: 'grounded', label: '良好 Context' }]}
          onChange={setMode}
        />
      </ActionBar>
    </>
  )
}

function PanoramaStage({ onComplete }: StageProps) {
  const [chapter, setChapter] = useState<0 | 1 | 2>(0)
  const [advanced, setAdvanced] = useState(false)
  const actionLabel = chapter === 0 ? '判斷資料放哪裡' : chapter === 1 ? '比較 Naive / Advanced' : '完成 RAG 全景'
  const act = () => {
    if (chapter === 0) return setChapter(1)
    if (chapter === 1) return setChapter(2)
    onComplete('已掌握 RAG 適用場景、資料匯入與部署風險，以及 Naive 到 Advanced RAG 的升級路徑。')
  }
  const reasons = [
    ['幻覺／偏差', '用可核對資料降低亂猜'], ['知識截止', '更新知識庫，不必重訓'], ['內部資料', '接入模型沒看過的內容'],
    ['需要來源', '回答能回到原文驗證'], ['限制範圍', '只搜尋核准的知識'], ['共享知識', '一次建庫，多人重複使用'],
  ]
  const cloudRows = [
    ['新聞、食譜、已發表論文', '雲端', '公開內容'], ['公司合約、員工薪資', '地端', '商業機密'],
    ['客戶個資、醫療紀錄', '地端', '法規與隱私'], ['未公開研發文件', '地端', '競業風險'],
  ]
  const pipeline = advanced
    ? ['問題', '改寫／補關鍵字', '混合搜尋', 'Rerank／去重', 'Context', '回答']
    : ['問題', '搜尋知識庫', 'Top-K Chunks', 'Context', '回答']

  return (
    <>
      <div className="single-stage panorama-stage">
        <nav className="panorama-tabs" aria-label="RAG 全景三章">
          {['為什麼用 RAG', '資料與部署', 'Naive → Advanced'].map((label, index) => <span className={chapter === index ? 'is-current' : chapter > index ? 'is-done' : ''} key={label}><b>{chapter > index ? '✓' : index + 1}</b>{label}</span>)}
        </nav>
        {chapter === 0 && (
          <section className="panorama-chapter why-rag">
            <div className="rag-formula"><strong>R</strong><span>Retrieve 找資料</span><i>→</i><strong>A</strong><span>Augment 組 Context</span><i>→</i><strong>G</strong><span>Generate 生答案</span></div>
            <div className="knowledge-build"><b>離線建立知識庫</b><span>完整文件</span><i>→</i><span>Chunking</span><i>→</i><span>Embedding</span><i>→</i><span>向量索引</span></div>
            <h2>不是讓模型背更多，而是回答前先查可靠資料</h2>
            <div className="reason-grid">{reasons.map(([problem, effect]) => <article key={problem}><span>{problem}</span><i>→</i><strong>{effect}</strong></article>)}</div>
            <p>Prompt Engineering 改善「怎麼問」；RAG 補上「模型原本不知道的資料」，不需要重新訓練。</p>
          </section>
        )}
        {chapter === 1 && (
          <section className="panorama-chapter deployment-chapter">
            <h2>不是所有文件都要地端，但有些絕對不該直接上雲</h2>
            <div className="deployment-table"><header><span>資料情境</span><span>優先選擇</span><span>主要原因</span></header>{cloudRows.map(([data, place, reason]) => <div key={data}><strong>{data}</strong><b className={place === '雲端' ? 'is-cloud' : 'is-local'}>{place}</b><span>{reason}</span></div>)}</div>
            <div className="ingestion-warnings"><strong>匯入前先檢查</strong><span>影片 → 逐字稿</span><span>動態網頁 → 可能抓不全</span><span>圖片 → 可能無法解析</span><span>不穩定網址 → 保存快照日期</span><span>網頁來源 → 人工清理與查核</span></div>
          </section>
        )}
        {chapter === 2 && (
          <section className="panorama-chapter advanced-chapter">
            <div className="advanced-header"><div><h2>{advanced ? 'Advanced RAG' : 'Naive RAG'}</h2><p>{advanced ? '改善搜尋前與搜尋後的資料品質，不一定要換 LLM。' : '導入快，適合文件不多、問題明確、資料結構單純。'}</p></div><button onClick={() => setAdvanced((value) => !value)}>{advanced ? '查看 Naive' : '升級 Advanced'}</button></div>
            <div className={`pipeline-map ${advanced ? 'is-advanced' : ''}`}>{pipeline.map((step, index) => <div key={step}><span>{step}</span>{index < pipeline.length - 1 && <i>→</i>}</div>)}</div>
            {advanced ? <div className="advanced-details"><article><strong>搜尋前優化</strong><span>重新理解或改寫問題</span><span>補充搜尋關鍵詞</span><span>結合關鍵字與語意搜尋</span></article><article><strong>搜尋後優化</strong><span>重新排列資料片段</span><span>移除重複或無關內容</span><span>保留真正支持答案的資訊</span></article></div> : <div className="naive-fit"><span>✓ 文件數量不多</span><span>✓ 問題相對明確</span><span>✓ 一般文件問答</span><strong>注意：答案品質高度依賴第一次檢索</strong></div>}
          </section>
        )}
      </div>
      <ActionBar actionLabel={actionLabel} onAction={act}>
        <div className="panorama-progress"><strong>課堂知識地圖</strong><span>第 {chapter + 1} / 3 張決策圖</span><i><b style={{ width: `${(chapter + 1) / 3 * 100}%` }} /></i></div>
      </ActionBar>
    </>
  )
}

export function MissionPage() {
  const { themeId, missionId } = useParams()
  const id = Number(missionId)
  const { theme, error } = useTheme(themeId)
  const { progress, completeMission } = useProgress()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [feedback, setFeedback] = useState<string>()
  useEffect(() => {
    setDrawerOpen(false)
    setFeedback(undefined)
  }, [themeId, missionId])
  if (!themeId || !Number.isInteger(id) || id < 1 || id > 6) return <Navigate to="/" replace />
  const currentMission = id as MissionId
  const mission = getMission(currentMission)
  if (error) return <ErrorScreen message={error} />
  if (!theme) return <LoadingScreen />
  const saved = progress.themes[themeId]?.parameters
  const experienced = progress.themes[themeId]?.experienced ?? []
  const handleComplete: StageProps['onComplete'] = (observation, parameters) => {
    completeMission(themeId, currentMission, observation, parameters as never)
    setFeedback(observation)
  }
  const stageProps = { theme, onComplete: handleComplete, saved }
  return (
    <div className="mission-page">
      <AppHeader themeId={themeId} currentMission={currentMission} experienced={experienced} onTechnical={() => setDrawerOpen(true)} />
      <main className="mission-main">
        <div className="mission-heading">
          <p className="theme-context">{theme.pack.shortTitle}</p>
          <h1>{mission.title}</h1>
          <p>{mission.instruction}</p>
        </div>
        <div className="mission-workspace">
          {currentMission === 1 && <ChunkStage {...stageProps} />}
          {currentMission === 2 && <EmbeddingStage {...stageProps} />}
          {currentMission === 3 && <RetrievalStage {...stageProps} />}
          {currentMission === 4 && <ContextStage {...stageProps} />}
          {currentMission === 5 && <GenerationStage {...stageProps} />}
          {currentMission === 6 && <PanoramaStage {...stageProps} />}
        </div>
        {feedback && (
          <div className="completion-toast" role="status">
            <CheckIcon />
            <div><strong>已記錄這次觀察</strong><span>{feedback}</span></div>
            {currentMission < 6 ? <Link to={`/theme/${themeId}/mission/${currentMission + 1}`}>下一關</Link> : <Link to={`/theme/${themeId}/lab`}>進入自由實驗室</Link>}
            <button onClick={() => setFeedback(undefined)} aria-label="關閉提示">×</button>
          </div>
        )}
      </main>
      <TechnicalDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} mission={mission} pack={theme.pack} />
    </div>
  )
}
