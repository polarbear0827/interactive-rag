import { Link } from 'react-router-dom'
import type { MissionId } from '../types'
import { EyeIcon, LibraryIcon } from './Icons'
import { ProgressNav } from './ProgressNav'

interface AppHeaderProps {
  themeId?: string
  currentMission?: MissionId
  experienced?: MissionId[]
  onTechnical?: () => void
}

export function AppHeader({ themeId, currentMission, experienced = [], onTechnical }: AppHeaderProps) {
  const hasProgress = Boolean(themeId && currentMission)
  return (
    <header className={`app-header${hasProgress ? ' has-progress' : ''}`}>
      <Link className="brand" to="/" aria-label="回到主題選擇">
        <LibraryIcon width="25" height="25" />
        <span>未來知識圖書館</span>
      </Link>
      {themeId && currentMission ? (
        <ProgressNav themeId={themeId} current={currentMission} experienced={experienced} />
      ) : <span />}
      {onTechnical ? (
        <button className="technical-button" onClick={onTechnical} aria-label="技術透視">
          <EyeIcon width="20" height="20" />
          <span>技術透視</span>
        </button>
      ) : <span />}
    </header>
  )
}
