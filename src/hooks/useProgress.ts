import { useCallback, useState } from 'react'
import type { PipelineRunV2, ProgressV2 } from '../types'
import {
  clearProgress as clearStoredProgress,
  loadProgress,
  saveProgress,
  updateThemeRun,
} from '../lib/progress'

export function useProgress() {
  const [progress, setProgress] = useState<ProgressV2>(() => loadProgress())

  const updateRun = useCallback(
    (themeId: string, updater: (run: PipelineRunV2) => PipelineRunV2) => {
      let savedRun: PipelineRunV2 | undefined
      setProgress((current) => {
        const next = updateThemeRun(current, themeId, (run) => {
          savedRun = updater(run)
          return savedRun
        })
        return saveProgress(next)
      })
      return savedRun
    },
    [],
  )

  const clearProgress = useCallback(() => {
    clearStoredProgress()
    setProgress(loadProgress())
  }, [])

  return { progress, updateRun, clearProgress }
}
