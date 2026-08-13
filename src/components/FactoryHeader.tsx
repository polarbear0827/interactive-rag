import { Link } from 'react-router-dom'
import type { PipelineRunV2, WorkstationId } from '../types'
import { WORKSTATION_IDS } from '../types'
import { EyeIcon, LibraryIcon } from './Icons'

const labels = ['來源', '切塊', '大小', '重疊', 'Token', '向量', '索引', '提問', 'Q 向量', '相似度', 'R', 'A', 'G']

export function FactoryHeader({
  themeId,
  station,
  run,
  onTechnical,
}: {
  themeId: string
  station: WorkstationId
  run: PipelineRunV2
  onTechnical: () => void
}) {
  return (
    <header className="factory-header">
      <Link className="brand" to="/" aria-label="回到主題選擇">
        <LibraryIcon width="25" height="25" />
        <span>RAG 工廠</span>
      </Link>
      <nav className="factory-progress" aria-label="RAG 工廠工作站">
        {WORKSTATION_IDS.map((id, index) => {
          const unlocked = id <= run.unlockedThrough
          const completed = run.completed.includes(id)
          return (
            <span className="factory-progress-wrap" key={id}>
              {index > 0 && <i />}
              {unlocked ? (
                <Link
                  to={`/theme/${themeId}/factory/${id}`}
                  className={`${id === station ? 'is-current' : ''}${completed ? ' is-complete' : ''}`}
                  aria-current={id === station ? 'step' : undefined}
                  title={`${id}. ${labels[index]}`}
                >
                  <b>{completed && id !== station ? '✓' : id}</b><small>{labels[index]}</small>
                </Link>
              ) : (
                <span className="is-locked" aria-label={`工作站 ${id} 尚未解鎖`}>
                  <b>{id}</b><small>{labels[index]}</small>
                </span>
              )}
            </span>
          )
        })}
      </nav>
      <button className="technical-button" onClick={onTechnical} aria-label="開啟技術透視">
        <EyeIcon width="20" height="20" /><span>技術透視</span>
      </button>
    </header>
  )
}
