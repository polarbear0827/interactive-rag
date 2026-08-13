import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ActionBar, SegmentedControl } from '../components/ActionBar'
import { AppHeader } from '../components/AppHeader'
import { CheckIcon, DocumentIcon, InfoIcon } from '../components/Icons'
import { ErrorScreen, LoadingScreen } from '../components/LoadingScreen'
import { TechnicalDrawer } from '../components/TechnicalDrawer'
import { getJourneyScenes, type JourneyScene } from '../data/journey'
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
type GenerationMode = 'no-context' | 'noisy' | 'grounded'

interface StageProps {
  theme: LoadedTheme
  onComplete: (observation: string, parameters?: Record<string, unknown>) => void
  saved?: {
    presetId: string
    dimension: EmbeddingDimension
    topK: number
    contextChunkIds: string[]
    generationMode: GenerationMode
  }
}

function documentFor(theme: LoadedTheme, id: string) {
  return theme.pack.documents.find((item) => item.id === id)
}

function revealScene() {
  window.requestAnimationFrame(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.querySelector('.journey-head')?.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'start',
    })
  })
}

function SceneShell({
  scene,
  scenes,
  current,
  onSelect,
  children,
}: {
  scene: JourneyScene
  scenes: JourneyScene[]
  current: number
  onSelect: (index: number) => void
  children: ReactNode
}) {
  return (
    <div className="journey-shell">
      <header className="journey-head">
        <div className="journey-phase-row">
          <span className={`phase-pill phase-${scene.phase}`}>
            {scene.phase === 'indexing' ? '階段一 · 建立索引（離線、文件更新時）' : '階段二 · 查詢生成（線上、每次提問）'}
          </span>
          <span className="journey-count">{String(scene.id).padStart(2, '0')} / 13</span>
          {scene.rag && <span className={`rag-letter rag-${scene.rag.toLowerCase()}`}>{scene.rag}</span>}
        </div>
        <h1>{scene.title}</h1>
        <p>{scene.subtitle}</p>
        {scenes.length > 1 && (
          <nav className="lesson-step-nav" aria-label="本關教學步驟">
            {scenes.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className={index === current ? 'is-current' : index < current ? 'is-visited' : ''}
                onClick={() => { onSelect(index); revealScene() }}
                aria-current={index === current ? 'step' : undefined}
              >
                <b>{index < current ? '✓' : item.id}</b>
                <span>{item.shortLabel}</span>
              </button>
            ))}
          </nav>
        )}
      </header>
      <section className="journey-stage" key={scene.id}>{children}</section>
      <aside className="scene-focus"><strong>這一幕只看一件事</strong><span>{scene.focus}</span></aside>
    </div>
  )
}

function ActionGuide({
  scene,
  canGoBack,
  onBack,
}: {
  scene: JourneyScene
  canGoBack: boolean
  onBack?: () => void
}) {
  return (
    <div className="journey-action-guide">
      <button type="button" onClick={onBack} disabled={!canGoBack}>← 上一幕</button>
      <span><b>現在要做：</b>{scene.focus}</span>
    </div>
  )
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
    <label className="journey-range">
      <span><strong>{label}</strong><output>{value}{suffix}</output></span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <span className="journey-range-ticks" aria-hidden="true">
        {ticks.map((tick) => <i key={tick}>{tick}{suffix === '%' ? '%' : ''}</i>)}
      </span>
    </label>
  )
}

function FlowArrow({ label }: { label?: string }) {
  return <div className="journey-flow-arrow" aria-hidden="true"><i>→</i>{label && <span>{label}</span>}</div>
}

function SourcesScene({ theme }: { theme: LoadedTheme }) {
  return (
    <div className="source-scene">
      <div className="source-grid">
        {theme.pack.documents.slice(0, 4).map((item, index) => (
          <article key={item.id} style={{ '--delay': `${index * 90}ms` } as CSSProperties}>
            <DocumentIcon width="34" height="34" />
            <strong>{item.title}</strong>
            <span>{item.category}</span>
            <small>內容快照：{item.source.accessedAt}</small>
          </article>
        ))}
      </div>
      <div className="source-quality-line">
        <span>可信文件</span><i>＋</i><span>可追蹤版本</span><i>＋</i><span>完整解析</span><strong>＝ RAG 能回答的上限</strong>
      </div>
      <p className="plain-note">如果來源過期、缺頁或解析錯誤，後面的 Embedding 與 LLM 都不會自動把事實修好。</p>
    </div>
  )
}

