import { Link } from 'react-router-dom'
import { LibraryIcon } from './Icons'

export function AppHeader() {
  return (
    <header className="app-header">
      <Link className="brand" to="/" aria-label="回到主題選擇">
        <LibraryIcon width="25" height="25" />
        <span>未來知識圖書館</span>
      </Link>
      <span />
      <span />
    </header>
  )
}
