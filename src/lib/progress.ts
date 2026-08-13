import type {
  EmbeddingDimension,
  MissionId,
  MissionParameters,
  ProgressV1,
  ThemeManifest,
  ThemeProgress,
} from '../types'

export const PROGRESS_KEY = 'future-knowledge-library:progress:v1'

export const defaultParameters: MissionParameters = {
  presetId: 's256-o20',
  dimension: 768,
  topK: 3,
  contextChunkIds: [],
  generationMode: 'grounded',
}

export function createEmptyProgress(): ProgressV1 {
  return {
    version: 1,
    themes: {},
    updatedAt: new Date(0).toISOString(),
  }
}

export function createThemeProgress(): ThemeProgress {
  return {
    experienced: [],
    lastMission: 1,
    parameters: { ...defaultParameters },
    observations: {},
  }
}

export function loadProgress(storage: Pick<Storage, 'getItem'> = localStorage): ProgressV1 {
  try {
    const raw = storage.getItem(PROGRESS_KEY)
    if (!raw) return createEmptyProgress()
    const value = JSON.parse(raw) as Partial<ProgressV1>
    if (value.version !== 1 || !value.themes) return createEmptyProgress()
    return value as ProgressV1
  } catch {
    return createEmptyProgress()
  }
}

export function saveProgress(
  progress: ProgressV1,
  storage: Pick<Storage, 'setItem'> = localStorage,
): ProgressV1 {
  const next = { ...progress, updatedAt: new Date().toISOString() }
  storage.setItem(PROGRESS_KEY, JSON.stringify(next))
  return next
}

export function clearProgress(storage: Pick<Storage, 'removeItem'> = localStorage) {
  storage.removeItem(PROGRESS_KEY)
}

export function ensureTheme(progress: ProgressV1, themeId: string): ProgressV1 {
  if (progress.themes[themeId]) return progress
  return {
    ...progress,
    currentThemeId: themeId,
    themes: { ...progress.themes, [themeId]: createThemeProgress() },
  }
}

export function markMissionExperienced(
  progress: ProgressV1,
  themeId: string,
  missionId: MissionId,
  observation: string,
  parameters?: Partial<{
    presetId: string
    dimension: EmbeddingDimension
    topK: number
    contextChunkIds: string[]
    generationMode: MissionParameters['generationMode']
  }>,
): ProgressV1 {
  const base = ensureTheme(progress, themeId)
  const theme = base.themes[themeId]
  const experienced = theme.experienced.includes(missionId)
    ? theme.experienced
    : [...theme.experienced, missionId].sort((a, b) => a - b)
  return {
    ...base,
    currentThemeId: themeId,
    themes: {
      ...base.themes,
      [themeId]: {
        ...theme,
        experienced,
        lastMission: missionId,
        parameters: { ...theme.parameters, ...parameters },
        observations: { ...theme.observations, [missionId]: observation },
      },
    },
  }
}

export function isLabUnlocked(themeProgress?: ThemeProgress): boolean {
  return Boolean(themeProgress && themeProgress.experienced.length === 6)
}

export function exportProgressMarkdown(
  progress: ProgressV1,
  manifest: ThemeManifest,
): string {
  const lines = [
    '# 未來知識圖書館｜學習摘要',
    '',
    `匯出時間：${new Date().toLocaleString('zh-TW')}`,
    '',
    '> 本檔案只包含儲存在此瀏覽器的操作紀錄，不包含個人資料或成績。',
    '',
  ]
  for (const entry of manifest.themes) {
    const theme = progress.themes[entry.id]
    if (!theme) continue
    lines.push(`## ${entry.title}`, '')
    lines.push(`- 已體驗關卡：${theme.experienced.length} / 6`)
    lines.push(`- Chunk 設定：${theme.parameters.presetId}`)
    lines.push(`- Embedding 維度：${theme.parameters.dimension}`)
    lines.push(`- Top-K：${theme.parameters.topK}`, '')
    for (const id of theme.experienced) {
      const observation = theme.observations[id]
      if (observation) lines.push(`- 任務 ${id}：${observation}`)
    }
    lines.push('')
  }
  if (lines.length === 6) lines.push('尚未體驗任何主題。', '')
  lines.push('---', '由「未來知識圖書館」在本機產生。')
  return lines.join('\n')
}

export function downloadMarkdown(content: string, filename = 'rag-learning-summary.md') {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