function ChunkPrincipleScene({ theme }: { theme: LoadedTheme }) {
  const source = theme.pack.documents[0]
  return (
    <div className="chunk-principle-scene">
      <article className="whole-document-card">
        <DocumentIcon width="38" height="38" />
        <div><span>一份長文件</span><strong>{source.title}</strong><small>{source.paragraphs.length} 個段落 · 多個知識主題混在一起</small></div>
      </article>
      <FlowArrow label="Chunking" />
      <div className="paragraph-chunks">
        {source.paragraphs.slice(0, 4).map((paragraph, index) => (
          <article key={index}>
            <b>{index + 1}</b>
            <div><strong>Chunk {index + 1}</strong><p>{paragraph}</p></div>
          </article>
        ))}
      </div>
      <p className="plain-note">搜尋整份文件像在整本手冊裡猜答案；搜尋 Chunk，才能把真正支持回答的段落取出來。</p>
    </div>
  )
}

function ChunkSizeScene({ theme }: { theme: LoadedTheme }) {
  const text = theme.pack.documents[0].paragraphs.join(' ')
  const comparisons = ([128, 256, 512] as const).map((size) => ({
    size,
    chunk: splitIntoChunkSegments(text, size, 0)[0],
    tone: size === 128 ? 'small' : size === 256 ? 'balanced' : 'large',
    verdict: size === 128
      ? '容易缺少前後條件，單段不一定能獨立回答。'
      : size === 256
        ? '主題與條件較完整，通常是可開始測試的平衡點。'
        : '上下文充足，但可能混入其他主題，降低檢索精準度。',
  }))
  return (
    <div className="chunk-size-scene">
      <div className="size-comparison-list">
        {comparisons.map(({ size, chunk, tone, verdict }) => (
          <article className={`size-card tone-${tone}`} key={size}>
            <header><span>{size} tokens</span><strong>{size === 128 ? '太小？' : size === 256 ? '較平衡' : '太大？'}</strong></header>
            <p>{chunk.text}</p>
            <footer>{verdict}</footer>
          </article>
        ))}
      </div>
      <p className="plain-note">沒有永遠正確的 Chunk Size；要用真實問題檢查「找得到」與「單塊能否說清楚」。</p>
    </div>
  )
}

function ChunkStrategyScene({ theme, size, overlap, setSize, setOverlap }: {
  theme: LoadedTheme
  size: 128 | 256 | 512
  overlap: Overlap
  setSize: (value: 128 | 256 | 512) => void
  setOverlap: (value: Overlap) => void
}) {
  const source = theme.pack.documents[0]
  const text = source.paragraphs.join(' ')
  const chunks = useMemo(() => splitIntoChunkSegments(text, size, overlap), [overlap, size, text])
  return (
    <div className="chunk-strategy-scene">
      <div className="strategy-compare">
        <article><strong>固定長度切分</strong><span>速度快、規則一致</span><small>可能把句子或標題切斷</small></article>
        <article><strong>依標題／段落／語意切分</strong><span>段落較完整、易於理解</span><small>依賴文件結構與解析品質</small></article>
      </div>
      <div className="chunk-control-panel">
        <RangeField label="Chunk Size" value={size} min={128} max={512} step={128} suffix=" tokens" ticks={[128, 256, 512]} onChange={(value) => setSize(value <= 128 ? 128 : value <= 256 ? 256 : 512)} />
        <RangeField label="Overlap" value={overlap} min={0} max={40} step={10} suffix="%" ticks={[0, 10, 20, 30, 40]} onChange={(value) => setOverlap(value as Overlap)} />
        <div className="chunk-live-metrics"><strong>{chunks.length}</strong><span>Chunks</span><strong>{overlap}%</strong><span>邊界保留</span></div>
      </div>
      <div className="overlap-legend"><i />橘色背景＝從上一個 Chunk 重複保留的內容</div>
        <div className="full-chunk-grid" aria-live="polite">
          {chunks.map((chunk, index) => (
          <article key={`${size}-${overlap}-${index}`} data-full-text={chunk.text}>
            <header><b>{index + 1}</b><strong>Chunk {index + 1}</strong><span>{chunk.tokenCount} tokens</span></header>
            <p>{chunk.overlapText && <mark>{chunk.overlapText}</mark>}{chunk.uniqueText}</p>
            {index > 0 && chunk.overlapCount > 0 && <footer>↳ 重複保留上一塊末尾 {chunk.overlapCount} tokens</footer>}
          </article>
        ))}
      </div>
    </div>
  )
}

