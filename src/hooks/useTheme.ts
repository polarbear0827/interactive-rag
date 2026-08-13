import { useEffect, useState } from 'react'
import { loadTheme } from '../data/loader'
import type { LoadedTheme } from '../types'

export function useTheme(themeId?: string) {
  const [theme, setTheme] = useState<LoadedTheme>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    let active = true
    setTheme(undefined)
    setError(undefined)
    if (!themeId) return
    loadTheme(themeId)
      .then((loaded) => { if (active) setTheme(loaded) })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : '未知錯誤')
      })
    return () => { active = false }
  }, [themeId])
  return { theme, error }
}
