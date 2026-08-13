import { HashRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { LabPage } from './pages/LabPage'
import { FactoryPage } from './pages/FactoryPage'
import { ThemeSelectionPage } from './pages/ThemeSelectionPage'

function LegacyMissionRedirect() {
  const { themeId, missionId } = useParams()
  const mission = Number(missionId ?? 1)
  const station = [1, 1, 5, 7, 11, 12, 13][mission] ?? 1
  return <Navigate to={`/theme/${themeId}/factory/${station}`} replace />
}

export default function App() {
  return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/" element={<ThemeSelectionPage />} />
        <Route path="/theme/:themeId" element={<Navigate to="factory/1" replace />} />
        <Route path="/theme/:themeId/factory" element={<Navigate to="1" replace />} />
        <Route path="/theme/:themeId/factory/:workstationId" element={<FactoryPage />} />
        <Route path="/theme/:themeId/mission/:missionId" element={<LegacyMissionRedirect />} />
        <Route path="/theme/:themeId/lab" element={<LabPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  )
}