function ChunkMission({ theme, onComplete, saved }: StageProps) {
  const scenes = getJourneyScenes(1)
  const stored = theme.pack.presets.find((preset) => preset.id === saved?.presetId)
  const [current, setCurrent] = useState(0)
  const [size, setSize] = useState<128 | 256 | 512>(stored?.size ?? 256)
  const [overlap, setOverlap] = useState<Overlap>((stored?.overlap as Overlap | undefined) ?? 20)
  const scene = scenes[current]
  const next = () => {
    if (current < scenes.length - 1) { setCurrent(current + 1); revealScene(); return }
    const count = splitIntoChunkSegments(theme.pack.documents[0].paragraphs.join(' '), size, overlap).length
    onComplete(`${size} tokens、${overlap}% overlap 產生 ${count} 個完整可讀的片段；已比較來源、大小與切分策略。`, { presetId: `s${size}-o${overlap}` })
  }
  return (
    <>
      <SceneShell scene={scene} scenes={scenes} current={current} onSelect={setCurrent}>
        {current === 0 && <SourcesScene theme={theme} />}
        {current === 1 && <ChunkPrincipleScene theme={theme} />}
        {current === 2 && <ChunkSizeScene theme={theme} />}
        {current === 3 && <ChunkStrategyScene theme={theme} size={size} overlap={overlap} setSize={setSize} setOverlap={setOverlap} />}
      </SceneShell>
      <ActionBar actionLabel={current < scenes.length - 1 ? `下一幕：${scenes[current + 1].shortLabel}` : '儲存 Chunk 設定'} onAction={next}>
        <ActionGuide scene={scene} canGoBack={current > 0} onBack={() => { setCurrent(current - 1); revealScene() }} />
      </ActionBar>
    </>
  )
}

function tokenUnits(text: string) {
  return text.match(/[\u3400-\u9fff]|[A-Za-z0-9]+|[^\s]/g) ?? []
}

function TokenizationScene({ theme }: { theme: LoadedTheme }) {
  const sentence = theme.pack.documents[0].paragraphs[0].split('。')[0] + '。'
  const units = tokenUnits(sentence).slice(0, 28)
  return (
    <div className="token-scene">
      <div className="token-input"><span>原始文字</span><strong>{sentence}</strong></div>
      <FlowArrow label="Tokenizer" />
      <div className="token-output" aria-label="Token 與 Token ID 示意">
        {units.map((unit, index) => <span key={`${unit}-${index}`} style={{ '--delay': `${index * 30}ms` } as CSSProperties}><b>{unit}</b><small>{(unit.codePointAt(0) ?? 0) + 1000}</small></span>)}
      </div>
      <div className="token-facts">
        <article><strong>Chunk Size</strong><span>用 Token 數決定切多大</span></article>
        <article><strong>Context Window</strong><span>問題、證據與答案共用上限</span></article>
        <article><strong>成本與速度</strong><span>輸入越多 Token，成本與延遲通常越高</span></article>
      </div>
      <p className="plain-note">畫面用可讀的教學切分示意；正式 Token 數會依模型使用的 Tokenizer 而不同。</p>
    </div>
  )
}

