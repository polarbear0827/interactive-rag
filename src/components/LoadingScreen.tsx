import { LibraryIcon } from './Icons'

export function LoadingScreen({ label = '正在打開向量書庫…' }: { label?: string }) {
  return (
    <main className="status-screen" aria-live="polite">
      <LibraryIcon className="loading-mark" width="40" height="40" />
      <p>{label}</p>
    </main>
  )
}

export function ErrorScreen({ message }: { message: string }) {
  return (
    <main className="status-screen" role="alert">
      <h1>資料沒有成功載入</h1>
      <p>{message}</p>
      <a className="primary-button" href="#/">回到主題選擇</a>
    </main>
  )
}
