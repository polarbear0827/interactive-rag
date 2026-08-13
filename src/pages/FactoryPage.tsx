import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { FactoryHeader } from '../components/FactoryHeader'
import { FactoryTechnicalDrawer } from '../components/FactoryTechnicalDrawer'
import { ArrowIcon, CheckIcon, DocumentIcon, InfoIcon } from '../components/Icons'
import { ErrorScreen, LoadingScreen } from '../components/LoadingScreen'
import { journeyScenes } from '../data/journey'
import { useProgress } from '../hooks/useProgress'
import { useTheme } from '../hooks/useTheme'
import {
  completeWorkstation,
  createPipelineRun,
  evaluateGeneration,
  normalizePipelineRun,
  selectedQuery,
  setPipelineContext,
  setPipelineDimension,
  setPipelinePreset,
  setPipelineQuery,
  setPipelineTopK,
} from '../lib/pipeline'
import { cosineSimilarity, estimateContextTokens, getVector } from '../lib/vector'
import type {
  EmbeddingDimension,
  LoadedTheme,
  PipelineRunV2,
  SearchResult,
  ThemeChunk,
  WorkstationId,
} from '../types'
import { WORKSTATION_IDS } from '../types'

const TOKEN_BUDGET = 900
type Overlap = 0 | 10 | 20 | 30 | 40
type Size = 128 | 256 | 512

function documentFor(theme: LoadedTheme, id: string) {
  return theme.pack.documents.find((item) => item.id === id)
}

function presetFor(theme: LoadedTheme, run: PipelineRunV2) {
  return theme.pack.presets.find((item) => item.id === run.presetId) ?? theme.pack.presets[0]
}

function chunksFor(theme: LoadedTheme, run: PipelineRunV2) {
  return theme.pack.chunks.filter((chunk) => chunk.presetId === run.presetId)
}

function resultsFor(theme: LoadedTheme, run: PipelineRunV2, limit = 6): SearchResult[] {
  return run.ranking.slice(0, limit).flatMap((item) => {
    const chunk = theme.pack.chunks.find((candidate) => candidate.id === item.chunkId)
    return chunk ? [{ chunk, score: item.score, rank: item.rank }] : []
  })
}

function cleanPiece(piece: string) {
  return piece.replace(/^▁/, '␠')
}

function OverlapText({ chunk }: { chunk: ThemeChunk }) {
  if (!chunk.overlapText) return <>{chunk.text}</>
  if (chunk.text.startsWith(chunk.overlapText)) {
    return <><mark>{chunk.overlapText}</mark>{chunk.text.slice(chunk.overlapText.length)}</>
  }
  return <><mark>{chunk.overlapText}</mark><span className="overlap-separator">｜</span>{chunk.text}</>
}

function FactoryShell({ station, children }: { station: WorkstationId; children: ReactNode }) {
  const scene = journeyScenes[station - 1]
  return (
    <div className="factory-shell">
      <header className="factory-heading">
        <div><span>{station <= 7 ? '建立索引 · 文件更新時' : '查詢生成 · 每次提問'}</span><b>{String(station).padStart(2, '0')} / 13</b>{scene.rag && <em>{scene.rag}</em>}</div>
        <h1>{scene.title}</h1>
        <p>{scene.subtitle}</p>
      </header>
      <section className={`factory-stage station-${station}`}>{children}</section>
      <aside className="station-focus"><strong>這一站帶走一件事</strong><span>{scene.focus}</span></aside>
    </div>
  )
}

function ArtifactStrip({ theme, run }: { theme: LoadedTheme; run: PipelineRunV2 }) {
  const preset = presetFor(theme, run)
  const query = selectedQuery(theme, run)
  return (
    <div className="artifact-strip" aria-label="目前工件設定">
      <strong>目前工件</strong>
      <span>{preset.size} tokens</span><i>·</i>
      <span>{preset.overlap}% overlap</span><i>·</i>
      <span>{run.dimension}D</span><i>·</i>
      <span>{query ? `問題 ${String.fromCharCode(65 + theme.pack.queries.indexOf(query))}` : '尚未提問'}</span><i>·</i>
      <span>Top-{run.topK}</span><i>·</i>
      <span>Context {run.contextChunkIds.length} 段</span>
    </div>
  )
}