function EmbeddingScene({ theme, dimension, setDimension }: { theme: LoadedTheme; dimension: EmbeddingDimension; setDimension: (value: EmbeddingDimension) => void }) {
  const presetId = 's256-o20'
  const query = theme.pack.queries[0]
  const results = useMemo(() => searchChunks(theme, query, presetId, dimension, 3), [dimension, query, theme])
  const vector = getVector(theme.vectors, results[0].chunk.vectorOffset, dimension)
  const information = dimension === 768 ? 100 : dimension === 256 ? 78 : 61
  return (
    <div className="embedding-concept-scene">
      <div className="embedding-transform">
        <article><span>文字 Chunk</span><strong>{results[0].chunk.text}</strong></article>
        <FlowArrow label="Embedding model" />
        <article className="vector-number-card"><span>{dimension} 維向量</span><code>[{Array.from(vector.slice(0, 10)).map((value) => value.toFixed(3)).join(', ')}, …]</code></article>
      </div>
      <div className="dimension-panel">
        <SegmentedControl label="Matryoshka 向量維度" value={dimension} options={[128, 256, 768].map((value) => ({ value: value as EmbeddingDimension, label: `${value}D` }))} onChange={setDimension} />
        <div><span>教學資訊保留量</span><strong>{information}%</strong><i><b style={{ width: `${information}%` }} /></i></div>
      </div>
      <div className="semantic-neighbor-list">
        {results.map((result) => (
          <article key={result.chunk.id}>
            <span>#{result.rank}</span><div><strong>{documentFor(theme, result.chunk.documentId)?.title}</strong><p>{result.chunk.text}</p></div><output>{result.score.toFixed(3)}</output>
          </article>
        ))}
      </div>
      <p className="plain-note">這裡的相似度是真實高維向量計算；數字越接近 1，方向越一致。語意接近不代表每個字都一樣。</p>
    </div>
  )
}

function EmbeddingMission({ theme, onComplete, saved }: StageProps) {
  const scenes = getJourneyScenes(2)
  const [current, setCurrent] = useState(0)
  const [dimension, setDimension] = useState<EmbeddingDimension>(saved?.dimension ?? 768)
  const scene = scenes[current]
  const next = () => {
    if (current === 0) { setCurrent(1); revealScene(); return }
    onComplete(`已分清 Token ID 與 Embedding；選擇 ${dimension} 維向量並觀察真實語意鄰居。`, { dimension })
  }
  return (
    <>
      <SceneShell scene={scene} scenes={scenes} current={current} onSelect={setCurrent}>
        {current === 0 ? <TokenizationScene theme={theme} /> : <EmbeddingScene theme={theme} dimension={dimension} setDimension={setDimension} />}
      </SceneShell>
      <ActionBar actionLabel={current === 0 ? '下一幕：Embedding' : '儲存向量設定'} onAction={next}>
        <ActionGuide scene={scene} canGoBack={current > 0} onBack={() => { setCurrent(0); revealScene() }} />
      </ActionBar>
    </>
  )
}

function VectorDatabaseScene({ theme, results }: { theme: LoadedTheme; results: SearchResult[] }) {
  return (
    <div className="database-scene">
      <div className="pipeline-row">
        <article><DocumentIcon /><strong>Chunks</strong><span>文字與來源</span></article><FlowArrow />
        <article className="model-node"><strong>Embedding</strong><span>{theme.pack.embeddingIndex.model}</span></article><FlowArrow />
        <article className="database-node"><strong>向量索引</strong><span>{theme.pack.embeddingIndex.vectorCount} × 768 Float32</span></article>
      </div>
      <div className="database-records">
        {results.slice(0, 3).map((result) => (
          <article key={result.chunk.id}>
            <header><strong>{documentFor(theme, result.chunk.documentId)?.title}</strong><span>{result.chunk.id}</span></header>
            <p>{result.chunk.text}</p>
            <footer><span>vector offset {result.chunk.vectorOffset}</span><span>{result.chunk.tokenCount} tokens</span><span>來源 metadata</span></footer>
          </article>
        ))}
      </div>
      <div className="index-update-note"><strong>文件更新</strong><span>重新切受影響段落</span><i>→</i><span>重算那些向量</span><i>→</i><span>更新索引</span><b>不用重訓 LLM</b></div>
    </div>
  )
}

function UserQuestionScene({ theme }: { theme: LoadedTheme }) {
  const query = theme.pack.queries[0]
  return (
    <div className="question-scene">
      <article className="question-bubble"><span>使用者問題</span><strong>{query.text}</strong></article>
      <div className="question-compare">
        <article className="tone-risk"><header>直接問通用 LLM</header><p>{query.generation.noContext}</p><footer>模型可能沒看過企業文件，也沒有來源可以核對。</footer></article>
        <article className="tone-safe"><header>先檢索再回答（RAG）</header><p>{query.generation.grounded}</p><footer>回答所需證據只在這一次被放進 Context，模型權重沒有改變。</footer></article>
      </div>
    </div>
  )
}

