import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { ArrowIcon, LibraryIcon } from '../components/Icons'
import { ErrorScreen, LoadingScreen } from '../components/LoadingScreen'
import { VectorCanvas } from '../components/VectorCanvas'
import { useProgress } from '../hooks/useProgress'
import { useTheme } from '../hooks/useTheme'
import { isLabUnlocked } from '../lib/progress'
import { searchChunks } from '../lib/vector'
import type { EmbeddingDimension } from '../types'

interface LabSettings {
  presetId: string
  dimension: EmbeddingDimension
  topK: number
}

function SettingPanel({
  label,
  value,
  onChange,
}: {
  label: string
  value: LabSettings
  onChange: (settings: LabSettings) => void
}) {
  return (
    <section className="lab-setting-panel">
      <h2>{label}</h2>
      <label>
        <span>Chunk preset</span>
        <select value={value.presetId} onChange={(event) => onChange({ ...value, presetId: event.target.value })}>
          <option value="s128-o0">128 · 0%</option>
          <option value="s128-o20">128 · 20%</option>
          <option value="s256-o20">256 · 20%</option>
          <option value="s512-o0">512 · 0%</option>
        </select>
      </label>
      <label>
        <span>Embedding</span>
        <select value={value.dimension} onChange={(event) => onChange({ ...value, dimension: Number(event.target.value) as EmbeddingDimension })}>
          <option value="128">128D</option><option value="256">256D</option><option value="768">768D</option>
        </select>
      </label>
      <label>
        <span>Top-K</span>
        <input type="range" min="1" max="6" value={value.topK} onChange={(event) => onChange({ ...value, topK: Number(event.target.value) })} />
        <output>{value.topK}</output>
      </label>
    </section>
  )
}

export function LabPage() {
  const { themeId } = useParams()
  const { theme, error } = useTheme(themeId)
  const { progress } = useProgress()
  const [queryIndex, setQueryIndex] = useState(0)
  const [left, setLeft] = useState<LabSettings>({ presetId: 's256-o20', dimension: 768, topK: 3 })
  const [right, setRight] = useState<LabSettings>({ presetId: 's128-o0', dimension: 128, topK: 5 })
  if (!themeId) return <Navigate to="/" replace />
  if (error) return <ErrorScreen message={error} />
  if (!theme) return <LoadingScreen />
  const unlocked = isLabUnlocked(progress.themes[themeId])
  if (!unlocked) {
    return (
      <div className="lab-locked-page">
        <AppHeader />
        <main className="lab-locked">
          <LibraryIcon width="42" height="42" />
          <h1>自由實驗室尚未開放</h1>
          <p>讓同一份資料完成 13 個 RAG 工廠工作站後，就能把參數放在一起自由比較。</p>
          <Link className="primary-button" to={`/theme/${themeId}/factory/1`}>從來源工作站開始 <ArrowIcon /></Link>
        </main>
      </div>
    )
  }
  const query = theme.pack.queries[queryIndex]
  const leftResults = searchChunks(theme, query, left.presetId, left.dimension, left.topK)
  const rightResults = searchChunks(theme, query, right.presetId, right.dimension, right.topK)
  const overlap = leftResults.filter((result) => rightResults.some((other) => other.chunk.documentId === result.chunk.documentId)).length
  return (
    <div className="lab-page">
      <AppHeader />
      <main className="lab-main">
        <div className="lab-header">
          <div><p>{theme.pack.shortTitle}</p><h1>自由實驗室</h1></div>
          <label>比較查詢
            <select value={queryIndex} onChange={(event) => setQueryIndex(Number(event.target.value))}>
              {theme.pack.queries.map((item, index) => <option key={item.id} value={index}>{item.text}</option>)}
            </select>
          </label>
          <Link to={`/theme/${themeId}/factory/${progress.themes[themeId]?.run.workstation ?? 13}`}>回到 RAG 工廠</Link>
        </div>
        <div className="lab-grid">
          <SettingPanel label="設定 A" value={left} onChange={setLeft} />
          <div className="lab-canvas">
            <VectorCanvas pack={theme.pack} presetId={left.presetId} queryText={query.text} results={leftResults} comparisonResults={rightResults} />
            <div className="lab-legend"><span><i /> 設定 A</span><span><i className="is-b" /> 設定 B 也命中</span><strong>相同文件 {overlap} 個</strong></div>
          </div>
          <SettingPanel label="設定 B" value={right} onChange={setRight} />
        </div>
      </main>
    </div>
  )
}
