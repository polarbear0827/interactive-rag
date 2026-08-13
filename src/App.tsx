import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { LabPage } from './pages/LabPage'
import { MissionPage } from './pages/MissionPage'
import { ThemeSelectionPage } from './pages/ThemeSelectionPage'

export default function App() {
  return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/" element={<ThemeSelectionPage />} />
        <Route path="/theme/:themeId" element={<Navigate to="mission/1" replace />} />
        <Route path="/theme/:themeId/mission/:missionId" element={<MissionPage />} />
        <Route path="/theme/:themeId/lab" element={<LabPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  )
}