function RangeField({ label, value, min, max, step, suffix, ticks, onChange }: {
  label: string; value: number; min: number; max: number; step: number; suffix: string; ticks: number[]; onChange: (value: number) => void
}) {
  return (
    <label className="factory-range">
      <span><strong>{label}</strong><output>{value}{suffix}</output></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} aria-label={label} />
      <span className="factory-range-ticks" aria-hidden="true">{ticks.map((tick) => <i key={tick}>{tick}{suffix === '%' ? '%' : ''}</i>)}</span>
    </label>
  )
}

function SourceStation({ theme }: { theme: LoadedTheme }) {
  return (
    <div className="source-station">
      <div className="source-belt">
        {theme.pack.documents.slice(0, 4).map((document, index) => (
          <article key={document.id} style={{ '--delay': `${index * 90}ms` } as CSSProperties}>
            <DocumentIcon /><strong>{document.title}</strong><span>{document.category}</span>
            <small>{document.source.label} · {document.source.accessedAt}</small>
            <div><b>✓ 版本</b><b>✓ 來源</b><b>✓ 權限</b></div>
          </article>
        ))}
      </div>
      <div className="quality-equation"><span>可信</span><i>＋</i><span>完整</span><i>＋</i><span>可追蹤</span><b>＝ 回答品質上限</b></div>
    </div>
  )
}

function ChunkingStation({ theme, run }: { theme: LoadedTheme; run: PipelineRunV2 }) {
  const source = theme.pack.documents[0]
  const chunks = chunksFor(theme, run).filter((chunk) => chunk.documentId === source.id)
  return (
    <div className="chunking-station">
      <article className="long-document">
        <header><DocumentIcon /><div><strong>{source.title}</strong><span>{source.paragraphs.join('').length} 字 · 同時含多個知識主題</span></div></header>
        <p>{source.paragraphs.join(' ')}</p>
      </article>
      <div className="cutting-machine" aria-hidden="true"><i>✂</i><span>依 Token 邊界切開</span></div>
      <div className="official-chunks">
        {chunks.map((chunk, index) => (
          <article key={chunk.id} style={{ '--delay': `${index * 80}ms` } as CSSProperties}>
            <header><b>{index + 1}</b><strong>Chunk {index + 1}</strong><span>{chunk.tokenCount} tokens</span></header>
            <p>{chunk.text}</p><small>{chunk.id}</small>
          </article>
        ))}
      </div>
    </div>
  )
}

