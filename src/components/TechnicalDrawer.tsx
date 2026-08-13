import { useEffect, useRef } from 'react'
import type { MissionDefinition } from '../data/missions'
import type { ThemePack } from '../types'
import { CloseIcon, InfoIcon } from './Icons'

interface TechnicalDrawerProps {
  open: boolean
  onClose: () => void
  mission: MissionDefinition
  pack: ThemePack
}

export function TechnicalDrawer({ open, onClose, mission, pack }: TechnicalDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="drawer-backdrop" onMouseDown={onClose}>
      <aside
        className="technical-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="technical-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="drawer-header">
          <div>
            <span className="drawer-kicker"><InfoIcon width="17" /> 技術透視</span>
            <h2 id="technical-title">{mission.technicalTitle}</h2>
          </div>
          <button ref={closeRef} className="icon-button" onClick={onClose} aria-label="關閉技術透視">
            <CloseIcon />
          </button>
        </div>
        <div className="drawer-content">
          {mission.technicalBody.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          <dl className="technical-facts">
            <div><dt>模型</dt><dd>{pack.embeddingIndex.model}</dd></div>
            <div><dt>索引</dt><dd>{pack.embeddingIndex.vectorCount} × 768 Float32</dd></div>
            <div><dt>搜尋</dt><dd>瀏覽器內精確線性搜尋</dd></div>
          </dl>
          <div className="drawer-note">
            <h3>教學索引 ≠ 正式向量資料庫</h3>
            <p>本專案資料量小，使用 exact search 讓每一步可觀察。正式系統通常還需要持久化、metadata filter、HNSW／IVF 等 ANN 索引，以及權限和更新策略。</p>
          </div>
        </div>
      </aside>
    </div>
  )
}