function QueryEmbeddingScene({ theme, dimension }: { theme: LoadedTheme; dimension: EmbeddingDimension }) {
  const query = theme.pack.queries[0]
  const queryVector = getVector(theme.vectors, query.vectorOffset, dimension)
  const firstChunk = theme.pack.chunks.find((item) => item.presetId === 's256-o20') ?? theme.pack.chunks[0]
  const documentVector = getVector(theme.vectors, firstChunk.vectorOffset, dimension)
  return (
    <div className="query-embedding-scene">
      <div className="shared-model-banner"><span>文件建庫</span><strong>同一顆 Embedding 模型</strong><span>使用者提問</span></div>
      <div className="prompt-compare">
        <article><span>Retrieval-document</span><p>title: {documentFor(theme, firstChunk.documentId)?.title} | text: {firstChunk.text}</p><code>[{Array.from(documentVector.slice(0, 7)).map((value) => value.toFixed(3)).join(', ')}, …]</code></article>
        <article><span>Retrieval-query</span><p>{query.text}</p><code>[{Array.from(queryVector.slice(0, 7)).map((value) => value.toFixed(3)).join(', ')}, …]</code></article>
      </div>
      <div className="model-warning"><InfoIcon /><div><strong>常見的無聲故障</strong><span>Query 換了新 Embedding 模型，但文件索引沒有重建：兩邊的座標規則不同，分數仍會出現，排名卻失去意義。</span></div></div>
    </div>
  )
}

function SimilarityScene({ theme, results, dimension }: { theme: LoadedTheme; results: SearchResult[]; dimension: EmbeddingDimension }) {
  const [selectedId, setSelectedId] = useState(results[0].chunk.id)
  const selected = results.find((item) => item.chunk.id === selectedId) ?? results[0]
  return (
    <div className="similarity-scene">
      <div className="similarity-layout">
        <div className="projection-map" aria-label="2D UMAP 投影示意">
          <span className="map-query" style={{ left: '50%', top: '50%' }}>Q</span>
          {results.map((result) => (
            <button
              key={result.chunk.id}
              className={result.chunk.id === selected.chunk.id ? 'is-selected' : ''}
              style={{ left: `${Math.max(7, Math.min(93, result.chunk.projection.x * 100))}%`, top: `${Math.max(10, Math.min(90, result.chunk.projection.y * 100))}%` }}
              onClick={() => setSelectedId(result.chunk.id)}
              aria-label={`排名 ${result.rank}，相似度 ${result.score.toFixed(3)}`}
            >{result.rank}</button>
          ))}
          <small>UMAP 2D 投影 · 只供觀察</small>
        </div>
        <div className="similarity-ranking">
          {results.map((result) => (
            <button key={result.chunk.id} className={result.chunk.id === selected.chunk.id ? 'is-selected' : ''} onClick={() => setSelectedId(result.chunk.id)}>
              <b>{result.rank}</b><span><strong>{documentFor(theme, result.chunk.documentId)?.title}</strong><i><em style={{ width: `${Math.max(3, (result.score + 1) * 50)}%` }} /></i></span><output>{result.score.toFixed(3)}</output>
            </button>
          ))}
        </div>
      </div>
      <article className="selected-evidence"><header><DocumentIcon /><strong>{documentFor(theme, selected.chunk.documentId)?.title}</strong><span>以 {dimension} 維計算</span></header><p>{selected.chunk.text}</p></article>
    </div>
  )
}

