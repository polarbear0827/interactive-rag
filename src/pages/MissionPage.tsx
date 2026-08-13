import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ActionBar, SegmentedControl, Stepper } from '../components/ActionBar'
import { AppHeader } from '../components/AppHeader'
import { CheckIcon, DocumentIcon, InfoIcon } from '../components/Icons'
import { ErrorScreen, LoadingScreen } from '../components/LoadingScreen'
import { TechnicalDrawer } from '../components/TechnicalDrawer'
import { VectorCanvas } from '../components/VectorCanvas'
import { getMission } from '../data/missions'
import { useProgress } from '../hooks/useProgress'
import { useTheme } from '../hooks/useTheme'
import { estimateContextTokens, getVector, searchChunks } from '../lib/vector'
import type {
  EmbeddingDimension,
  LoadedTheme,
  MissionId,
  SearchResult,
  ThemeChunk,
} from '../types'

const TOKEN_BUDGET = 480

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

function ChunkStage({ theme, onComplete, saved }: StageProps) {
  const initialPreset = theme.pack.presets.find((preset) => preset.id === saved?.presetId) ?? theme.pack.presets[3]
  const [size, setSize] = useState<128 | 256 | 512>(initialPreset.size)
  const [overlap, setOverlap] = useState<0 | 20>(initialPreset.overlap)
  const presetId = `s${size}-o${overlap}`
  const document = theme.pack.documents[0]
  const chunks = theme.pack.chunks.filter(
    (chunk) => chunk.presetId === presetId && chunk.documentId === document.id,
  )
  return (
    <>
      <div className="single-stage chunk-stage">
        <article className="source-document">
          <div className="source-document-header"><DocumentIcon /><span>{document.title}</span></div>
          <div className="chunk-preview" style={{ '--chunk-count': chunks.length } as React.CSSProperties}>
            {chunks.map((chunk, index) => (
              <section key={chunk.id}>
                <span>Chunk {index + 1} · 約 {chunk.tokenCount} tokens</span>
                <p>{chunk.text}</p>
              </section>
            ))}
          </div>
        </article>
        <div className="stage-caption">
          <strong>{chunks.length} 個 Chunks</strong>
          <span>{overlap === 20 ? '邊界有重複內容，語意較完整' : '沒有重複內容，索引較精簡'}</span>
        </div>
      </div>
      <ActionBar
        actionLabel="建立 Chunks"
        onAction={() => onComplete(
          `${size} tokens、${overlap}% overlap 產生 ${chunks.length} 個片段。`,
          { presetId },
        )}
      >
        <SegmentedControl
          label="Chunk 大小"
          value={size}
          options={[128, 256, 512].map((value) => ({ value: value as 128 | 256 | 512, label: `${value}` }))}
          onChange={setSize}
          help="tokens"
        />
        <SegmentedControl
          label="Overlap"
          value={overlap}
          options={[{ value: 0 as const, label: '0%' }, { value: 20 as const, label: '20%' }]}
          onChange={setOverlap}
        />
      </ActionBar>
    </>
  )
}

function EmbeddingStage({ theme, onComplete, saved }: StageProps) {
  const [dimension, setDimension] = useState<EmbeddingDimension>(saved?.dimension ?? 768)
  const presetId = saved?.presetId ?? 's256-o20'
  const query = theme.pack.queries[0]
  const results = useMemo(
    () => searchChunks(theme, query, presetId, dimension, 3),
    [theme, query, presetId, dimension],
  )
  const sample = getVector(theme.vectors, results[0].chunk.vectorOffset, dimension)
  return (
    <>
      <VectorCanvas pack={theme.pack} presetId={presetId} queryText={query.text} results={results} />
      <div className="vector-readout" aria-label="向量數值範例">
        <span>{dimension} 維向量</span>
        <code>[{Array.from(sample.slice(0, 5)).map((value) => value.toFixed(4)).join(', ')}, …]</code>
        <small>畫面位置為 UMAP 2D 投影；檢索仍使用 {dimension} 維。</small>
      </div>
      <ActionBar
        actionLabel="投影向量"
        onAction={() => onComplete(
          `以 ${dimension} 維向量觀察語意鄰居；2D 位置只是一張投影地圖。`,
          { dimension },
        )}
      >
        <SegmentedControl
          label="Embedding 維度"
          value={dimension}
          options={[128, 256, 768].map((value) => ({ value: value as EmbeddingDimension, label: `${value}D` }))}
          onChange={setDimension}
          help="Matryoshka"
        />
      </ActionBar>
    </>
  )
}

