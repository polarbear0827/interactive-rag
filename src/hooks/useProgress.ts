import { useCallback, useState } from 'react'
import type { MissionId, ProgressV1 } from '../types'
import {
  clearProgress as clearStoredProgress,
  loadProgress,
  markMissionExperienced,
  saveProgress,
} from '../lib/progress'

export function useProgress() {
  const [progress, setProgress] = useState<ProgressV1>(() => loadProgress())

  const completeMission = useCallback(
    (
      themeId: string,
      missionId: MissionId,
      observation: string,
      parameters?: Parameters<typeof markMissionExperienced>[4],
    ) => {
      setProgress((current) =>
        saveProgress(markMissionExperienced(current, themeId, missionId, observation, parameters)),
      )
    },
    [],
  )

  const clearProgress = useCallback(() => {
    clearStoredProgress()
    setProgress(loadProgress())
  }, [])

  return { progress, completeMission, clearProgress }
}
