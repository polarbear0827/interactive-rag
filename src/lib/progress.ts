import type {
  EmbeddingDimension,
  PipelineRunV2,
  ProgressV1,
  ProgressV2,
  ThemeManifest,
  ThemeProgressV2,
} from '../types'
import { createPipelineRun } from './pipeline'

export const PROGRESS_KEY = 'future-knowledge-library:progress:v2'
export const LEGACY_PROGRESS_KEY = 'future-knowledge-library:progress:v1'

export function createEmptyProgress(): ProgressV2 {
  return {
    version: 2,
    themes: {},
    updatedAt: new Date(0).toISOString(),
  }
}

export function createThemeProgress(overrides: Partial<PipelineRunV2> = {}): ThemeProgressV2 {
  return { run: createPipelineRun(overrides) }
}

function migrateV1(legacy: ProgressV1): ProgressV2 {
  const themes = Object.fromEntries(
    Object.entries(legacy.themes).map(([themeId, theme]) => [
      themeId,
      createThemeProgress({
        presetId: theme.parameters.presetId,
        dimension: theme.parameters.dimension,
        topK: theme.parameters.topK,
      }),
    ]),
  )
  return {
    version: 2,
    currentThemeId: legacy.currentThemeId,
    themes,
    updatedAt: new Date().toISOString(),
  }
}

export function loadProgress(
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): ProgressV2 {
  try {
    const raw = storage.getItem(PROGRESS_KEY)
    if (raw) {
      const value = JSON.parse(raw) as Partial<ProgressV2>
      if (value.version === 2 && value.themes) return value as ProgressV2
    }
    const legacyRaw = storage.getItem(LEGACY_PROGRESS_KEY)
    if (!legacyRaw) return createEmptyProgress()
    const legacy = JSON.parse(legacyRaw) as ProgressV1
    if (legacy.version !== 1 || !legacy.themes) return createEmptyProgress()
    const migrated = migrateV1(legacy)
    storage.setItem(PROGRESS_KEY, JSON.stringify(migrated))
    return migrated
  } catch {
    return createEmptyProgress()
  }
}

export function saveProgress(
  progress: ProgressV2,
  storage: Pick<Storage, 'setItem'> = localStorage,
): ProgressV2 {
  const next = { ...progress, updatedAt: new Date().toISOString() }
  storage.setItem(PROGRESS_KEY, JSON.stringify(next))
  return next
}

export function clearProgress(storage: Pick<Storage, 'removeItem'> = localStorage) {
  storage.removeItem(PROGRESS_KEY)
  storage.removeItem(LEGACY_PROGRESS_KEY)
}

export function ensureTheme(progress: ProgressV2, themeId: string): ProgressV2 {
  if (progress.themes[themeId]) {
    return progress.currentThemeId === themeId ? progress : { ...progress, currentThemeId: themeId }
  }
  return {
    ...progress,
    currentThemeId: themeId,
    themes: { ...progress.themes, [themeId]: createThemeProgress() },
  }
}

export function updateThemeRun(
  progress: ProgressV2,
  themeId: string,
  updater: (run: PipelineRunV2) => PipelineRunV2,
): ProgressV2 {
  const base = ensureTheme(progress, themeId)
  const run = updater(base.themes[themeId].run)
  return {
    ...base,
    currentThemeId: themeId,
    themes: { ...base.themes, [themeId]: { run } },
  }
}

export function isLabUnlocked(themeProgress?: ThemeProgressV2): boolean {
  return Boolean(themeProgress && themeProgress.run.completed.length === 13)
}

export function exportProgressMarkdown(progress: ProgressV2, manifest: ThemeManifest): string {
  const lines = [
    '# RAG 工廠｜學習摘要',
    '',
    `匯出時間：${new Date().toLocaleString('zh-TW')}`,
    '',
    '> 本檔案只包含儲存在此瀏覽器的操作紀錄，不包含個人資料或成績。',
    '',
  ]
  for (const entry of manifest.themes) {
    const theme = progress.themes[entry.id]
    if (!theme) continue
    const run = theme.run
    lines.push(`## ${entry.title}`, '')
    lines.push(`- 已完成工作站：${run.completed.length} / 13`)
    lines.push(`- Chunk 設定：${run.presetId}`)
    lines.push(`- Embedding 維度：${run.dimension}D`)
    lines.push(`- 問題：${run.queryId ?? '尚未選擇'}`)
    lines.push(`- Top-K：${run.topK}`)
    lines.push(`- Context：${run.contextChunkIds.length} 段`, '')
    for (const id of run.completed) {
      const observation = run.observations[id]
      if (observation) lines.push(`- 工作站 ${id}：${observation}`)
    }
    lines.push('')
  }
  if (lines.length === 6) lines.push('尚未體驗任何主題。', '')
  lines.push('---', '由「RAG 工廠」在本機產生。')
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

export function legacyParameters(
  presetId = 's256-o20',
  dimension: EmbeddingDimension = 768,
  topK = 3,
) {
  return { presetId, dimension, topK }
}