function QueryMission({ theme, onComplete, saved }: StageProps) {
  const scenes = getJourneyScenes(3)
  const [current, setCurrent] = useState(0)
  const dimension = saved?.dimension ?? 768
  const presetId = saved?.presetId ?? 's256-o20'
  const query = theme.pack.queries[0]
  const results = useMemo(() => searchChunks(theme, query, presetId, dimension, 6), [dimension, presetId, query, theme])
  const scene = scenes[current]
  const next = () => {
    if (current < scenes.length - 1) { setCurrent(current + 1); revealScene(); return }
    onComplete(`已完成離線建庫到線上相似度排序；Query 與文件皆使用 ${dimension} 維相容向量。`)
  }
  return (
    <>
      <SceneShell scene={scene} scenes={scenes} current={current} onSelect={setCurrent}>
        {current === 0 && <VectorDatabaseScene theme={theme} results={results} />}
        {current === 1 && <UserQuestionScene theme={theme} />}
        {current === 2 && <QueryEmbeddingScene theme={theme} dimension={dimension} />}
        {current === 3 && <SimilarityScene theme={theme} results={results} dimension={dimension} />}
      </SceneShell>
      <ActionBar actionLabel={current < scenes.length - 1 ? `下一幕：${scenes[current + 1].shortLabel}` : '完成查詢流程'} onAction={next}>
        <ActionGuide scene={scene} canGoBack={current > 0} onBack={() => { setCurrent(current - 1); revealScene() }} />
      </ActionBar>
    </>
  )
}

function resultLabel(result: SearchResult, relevantIds: string[]) {
  if (relevantIds.includes(result.chunk.documentId)) return { text: '支持答案', tone: 'relevant' }
  if (result.score > 0.45) return { text: '看似相關', tone: 'maybe' }
  return { text: '可能是雜訊', tone: 'noise' }
}

function RetrievalMission({ theme, onComplete, saved }: StageProps) {
  const scenes = getJourneyScenes(4)
  const scene = scenes[0]
  const [topK, setTopK] = useState(saved?.topK ?? 3)
  const query = theme.pack.queries[0]
  const results = useMemo(() => searchChunks(theme, query, saved?.presetId ?? 's256-o20', saved?.dimension ?? 768, 6), [query, saved?.dimension, saved?.presetId, theme])
  const selected = results.slice(0, topK)
  const relevant = selected.filter((item) => query.relevantDocumentIds.includes(item.chunk.documentId)).length
  const interpretation = topK === 1 ? '證據很精準，但可能只拿到答案的一部分。' : topK <= 3 ? '通常能保留互補證據，又不會塞進太多雜訊。' : '召回更多內容，也開始增加成本與模型分心的風險。'
  return (
    <>
      <SceneShell scene={scene} scenes={scenes} current={0} onSelect={() => undefined}>
        <div className="retrieval-lesson-scene">
          <article className="retrieval-query"><span>Query</span><strong>{query.text}</strong></article>
          <div className="topk-control">
            <RangeField label="Top-K" value={topK} min={1} max={6} step={1} suffix="" ticks={[1, 2, 3, 4, 5, 6]} onChange={setTopK} />
            <div><strong>目前取前 {topK} 段</strong><span>{interpretation}</span></div>
          </div>
          <div className="retrieval-result-list" aria-live="polite">
            {results.map((result, index) => {
              const active = index < topK
              const label = resultLabel(result, query.relevantDocumentIds)
              return (
                <article className={active ? 'is-retrieved' : 'is-outside'} key={result.chunk.id}>
                  <header><b>{result.rank}</b><div><strong>{documentFor(theme, result.chunk.documentId)?.title}</strong><span>{result.chunk.id}</span></div><output>{result.score.toFixed(3)}</output><em className={`tone-${label.tone}`}>{active ? label.text : 'Top-K 外'}</em></header>
                  <p>{result.chunk.text}</p>
                </article>
              )
            })}
          </div>
          <div className="retrieval-summary"><span><strong>{topK}</strong> 召回</span><span><strong>{relevant}</strong> 支持答案</span><span><strong>{topK - relevant}</strong> 可能是雜訊</span></div>
        </div>
      </SceneShell>
      <ActionBar actionLabel={`儲存 Top-${topK}`} onAction={() => onComplete(`Top-${topK} 召回 ${relevant} 個相關片段與 ${topK - relevant} 個可能雜訊；Retrieval 只找資料，尚未生成。`, { topK })}>
        <ActionGuide scene={scene} canGoBack={false} />
      </ActionBar>
    </>
  )
}

