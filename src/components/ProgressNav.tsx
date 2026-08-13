import { NavLink } from 'react-router-dom'
import { missions } from '../data/missions'
import type { MissionId } from '../types'
import { CheckIcon } from './Icons'

interface ProgressNavProps {
  themeId: string
  current: MissionId
  experienced: MissionId[]
}

export function ProgressNav({ themeId, current, experienced }: ProgressNavProps) {
  return (
    <nav className="progress-nav" aria-label="RAG 任務進度">
      {missions.map((mission, index) => {
        const complete = experienced.includes(mission.id)
        return (
          <div className="progress-item-wrap" key={mission.id}>
            {index > 0 && <span className="progress-line" aria-hidden="true" />}
            <NavLink
              to={`/theme/${themeId}/mission/${mission.id}`}
              className={`progress-item ${current === mission.id ? 'is-current' : ''} ${complete ? 'is-complete' : ''}`}
              aria-label={`任務 ${mission.id}：${mission.shortLabel}${complete ? '，已體驗' : ''}`}
              title={`任務 ${mission.id}：${mission.title}`}
            >
              <span className="progress-dot">
                {complete && current !== mission.id ? <CheckIcon width="14" height="14" /> : mission.id}
              </span>
              {current === mission.id && <span className="progress-label">{mission.id} {mission.shortLabel}</span>}
            </NavLink>
          </div>
        )
      })}
    </nav>
  )
}