function ChunkSizeStation({ theme, run, onChoose }: { theme: LoadedTheme; run: PipelineRunV2; onChoose: (size: Size) => void }) {
  const overlap = presetFor(theme, run).overlap
  const sourceId = theme.pack.documents[0].id
  return (
    <div className="size-station">
      <div className="size-options">
        {([128, 256, 512] as const).map((size) => {
          const preset = theme.pack.presets.find((item) => item.size === size && item.overlap === overlap)!
          const chunks = theme.pack.chunks.filter((chunk) => chunk.presetId === preset.id && chunk.documentId === sourceId)
          const active = preset.id === run.presetId
          return (
            <button key={size} className={active ? 'is-selected' : ''} onClick={() => onChoose(size)} aria-pressed={active}>
              <header><strong>{size} tokens</strong><span>{chunks.length} Chunks</span></header>
              <p>{chunks[0]?.text}</p>
              <footer>{size === 128 ? '精準，但邊界與缺條件風險較高' : size === 256 ? '完整性與檢索精準度較平衡' : '上下文多，但可能把其他主題一起帶入'}</footer>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function ChunkStrategyStation({ theme, run, onPreset }: { theme: LoadedTheme; run: PipelineRunV2; onPreset: (id: string) => void }) {
  const preset = presetFor(theme, run)
  const source = theme.pack.documents[0]
  const chunks = chunksFor(theme, run).filter((chunk) => chunk.documentId === source.id)
  const select = (size: number, overlap: number) => {
    const next = theme.pack.presets.find((item) => item.size === size && item.overlap === overlap)
    if (next) onPreset(next.id)
  }
  return (
    <div className="strategy-station">
      <div className="strategy-controls">
        <RangeField label="Chunk Size" value={preset.size} min={128} max={512} step={128} suffix=" tokens" ticks={[128, 256, 512]} onChange={(value) => select(value <= 128 ? 128 : value <= 256 ? 256 : 512, preset.overlap)} />
        <RangeField label="Overlap" value={preset.overlap} min={0} max={40} step={10} suffix="%" ticks={[0, 10, 20, 30, 40]} onChange={(value) => select(preset.size, value)} />
        <div className="preset-metrics"><strong>{chunks.length}</strong><span>Chunks</span><strong>{chunks.reduce((sum, chunk) => sum + chunk.overlapTokenCount, 0)}</strong><span>重疊 tokens</span></div>
      </div>
      <div className="overlap-key"><i />黃橘色＝上一塊末尾被精確保留到這一塊</div>
      <div className="overlap-chunks" aria-live="polite">
        {chunks.map((chunk, index) => (
          <article key={chunk.id}>
            <header><b>{index + 1}</b><strong>Chunk {index + 1}</strong><span>{chunk.tokenCount} tokens</span></header>
            <p><OverlapText chunk={chunk} /></p>
            <footer>{chunk.overlapTokenCount ? `↳ 與上一塊重疊 ${chunk.overlapTokenCount} tokens` : '第一塊沒有前置重疊'}</footer>
          </article>
        ))}
      </div>
    </div>
  )
}

function TokenStation({ theme, run }: { theme: LoadedTheme; run: PipelineRunV2 }) {
  const chunk = chunksFor(theme, run)[0]
  return (
    <div className="token-station">
      <article className="token-source"><span>剛才建立的 Chunk</span><strong>{chunk.text}</strong></article>
      <div className="tokenizer-drop"><span>{theme.pack.tokenizer.name}</span><i>↓</i></div>
      <div className="real-token-list" aria-label="真實 Token 與 Token ID">
        {chunk.tokenPreview.map((token, index) => (
          <span key={`${token.id}-${index}`} style={{ '--delay': `${index * 28}ms` } as CSSProperties}><b>{cleanPiece(token.piece)}</b><small>{token.id}</small></span>
        ))}
      </div>
      <aside><InfoIcon /><p><strong>Token ID 只是詞彙表編號。</strong>它不表示意思、距離或重要性；下一站才會把整段文字轉成語意向量。</p></aside>
    </div>
  )
}

function EmbeddingStation({ theme, run, onDimension }: { theme: LoadedTheme; run: PipelineRunV2; onDimension: (value: EmbeddingDimension) => void }) {
  const chunks = chunksFor(theme, run).slice(0, 18)
  const [selectedId, setSelectedId] = useState(chunks[0].id)
  useEffect(() => { if (!chunks.some((item) => item.id === selectedId)) setSelectedId(chunks[0].id) }, [chunks, selectedId])
  const selected = chunks.find((item) => item.id === selectedId) ?? chunks[0]
  const selectedVector = getVector(theme.vectors, selected.vectorOffset, run.dimension)
  const neighbors = chunks
    .filter((chunk) => chunk.id !== selected.id)
    .map((chunk) => ({ chunk, score: cosineSimilarity(selectedVector, getVector(theme.vectors, chunk.vectorOffset, run.dimension)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
  return (
    <div className="embedding-station">
      <div className="dimension-switch" role="group" aria-label="Embedding 維度">
        <span>Embedding 維度</span>{([128, 256, 768] as const).map((value) => <button key={value} className={run.dimension === value ? 'is-selected' : ''} onClick={() => onDimension(value)}>{value}D</button>)}
      </div>
      <div className="embedding-transform-card"><article><span>Chunk</span><p>{selected.text}</p></article><i aria-hidden="true">→</i><article><span>{run.dimension} 維向量</span><code>[{Array.from(selectedVector.slice(0, 10)).map((value) => value.toFixed(4)).join(', ')}, …]</code></article></div>
      <div className="embedding-observation">
        <div className="umap-map" aria-label="UMAP 2D 語意群聚觀察圖">
          {chunks.map((chunk) => <button key={chunk.id} className={chunk.id === selected.id ? 'is-selected' : ''} style={{ left: `${chunk.projection.x * 100}%`, top: `${chunk.projection.y * 100}%` }} onClick={() => setSelectedId(chunk.id)} aria-label={`查看 ${documentFor(theme, chunk.documentId)?.title}`}><DocumentIcon /></button>)}
          <small>UMAP 2D · 只觀察群聚，不用來做檢索排名</small>
        </div>
        <div className="neighbor-panel"><span>以高維 cosine 計算的最近鄰居</span>{neighbors.map((item, index) => <article key={item.chunk.id}><b>{index + 1}</b><div><strong>{documentFor(theme, item.chunk.documentId)?.title}</strong><p>{item.chunk.text}</p></div><output>{item.score.toFixed(3)}</output></article>)}</div>
      </div>
    </div>
  )
}

function IndexStation({ theme, run }: { theme: LoadedTheme; run: PipelineRunV2 }) {
  const chunks = chunksFor(theme, run).slice(0, 4)
  return (
    <div className="index-station">
      <div className="index-flow"><span>Chunk</span><i>＋</i><span>{run.dimension}D vector</span><i>＋</i><span>來源 metadata</span><b>→ 小型向量索引</b></div>
      <div className="index-table">
        <header><span>Chunk ID</span><span>文字</span><span>Vector offset</span><span>來源／版本</span></header>
        {chunks.map((chunk, index) => <article key={chunk.id} style={{ '--delay': `${index * 90}ms` } as CSSProperties}><code>{chunk.id}</code><p>{chunk.text}</p><strong>{chunk.vectorOffset}</strong><span>{documentFor(theme, chunk.documentId)?.title}<small>{documentFor(theme, chunk.documentId)?.source.accessedAt}</small></span></article>)}
      </div>
      <p className="index-note">教學站使用瀏覽器內的精確線性搜尋；正式向量資料庫還會處理持久化、權限過濾、更新與 ANN 索引。</p>
    </div>
  )
}

function QueryStation({ theme, run, onQuery }: { theme: LoadedTheme; run: PipelineRunV2; onQuery: (id: string) => void }) {
  const query = selectedQuery(theme, run)
  return (
    <div className="query-station">
      <div className="question-cards">{theme.pack.queries.slice(0, 4).map((item, index) => <button key={item.id} className={item.id === query?.id ? 'is-selected' : ''} onClick={() => onQuery(item.id)}><b>{String.fromCharCode(65 + index)}</b><span>{item.text}</span></button>)}</div>
      <article className="query-terminal"><span>使用者問題</span>{query ? <p key={query.id} className="typing-question">{query.text}</p> : <p className="query-placeholder">請選一張問題卡</p>}</article>
      <aside><InfoIcon /><span>這一步只建立 Query。還沒有搜尋、沒有 Context，也不會出現答案。</span></aside>
    </div>
  )
}

function QueryVectorStation({ theme, run }: { theme: LoadedTheme; run: PipelineRunV2 }) {
  const query = selectedQuery(theme, run)!
  const vector = getVector(theme.vectors, query.vectorOffset, run.dimension)
  return (
    <div className="query-vector-station">
      <article className="query-vector-input"><span>Query</span><strong>{query.text}</strong></article>
      <div className="query-token-row">{query.tokenPreview.map((token, index) => <span key={`${token.id}-${index}`}><b>{cleanPiece(token.piece)}</b><small>{token.id}</small></span>)}</div>
      <div className="shared-model"><span>Retrieval-query prompt</span><i>→</i><strong>{theme.pack.embeddingIndex.model}<small>與文件相同 · {run.dimension}D</small></strong><i>→</i><code>[{Array.from(vector.slice(0, 9)).map((value) => value.toFixed(4)).join(', ')}, …]</code></div>
      <p>文件與 Query 使用同一套座標規則後，才可以逐筆比較方向。</p>
    </div>
  )
}

function SimilarityStation({ theme, run }: { theme: LoadedTheme; run: PipelineRunV2 }) {
  const query = selectedQuery(theme, run)!
  const results = resultsFor(theme, run)
  const max = results[0]?.score ?? 1
  const min = results.at(-1)?.score ?? 0
  const span = Math.max(0.0001, max - min)
  return (
    <div className="similarity-station">
      <article className="similarity-query"><b>Q</b><span>{query.text}</span></article>
      <div className="distance-axis" aria-label="由 cosine 分數直接映射的距離軸">
        <div className="axis-line"><span>近 · 高分</span><span>遠 · 低分</span></div>
        {results.map((result, index) => {
          const position = 8 + ((max - result.score) / span) * 82
          return <button key={result.chunk.id} style={{ '--distance': `${position}%`, '--delay': `${index * 90}ms` } as CSSProperties} title={result.chunk.text}><b>{result.rank}</b><span>{documentFor(theme, result.chunk.documentId)?.title}</span><output>{result.score.toFixed(3)}</output></button>
        })}
      </div>
      <div className="cosine-formula"><span>cosine(query, chunk)</span><i>→</i><strong>分數由高到低排序</strong><i>→</i><span>畫面距離 = 分數的單調映射</span></div>
      <article className="top-evidence"><DocumentIcon /><div><span>排名 1 · 最近</span><strong>{documentFor(theme, results[0].chunk.documentId)?.title}</strong><p>{results[0].chunk.text}</p></div></article>
    </div>
  )
}

function RetrievalStation({ theme, run, onTopK }: { theme: LoadedTheme; run: PipelineRunV2; onTopK: (value: number) => void }) {
  const query = selectedQuery(theme, run)!
  const results = resultsFor(theme, run)
  return (
    <div className="retrieval-station">
      <article className="retrieval-query"><span>Query</span><strong>{query.text}</strong></article>
      <div className="retrieval-gate">
        <RangeField label="Top-K 閘門" value={run.topK} min={1} max={6} step={1} suffix="" ticks={[1, 2, 3, 4, 5, 6]} onChange={onTopK} />
        <strong>只讓前 {run.topK} 段通過</strong><span>Retrieval 只找資料，這裡沒有答案。</span>
      </div>
      <div className="retrieval-tray">{results.map((result, index) => <article key={result.chunk.id} className={index < run.topK ? 'is-through' : 'is-blocked'}><header><b>{result.rank}</b><strong>{documentFor(theme, result.chunk.documentId)?.title}</strong><output>{result.score.toFixed(3)}</output><em>{index < run.topK ? '進入召回托盤' : 'Top-K 外'}</em></header><p>{result.chunk.text}</p></article>)}</div>
    </div>
  )
}

function ContextStation({ theme, run, onContext }: { theme: LoadedTheme; run: PipelineRunV2; onContext: (ids: string[]) => void }) {
  const query = selectedQuery(theme, run)!
  const chunks = run.contextChunkIds.flatMap((id) => {
    const chunk = theme.pack.chunks.find((item) => item.id === id)
    return chunk ? [chunk] : []
  })
  const tokenCount = estimateContextTokens(chunks) + query.tokenPreview.length + 62
  const remove = (id: string) => onContext(run.contextChunkIds.filter((item) => item !== id))
  const move = (id: string, delta: number) => {
    const from = run.contextChunkIds.indexOf(id)
    const to = Math.max(0, Math.min(run.contextChunkIds.length - 1, from + delta))
    const next = [...run.contextChunkIds]
    next.splice(from, 1); next.splice(to, 0, id); onContext(next)
  }
  return (
    <div className="context-station">
      <div className="inherited-topk"><CheckIcon /><strong>已自動繼承 Retrieval 的 Top-{run.topK}</strong><span>{run.topKChunkIds.length} 段原封不動送達；不用再選一次。</span></div>
      <section className="context-box">
        <header><strong>Model Context</strong><span className={tokenCount > TOKEN_BUDGET ? 'is-over' : ''}>{tokenCount} / {TOKEN_BUDGET} tokens</span></header>
        <article className="context-query"><b>1</b><div><span>使用者問題</span><p>{query.text}</p></div></article>
        <div className="context-evidence"><span>2 · Top-K 證據（去重、移除雜訊、調整順序）</span>{chunks.map((chunk, index) => <article key={chunk.id}><b>{index + 1}</b><div><strong>{documentFor(theme, chunk.documentId)?.title}</strong><p>{chunk.text}</p><small>來源：{documentFor(theme, chunk.documentId)?.source.label}</small></div><nav><button onClick={() => move(chunk.id, -1)} disabled={index === 0} aria-label="向前移動">↑</button><button onClick={() => move(chunk.id, 1)} disabled={index === chunks.length - 1} aria-label="向後移動">↓</button><button onClick={() => remove(chunk.id)} aria-label="移除片段">×</button></nav></article>)}</div>
        <article className="context-rules"><b>3</b><div><span>回答規則</span><p>只使用提供的證據 · 附上來源 · 證據不足就明確說不知道</p></div></article>
        <footer><i><b style={{ width: `${Math.min(100, tokenCount / TOKEN_BUDGET * 100)}%` }} /></i><span>{tokenCount > TOKEN_BUDGET ? 'Context 超出預算，請移除片段' : `預留 ${TOKEN_BUDGET - tokenCount} tokens 給回答`}</span></footer>
      </section>
    </div>
  )
}

function GenerationStation({ theme, run }: { theme: LoadedTheme; run: PipelineRunV2 }) {
  const query = selectedQuery(theme, run)!
  const result = evaluateGeneration(theme, run)
  const tone = result.outcome === 'grounded' ? 'safe' : result.outcome === 'noisy' ? 'risk' : 'partial'
  return (
    <div className="generation-station">
      <div className="simulation-banner"><InfoIcon />預製教學模擬：依你實際留下的 Context 選擇相符結果；瀏覽器沒有執行 LLM。</div>
      <div className="rag-assembly"><article><b>R</b><span>Top-{run.topK}</span></article><i>→</i><article><b>A</b><span>Context {run.contextChunkIds.length} 段</span></article><i>→</i><article><b>G</b><span>回答＋引用</span></article></div>
      <div className="generation-result">
        <aside><span>使用者問題</span><strong>{query.text}</strong><div><b>實際 Context</b><p>{run.contextChunkIds.length} 段 · {result.citations.length} 段支持答案</p></div></aside>
        <article className={`tone-${tone}`}><header><strong>模型回答</strong><span>{result.outcome === 'grounded' ? '證據足夠' : result.outcome === 'noisy' ? '只有雜訊' : '資料不足'}</span></header><p>{result.answer}</p><div className="generation-citations">{result.citations.length ? result.citations.map((chunk) => <span key={chunk.id}>來源 · {documentFor(theme, chunk.documentId)?.title}</span>) : <span>沒有可支持答案的引用</span>}</div></article>
      </div>
      <details><summary>生成之後再比較：如果完全沒有 Context 呢？</summary><div><strong>直接問通用 LLM：</strong><p>{query.generation.noContext}</p><span>回答可能流暢，但可能遇到幻覺、知識斷點，也無法看見企業內部資料或提供可核對來源。</span></div></details>
    </div>
  )
}

const observations: Record<WorkstationId, string> = {
  1: '已確認資料的來源、版本與權限；資料品質是回答上限。',
  2: '同一份長文件已依正式 tokenizer 切成可搜尋 Chunk。',
  3: '已比較太小、適中與太大的 Chunk Size 取捨。',
  4: '已用雙滑桿選定 Chunk Size 與 Overlap，並看見精確重疊文字。',
  5: '已看見真實 Token 與 Token ID，並理解 Token ID 不代表語意。',
  6: '已把同一批 Chunk 轉成高維向量並比較 Matryoshka 維度。',
  7: '已將 Chunk、向量與來源 metadata 一起存入瀏覽器索引。',
  8: '已選擇使用者問題；此時沒有答案。',
  9: '已用與文件相同的模型和維度建立 Query 向量。',
  10: '已用真實 cosine 分數完成單調一致的距離排序。',
  11: '已設定一次 Top-K，Retrieval 只取回資料。',
  12: '已繼承 Top-K 並完成 Context 去重、排序、來源與 token budget 檢查。',
  13: '已依實際 Context 取得有引用的回答或資料不足結果。',
}

function StationContent({ theme, run, station, mutate }: {
  theme: LoadedTheme
  run: PipelineRunV2
  station: WorkstationId
  mutate: (updater: (run: PipelineRunV2) => PipelineRunV2) => void
}) {
  if (station === 1) return <SourceStation theme={theme} />
  if (station === 2) return <ChunkingStation theme={theme} run={run} />
  if (station === 3) return <ChunkSizeStation theme={theme} run={run} onChoose={(size) => mutate((current) => setPipelinePreset(theme, current, `s${size}-o${presetFor(theme, current).overlap}`, 3))} />
  if (station === 4) return <ChunkStrategyStation theme={theme} run={run} onPreset={(id) => mutate((current) => setPipelinePreset(theme, current, id, 4))} />
  if (station === 5) return <TokenStation theme={theme} run={run} />
  if (station === 6) return <EmbeddingStation theme={theme} run={run} onDimension={(dimension) => mutate((current) => setPipelineDimension(theme, current, dimension))} />
  if (station === 7) return <IndexStation theme={theme} run={run} />
  if (station === 8) return <QueryStation theme={theme} run={run} onQuery={(id) => mutate((current) => setPipelineQuery(theme, current, id))} />
  if (station === 9) return <QueryVectorStation theme={theme} run={run} />
  if (station === 10) return <SimilarityStation theme={theme} run={run} />
  if (station === 11) return <RetrievalStation theme={theme} run={run} onTopK={(topK) => mutate((current) => setPipelineTopK(current, topK))} />
  if (station === 12) return <ContextStation theme={theme} run={run} onContext={(ids) => mutate((current) => setPipelineContext(current, ids))} />
  return <GenerationStation theme={theme} run={run} />
}

export function FactoryPage() {
  const { themeId, workstationId } = useParams()
  const stationNumber = Number(workstationId ?? 1)
  const navigate = useNavigate()
  const { theme, error } = useTheme(themeId)
  const { progress, updateRun } = useProgress()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [flowing, setFlowing] = useState(false)
  const station = stationNumber as WorkstationId
  useEffect(() => { setDrawerOpen(false); setFlowing(false); window.scrollTo({ top: 0, behavior: 'auto' }) }, [stationNumber, themeId])
  useEffect(() => {
    if (themeId && theme && !progress.themes[themeId]) {
      updateRun(themeId, (current) => normalizePipelineRun(theme, current))
    }
  }, [progress.themes, theme, themeId, updateRun])
  if (!themeId || !WORKSTATION_IDS.includes(station)) return <Navigate to="/" replace />
  if (error) return <ErrorScreen message={error} />
  if (!theme) return <LoadingScreen label="正在載入這條 RAG 資料管線…" />
  const stored = progress.themes[themeId]?.run ?? createPipelineRun()
  const run = normalizePipelineRun(theme, stored)
  if (station > run.unlockedThrough) return <Navigate to={`/theme/${themeId}/factory/${run.unlockedThrough}`} replace />
  const queryRequired = station >= 9 && !run.queryId
  if (queryRequired) return <Navigate to={`/theme/${themeId}/factory/8`} replace />
  const mutate = (updater: (current: PipelineRunV2) => PipelineRunV2) => updateRun(themeId, (current) => updater(normalizePipelineRun(theme, current)))
  const canContinue = station !== 8 || Boolean(run.queryId)
  const contextTokens = estimateContextTokens(run.contextChunkIds.flatMap((id) => {
    const chunk = theme.pack.chunks.find((item) => item.id === id)
    return chunk ? [chunk] : []
  })) + 90
  const actionDisabled = !canContinue || (station === 12 && (!run.contextChunkIds.length || contextTokens > TOKEN_BUDGET))
  const actionLabel = station === 11 ? `鎖定 Top-${run.topK}，送往 A` : station === 12 ? '封裝 Context，送往 G' : station === 13 ? '完成工廠，進入實驗室' : `送往工作站 ${station + 1}`
  const complete = () => {
    if (actionDisabled || flowing) return
    setFlowing(true)
    window.setTimeout(() => {
      mutate((current) => completeWorkstation(theme, current, station, observations[station]))
      navigate(station === 13 ? `/theme/${themeId}/lab` : `/theme/${themeId}/factory/${station + 1}`)
    }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 620)
  }
  return (
    <div className={`factory-page${flowing ? ' is-flowing' : ''}`}>
      <FactoryHeader themeId={themeId} station={station} run={run} onTechnical={() => setDrawerOpen(true)} />
      <ArtifactStrip theme={theme} run={run} />
      <main className="factory-main">
        <FactoryShell station={station}><StationContent theme={theme} run={run} station={station} mutate={mutate} /></FactoryShell>
        <div className="factory-action-bar">
          <div>{station > 1 && <Link to={`/theme/${themeId}/factory/${station - 1}`}>← 上一站</Link>}<span><b>資料會沿用：</b>{station === 13 ? '依目前 Context 生成最後結果。' : '完成後，這份工件會沿輸送帶進入下一站。'}</span></div>
          <button onClick={complete} disabled={actionDisabled || flowing}>{flowing ? '資料傳送中…' : actionLabel}<ArrowIcon /></button>
        </div>
      </main>
      <FactoryTechnicalDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} station={station} pack={theme.pack} />
      <div className="flow-overlay" aria-hidden="true"><span>文件</span><i>→</i><span>Chunk</span><i>→</i><span>向量</span><i>→</i><span>Context</span></div>
    </div>
  )
}