function ContextMission({ theme, onComplete, saved }: StageProps) {
  const scenes = getJourneyScenes(5)
  const scene = scenes[0]
  const query = theme.pack.queries[0]
  const candidates = useMemo(() => searchChunks(theme, query, saved?.presetId ?? 's256-o20', saved?.dimension ?? 768, 6), [query, saved?.dimension, saved?.presetId, theme])
  const [selectedIds, setSelectedIds] = useState<string[]>(saved?.contextChunkIds.length ? saved.contextChunkIds : candidates.slice(0, 3).map((item) => item.chunk.id))
  const selected = selectedIds.map((id) => candidates.find((item) => item.chunk.id === id)).filter(Boolean) as SearchResult[]
  const tokenCount = estimateContextTokens(selected.map((item) => item.chunk)) + 76
  const toggle = (chunk: ThemeChunk) => setSelectedIds((current) => current.includes(chunk.id) ? current.filter((id) => id !== chunk.id) : [...current, chunk.id])
  const move = (id: string, delta: number) => setSelectedIds((current) => {
    const from = current.indexOf(id)
    const to = Math.max(0, Math.min(current.length - 1, from + delta))
    const next = [...current]
    next.splice(from, 1)
    next.splice(to, 0, id)
    return next
  })
  return (
    <>
      <SceneShell scene={scene} scenes={scenes} current={0} onSelect={() => undefined}>
        <div className="context-lesson-scene">
          <section className="evidence-library">
            <header><div><strong>Top-K 片段</strong><span>點擊加入／移除 Context</span></div><b>{selected.length} 已選</b></header>
            <div>
              {candidates.map((result) => {
                const active = selectedIds.includes(result.chunk.id)
                return <button key={result.chunk.id} className={active ? 'is-selected' : ''} onClick={() => toggle(result.chunk)}><span>{active ? '✓' : '+'}</span><div><strong>{documentFor(theme, result.chunk.documentId)?.title}</strong><p>{result.chunk.text}</p></div><output>{result.score.toFixed(3)}</output></button>
              })}
            </div>
          </section>
          <FlowArrow label="排序、去重、加來源與規則" />
          <section className="model-context-full">
            <header><strong>Model Context</strong><span className={tokenCount > TOKEN_BUDGET ? 'is-over' : ''}>{tokenCount} / {TOKEN_BUDGET} tokens</span></header>
            <article className="context-block"><span>1 · 使用者問題</span><p>{query.text}</p></article>
            <article className="context-block evidence-block"><span>2 · 參考資料（可調整順序）</span>{selected.map((result, index) => <div key={result.chunk.id}><b>{index + 1}</b><p>{result.chunk.text}</p><nav><button onClick={() => move(result.chunk.id, -1)} disabled={index === 0} aria-label="向前移動">↑</button><button onClick={() => move(result.chunk.id, 1)} disabled={index === selected.length - 1} aria-label="向後移動">↓</button></nav><small>來源：{documentFor(theme, result.chunk.documentId)?.title}</small></div>)}</article>
            <article className="context-block rule-block"><span>3 · 回答規則</span><p>只依提供資料回答 · 每個重要陳述附來源 · 資料不足時明確說明</p></article>
            <div className="context-token-bar"><i><b style={{ width: `${Math.min(100, tokenCount / TOKEN_BUDGET * 100)}%` }} /></i><span>{tokenCount > TOKEN_BUDGET ? '已超出預算，請移除片段' : `尚餘 ${TOKEN_BUDGET - tokenCount} tokens 可留給回答`}</span></div>
          </section>
        </div>
      </SceneShell>
      <ActionBar actionLabel="儲存 Model Context" actionDisabled={!selected.length || tokenCount > TOKEN_BUDGET} onAction={() => onComplete(`${selected.length} 個片段連同問題、來源與回答規則組成 Context；使用 ${tokenCount} tokens。`, { contextChunkIds: selectedIds })}>
        <ActionGuide scene={scene} canGoBack={false} />
      </ActionBar>
    </>
  )
}