function RetrievalStage({ theme, onComplete, saved }: StageProps) {
  const [topK, setTopK] = useState(saved?.topK ?? 3)
  const [executed, setExecuted] = useState(false)
  const presetId = saved?.presetId ?? 's256-o20'
  const dimension = saved?.dimension ?? 768
  const query = theme.pack.queries[0]
  const results = useMemo(
    () => searchChunks(theme, query, presetId, dimension, topK),
    [theme, query, presetId, dimension, topK],
  )
  return (
    <>
      <VectorCanvas
        pack={theme.pack}
        presetId={presetId}
        queryText={query.text}
        results={results}
        executed={executed}
      />
      <ActionBar
        actionLabel="執行檢索"
        onAction={() => {
          setExecuted(true)
          const relevant = results.filter((result) => query.relevantDocumentIds.includes(result.chunk.documentId)).length
          onComplete(
            `Top-${topK} 找到 ${relevant} 個人工標註的相關片段；增加 K 也會擴大雜訊範圍。`,
            { topK },
          )
        }}
      >
        <Stepper label="Top-K" value={topK} min={1} max={6} onChange={(value) => { setExecuted(false); setTopK(value) }} help="什麼是 Top-K？" />
      </ActionBar>
    </>
  )
}

function ContextStage({ theme, onComplete, saved }: StageProps) {
  const query = theme.pack.queries[0]
  const presetId = saved?.presetId ?? 's256-o20'
  const candidates = useMemo(
    () => searchChunks(theme, query, presetId, saved?.dimension ?? 768, 6),
    [theme, query, presetId, saved?.dimension],
  )
  const [selected, setSelected] = useState<string[]>(
    saved?.contextChunkIds.length ? saved.contextChunkIds : candidates.slice(0, 3).map((item) => item.chunk.id),
  )
  const selectedChunks = candidates.filter((item) => selected.includes(item.chunk.id)).map((item) => item.chunk)
  const tokenCount = estimateContextTokens(selectedChunks)
  const toggle = (chunk: ThemeChunk) => {
    setSelected((current) => current.includes(chunk.id)
      ? current.filter((id) => id !== chunk.id)
      : [...current, chunk.id])
  }
  return (
    <>
      <div className="single-stage context-stage">
        <div className="context-question"><span>Query</span><strong>{query.text}</strong></div>
        <div className="context-window">
          <div className="context-window-header">
            <span>Context window</span>
            <strong className={tokenCount > TOKEN_BUDGET ? 'is-over' : ''}>{tokenCount} / {TOKEN_BUDGET} tokens</strong>
          </div>
          <div className="context-candidates">
            {candidates.map((result) => {
              const active = selected.includes(result.chunk.id)
              const document = theme.pack.documents.find((item) => item.id === result.chunk.documentId)
              return (
                <button
                  key={result.chunk.id}
                  className={active ? 'is-selected' : ''}
                  onClick={() => toggle(result.chunk)}
                  aria-pressed={active}
                >
                  <span className="context-check">{active && <CheckIcon width="15" />}</span>
                  <span><strong>{document?.title}</strong><small>{result.chunk.text}</small></span>
                  <b>{result.score.toFixed(3)}</b>
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <ActionBar
        actionLabel="組成 Context"
        actionDisabled={!selected.length || tokenCount > TOKEN_BUDGET}
        onAction={() => {
          const relevant = selectedChunks.filter((chunk) => query.relevantDocumentIds.includes(chunk.documentId)).length
          onComplete(
            `${selected.length} 個片段使用 ${tokenCount} tokens，其中 ${relevant} 個來自人工標註的相關文件。`,
            { contextChunkIds: selected },
          )
        }}
      >
        <div className="budget-explainer">
          <strong>選擇證據</strong>
          <span>保留回答空間，避免讓雜訊填滿 Token 預算。</span>
        </div>
      </ActionBar>
    </>
  )
}

function GenerationStage({ theme, onComplete, saved }: StageProps) {
  const query = theme.pack.queries[0]
  const [mode, setMode] = useState<'no-context' | 'noisy' | 'grounded'>(saved?.generationMode ?? 'grounded')
  const response = mode === 'no-context'
    ? query.generation.noContext
    : mode === 'noisy'
      ? query.generation.noisyContext
      : query.generation.grounded
  const citations = theme.pack.chunks.filter((chunk) => query.generation.citationChunkIds.includes(chunk.id))
  return (
    <>
      <div className="single-stage generation-stage">
        <div className="simulation-label"><InfoIcon width="16" /> 預製教學模擬；瀏覽器未執行 LLM</div>
        <div className="generation-query"><span>你的問題</span><h2>{query.text}</h2></div>
        <article className={`generated-answer mode-${mode}`}>
          <span>模型回答</span>
          <p>{response}</p>
          {mode === 'grounded' && (
            <div className="citation-row">
              {citations.map((chunk) => <button key={chunk.id}>[{chunk.id}]</button>)}
            </div>
          )}
          <div className="answer-quality">
            {mode === 'grounded' ? '陳述可由引用 Chunk 支持' : mode === 'noisy' ? '語氣確定，但證據與結論不一致' : '沒有外部證據，答案只能猜測'}
          </div>
        </article>
      </div>
      <ActionBar
        actionLabel="比較回答"
        onAction={() => onComplete(
          mode === 'grounded' ? '良好 Context 讓回答可以引用並核對來源。' : '這個情境顯示：流暢不代表有根據。',
          { generationMode: mode },
        )}
      >
        <SegmentedControl
          label="Context 情境"
          value={mode}
          options={[
            { value: 'no-context', label: '無 Context' },
            { value: 'noisy', label: '錯誤 Context' },
            { value: 'grounded', label: '良好 Context' },
          ]}
          onChange={setMode}
        />
      </ActionBar>
    </>
  )
}

function DebugStage({ theme, onComplete }: StageProps) {
  const [scenarioIndex, setScenarioIndex] = useState(0)
  const [answer, setAnswer] = useState<'chunking' | 'embedding' | 'retrieval' | 'augmentation'>('retrieval')
  const [revealed, setRevealed] = useState(false)
  const scenario = theme.pack.debugScenarios[scenarioIndex]
  const options = [
    { value: 'chunking' as const, label: 'Chunking' },
    { value: 'embedding' as const, label: 'Embedding' },
    { value: 'retrieval' as const, label: 'Retrieval' },
    { value: 'augmentation' as const, label: 'Augmentation' },
  ]
  return (
    <>
      <div className="single-stage debug-stage">
        <div className="debug-case-nav">
          {theme.pack.debugScenarios.map((item, index) => (
            <button
              key={item.id}
              className={index === scenarioIndex ? 'is-selected' : ''}
              onClick={() => { setScenarioIndex(index); setRevealed(false) }}
              aria-label={`案例 ${index + 1}`}
              aria-pressed={index === scenarioIndex}
            >{index + 1}</button>
          ))}
        </div>
        <article className="debug-card">
          <span>故障症狀</span>
          <h2>{scenario.title}</h2>
          <p>{scenario.symptom}</p>
          {revealed && (
            <div className={`debug-result ${answer === scenario.fault ? 'is-match' : ''}`}>
              <strong>{answer === scenario.fault ? '你找到了主要故障點' : `先檢查 ${scenario.fault}`}</strong>
              <p>{scenario.explanation}</p>
              <small>修復：{scenario.repair}</small>
            </div>
          )}
        </article>
      </div>
      <ActionBar
        actionLabel="套用修復"
        onAction={() => {
          setRevealed(true)
          onComplete(`案例「${scenario.title}」的主要故障位於 ${scenario.fault}；修復應回到該階段驗證輸入輸出。`)
        }}
      >
        <SegmentedControl label="先檢查哪個環節？" value={answer} options={options} onChange={setAnswer} />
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
          {currentMission === 6 && <DebugStage {...stageProps} />}
        </div>
        {feedback && (
          <div className="completion-toast" role="status">
            <CheckIcon />
            <div><strong>已記錄這次觀察</strong><span>{feedback}</span></div>
            {currentMission < 6 ? (
              <Link to={`/theme/${themeId}/mission/${currentMission + 1}`}>下一關</Link>
            ) : (
              <Link to={`/theme/${themeId}/lab`}>進入自由實驗室</Link>
            )}
            <button onClick={() => setFeedback(undefined)} aria-label="關閉提示">×</button>
          </div>
        )}
      </main>
      <TechnicalDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} mission={mission} pack={theme.pack} />
    </div>
  )
}
