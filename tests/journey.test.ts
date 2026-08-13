import { describe, expect, it } from 'vitest'
import { journeyScenes } from '../src/data/journey'

describe('RAG 13 幕教學流程', () => {
  it('完整覆蓋參考流程並按離線、線上排序', () => {
    expect(journeyScenes).toHaveLength(13)
    expect(journeyScenes.map((scene) => scene.id)).toEqual(Array.from({ length: 13 }, (_, index) => index + 1))
    expect(journeyScenes.slice(0, 7).every((scene) => scene.phase === 'indexing')).toBe(true)
    expect(journeyScenes.slice(7).every((scene) => scene.phase === 'query')).toBe(true)
  })

  it('R、A、G 分別落在檢索、增強與生成', () => {
    expect(journeyScenes.filter((scene) => scene.rag).map((scene) => scene.rag)).toEqual(['R', 'A', 'G'])
    expect(journeyScenes.filter((scene) => scene.rag).map((scene) => scene.id)).toEqual([11, 12, 13])
  })

  it('六個主關卡合計涵蓋每一幕', () => {
    expect(new Set(journeyScenes.map((scene) => scene.missionId))).toEqual(new Set([1, 2, 3, 4, 5, 6]))
    expect(journeyScenes.every((scene) => scene.title && scene.subtitle && scene.focus)).toBe(true)
  })
})
