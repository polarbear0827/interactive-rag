import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import {
  ArrowIcon,
  BriefcaseIcon,
  DownloadIcon,
  IslandIcon,
  LeafIcon,
} from '../components/Icons'
import { ErrorScreen, LoadingScreen } from '../components/LoadingScreen'
import { loadManifest } from '../data/loader'
import { useProgress } from '../hooks/useProgress'
import { downloadMarkdown, exportProgressMarkdown, isLabUnlocked } from '../lib/progress'
import type { ThemeManifest, ThemeManifestEntry } from '../types'

function ThemeIcon({ icon }: Pick<ThemeManifestEntry, 'icon'>) {
  if (icon === 'leaf') return <LeafIcon />
  if (icon === 'briefcase') return <BriefcaseIcon />
  return <IslandIcon />
}

export function ThemeSelectionPage() {
  const [manifest, setManifest] = useState<ThemeManifest>()
  const [error, setError] = useState<string>()
  const { progress, clearProgress } = useProgress()
  useEffect(() => {
    loadManifest().then(setManifest).catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : '未知錯誤')
    })
  }, [])
  if (error) return <ErrorScreen message={error} />
  if (!manifest) return <LoadingScreen label="正在整理主題書庫…" />
  return (
    <div className="selection-page">
      <AppHeader />
      <main className="selection-main">
        <div className="selection-intro">
          <h1>選一座知識庫，親手走完 RAG</h1>
          <p>選一份知識庫，讓同一批資料連續通過 13 個 RAG 工廠工作站。所有檢索都在你的瀏覽器內完成。</p>
        </div>
        <div className="theme-list" aria-label="可選主題">
          {manifest.themes.map((entry, index) => {
            const themeProgress = progress.themes[entry.id]
            const completed = themeProgress?.run.completed.length ?? 0
            const startStation = themeProgress?.run.workstation ?? 1
            return (
              <article className="theme-row" key={entry.id}>
                <div className="theme-number">0{index + 1}</div>
                <div className="theme-icon"><ThemeIcon icon={entry.icon} /></div>
                <div className="theme-copy">
                  <h2>{entry.title}</h2>
                  <p>{entry.description}</p>
                  <div className="theme-meta">
                    <span>{entry.documentCount} 份文件</span>
                    <span>{entry.chunkCount} 個預先建立 Chunks</span>
                    <span>{entry.queryCount} 組查詢</span>
                  </div>
                </div>
                <div className="theme-progress">
                  <span>{completed ? `已完成 ${completed} / 13` : '約 35–45 分鐘'}</span>
                  <div><i style={{ width: `${completed / 13 * 100}%` }} /></div>
                </div>
                <Link className="theme-enter" to={`/theme/${entry.id}/factory/${startStation}`}>
                  {completed ? '繼續組裝' : '啟動工廠'} <ArrowIcon />
                </Link>
                {isLabUnlocked(themeProgress) && (
                  <Link className="lab-shortcut" to={`/theme/${entry.id}/lab`}>自由實驗室</Link>
                )}
              </article>
            )
          })}
        </div>
        <footer className="selection-footer">
          <div>
            <strong>你的紀錄只留在這台裝置</strong>
            <span>沒有帳號、沒有成績，也不會上傳操作資料。</span>
          </div>
          <div className="footer-actions">
            <button onClick={() => downloadMarkdown(exportProgressMarkdown(progress, manifest))}>
              <DownloadIcon width="18" /> 匯出 Markdown
            </button>
            <button
              onClick={() => {
                if (window.confirm('確定清除這台裝置上的所有學習紀錄？此操作無法復原。')) clearProgress()
              }}
            >
              清除紀錄
            </button>
          </div>
        </footer>
      </main>
    </div>
  )
}
