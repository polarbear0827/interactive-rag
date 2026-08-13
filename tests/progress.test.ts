import { describe, expect, it } from 'vitest'
import {
  createEmptyProgress,
  exportProgressMarkdown,
  isLabUnlocked,
  LEGACY_PROGRESS_KEY,
  loadProgress,
  PROGRESS_KEY,
  saveProgress,
  updateThemeRun,
} from '../src/lib/progress'
import { createPipelineRun } from '../src/lib/pipeline'
import { WORKSTATION_IDS, type ProgressV1, type ThemeManifest } from '../src/types'

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  }
}

const manifest = {
  schemaVersion: 2,
  generatedAt: '2026-08-13',
  model: 'EmbeddingGemma',
  dimensions: 768,
  themes: [{ id: 'demo', title: '測試主題', shortTitle: '測試', description: '', question: '', icon: 'leaf', documentCount: 1, chunkCount: 1, queryCount: 1, dataPath: '', vectorPath: '' }],
} satisfies ThemeManifest

describe('ProgressV2', () => {
  it('用同一份 PipelineRun 保存完整工件狀態與觀察', () => {
    const next = updateThemeRun(createEmptyProgress(), 'demo', (run) => ({
      ...run,
      completed: [1, 2, 3],
      workstation: 4,
      unlockedThrough: 4,
      topK: 4,
      observations: { 3: '觀察文字' },
    }))
    expect(next.themes.demo.run.completed).toEqual([1, 2, 3])
    expect(next.themes.demo.run.topK).toBe(4)
    expect(next.themes.demo.run.observations[3]).toBe('觀察文字')
  })

  it('完成 13 個工作站後才解鎖實驗室', () => {
    const theme = { run: createPipelineRun({ completed: [...WORKSTATION_IDS] }) }
    expect(isLabUnlocked(theme)).toBe(true)
    expect(isLabUnlocked({ run: createPipelineRun({ completed: WORKSTATION_IDS.slice(0, 12) }) })).toBe(false)
  })

  it('V1 遷移保留主題與曾用參數，但建立新的連續 run', () => {
    const legacy: ProgressV1 = {
      version: 1,
      currentThemeId: 'demo',
      updatedAt: '2026-08-01',
      themes: {
        demo: {
          experienced: [1, 2, 3, 4, 5, 6],
          lastMission: 6,
          parameters: { presetId: 's128-o40', dimension: 256, topK: 5, contextChunkIds: ['old'], generationMode: 'grounded' },
          observations: {},
        },
      },
    }
    const storage = memoryStorage({ [LEGACY_PROGRESS_KEY]: JSON.stringify(legacy) })
    const migrated = loadProgress(storage)
    expect(migrated.version).toBe(2)
    expect(migrated.currentThemeId).toBe('demo')
    expect(migrated.themes.demo.run.presetId).toBe('s128-o40')
    expect(migrated.themes.demo.run.dimension).toBe(256)
    expect(migrated.themes.demo.run.topK).toBe(5)
    expect(migrated.themes.demo.run.completed).toEqual([])
    expect(storage.getItem(PROGRESS_KEY)).toContain('"version":2')
  })

  it('儲存版本化 localStorage 並匯出 13 站摘要', () => {
    const storage = memoryStorage()
    const progress = updateThemeRun(createEmptyProgress(), 'demo', (run) => ({ ...run, completed: [1], observations: { 1: '來源完成' } }))
    saveProgress(progress, storage)
    expect(storage.getItem(PROGRESS_KEY)).toContain('"version":2')
    const markdown = exportProgressMarkdown(progress, manifest)
    expect(markdown).toContain('# RAG 工廠｜學習摘要')
    expect(markdown).toContain('已完成工作站：1 / 13')
    expect(markdown).toContain('來源完成')
  })
})
