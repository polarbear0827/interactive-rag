import { describe, expect, it } from 'vitest'
import { createEmptyProgress, exportProgressMarkdown, isLabUnlocked, markMissionExperienced, PROGRESS_KEY, saveProgress } from '../src/lib/progress'
import type { ThemeManifest } from '../src/types'

function memoryStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  }
}

const manifest = {
  schemaVersion: 1,
  generatedAt: '2026-08-13',
  model: 'EmbeddingGemma',
  dimensions: 768,
  themes: [{ id: 'demo', title: '測試主題', shortTitle: '測試', description: '', question: '', icon: 'leaf', documentCount: 1, chunkCount: 1, queryCount: 1, dataPath: '', vectorPath: '' }],
} satisfies ThemeManifest

describe('progress', () => {
  it('記錄任務、參數與觀察', () => {
    const next = markMissionExperienced(createEmptyProgress(), 'demo', 3, '觀察文字', { topK: 4 })
    expect(next.themes.demo.experienced).toEqual([3])
    expect(next.themes.demo.parameters.topK).toBe(4)
    expect(next.themes.demo.observations[3]).toBe('觀察文字')
  })

  it('六關完成後解鎖實驗室', () => {
    let progress = createEmptyProgress()
    for (const mission of [1, 2, 3, 4, 5, 6] as const) progress = markMissionExperienced(progress, 'demo', mission, 'done')
    expect(isLabUnlocked(progress.themes.demo)).toBe(true)
  })

  it('儲存版本化 localStorage 並匯出可讀 Markdown', () => {
    const storage = memoryStorage()
    const progress = markMissionExperienced(createEmptyProgress(), 'demo', 1, '切塊完成')
    saveProgress(progress, storage)
    expect(storage.getItem(PROGRESS_KEY)).toContain('"version":1')
    const markdown = exportProgressMarkdown(progress, manifest)
    expect(markdown).toContain('# 未來知識圖書館｜學習摘要')
    expect(markdown).toContain('## 測試主題')
    expect(markdown).toContain('切塊完成')
  })
})