function GenerationMission({ theme, onComplete, saved }: StageProps) {
  const scenes = getJourneyScenes(6)
  const scene = scenes[0]
  const query = theme.pack.queries[0]
  const [mode, setMode] = useState<GenerationMode>(saved?.generationMode ?? 'grounded')
  const response = mode === 'no-context' ? query.generation.noContext : mode === 'noisy' ? query.generation.noisyContext : query.generation.grounded
  const citations = theme.pack.chunks.filter((chunk) => query.generation.citationChunkIds.includes(chunk.id))
  const lessons = {
    'no-context': { label: '沒有外部證據', tone: 'risk', context: '只有問題，模型只能依既有權重推測。', verdict: '回答可能流暢，但無法證明來自企業文件。' },
    noisy: { label: '錯誤 Context', tone: 'risk', context: '放入看似相關、實際不支持答案的片段。', verdict: '模型可能忠實依照錯誤資料，自信產生錯答。' },
    grounded: { label: '良好 Context', tone: 'safe', context: '問題＋相關片段＋來源＋資料不足規則。', verdict: '回答可以核對；來源不足時也知道應該停止。' },
  } as const
  const lesson = lessons[mode]
  return (
    <>
      <SceneShell scene={scene} scenes={scenes} current={0} onSelect={() => undefined}>
        <div className="generation-lesson-scene">
          <div className="simulation-label"><InfoIcon width="17" />預製教學模擬：瀏覽器沒有執行 LLM</div>
          <div className="generation-pipeline"><article><strong>Model Context</strong><span>{lesson.context}</span></article><FlowArrow /><article className="model-node"><strong>LLM</strong><span>讀取證據並組織語言</span></article><FlowArrow /><article><strong>回答＋引用</strong><span>資料不足就說明</span></article></div>
          <SegmentedControl label="切換回答前拿到的 Context" value={mode} options={[{ value: 'no-context', label: '無 Context' }, { value: 'noisy', label: '錯誤 Context' }, { value: 'grounded', label: '良好 Context' }]} onChange={setMode} />
          <div className="generation-answer-layout">
            <aside><span>使用者問題</span><strong>{query.text}</strong><div className={`context-state tone-${lesson.tone}`}><b>{lesson.label}</b><p>{lesson.context}</p></div></aside>
            <article className={`generated-full-answer tone-${lesson.tone}`}><header><strong>模型回答</strong><span>{lesson.label}</span></header><p>{response}</p>{mode === 'grounded' && <div className="full-citations">{citations.map((chunk) => <span key={chunk.id}>來源 · {documentFor(theme, chunk.documentId)?.title}</span>)}</div>}<footer><CheckIcon /><span>{lesson.verdict}</span></footer></article>
          </div>
          <div className="generation-principles"><span>✓ 能接最新與內部知識</span><span>✓ 回答可追溯來源</span><span>✓ 資料不足可停止</span><strong>但 RAG 不保證零錯誤</strong></div>
          <details className="after-class-details"><summary>課後延伸：部署與 Advanced RAG</summary><div><p><strong>資料部署：</strong>公開資料可考慮雲端；員工薪資、客戶個資、醫療紀錄與未公開研發文件應先評估地端、權限與法規。</p><p><strong>Advanced RAG：</strong>可在搜尋前改寫問題、混合關鍵字與語意搜尋；搜尋後再 Rerank、去重與保留真正支持答案的片段，不一定要更換 LLM。</p></div></details>
        </div>
      </SceneShell>
      <ActionBar actionLabel="完成 RAG 全流程" onAction={() => onComplete(mode === 'grounded' ? '良好 Context 讓回答可引用與核對；資料不足時應明確停止。' : '這個情境證明：回答流暢不等於有證據。', { generationMode: mode })}>
        <ActionGuide scene={scene} canGoBack={false} />
      </ActionBar>
    </>
  )
}

export function MissionPageV3() {
  const { themeId, missionId } = useParams()
  const id = Number(missionId)
  const { theme, error } = useTheme(themeId)
  const { progress, completeMission } = useProgress()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [feedback, setFeedback] = useState<string>()
  useEffect(() => { setDrawerOpen(false); setFeedback(undefined) }, [themeId, missionId])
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
    <div className="mission-page journey-page">
      <AppHeader themeId={themeId} currentMission={currentMission} experienced={experienced} onTechnical={() => setDrawerOpen(true)} />
      <main className="mission-main journey-main">
        {currentMission === 1 && <ChunkMission {...stageProps} />}
        {currentMission === 2 && <EmbeddingMission {...stageProps} />}
        {currentMission === 3 && <QueryMission {...stageProps} />}
        {currentMission === 4 && <RetrievalMission {...stageProps} />}
        {currentMission === 5 && <ContextMission {...stageProps} />}
        {currentMission === 6 && <GenerationMission {...stageProps} />}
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
