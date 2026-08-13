import { describe, expect, it } from 'vitest'
import {
  completeWorkstation,
  createPipelineRun,
  evaluateGeneration,
  setPipelineContext,
  setPipelineDimension,
  setPipelinePreset,
  setPipelineQuery,
  setPipelineTopK,
} from '../src/lib/pipeline'
import type { LoadedTheme, ThemeChunk, ThemePack } from '../src/types'

function chunk(id: string, documentId: string, presetId: string, offset: number): ThemeChunk {
  return { id, documentId, presetId, order: 0, text: id, tokenCount: 20, tokenStart: 0, tokenEnd: 20, overlapTokenCount: 0, overlapText: '', tokenPreview: [{ id: offset, piece: id }], vectorOffset: offset, projection: { x: .5, y: .5 } }
}

function theme(): LoadedTheme {
  const vectors = new Float32Array(8 * 768)
  vectors[0] = 1
  vectors[1] = .1
  vectors[768] = 1
  vectors[2 * 768] = .8; vectors[2 * 768 + 1] = .2
  vectors[3 * 768] = .1; vectors[3 * 768 + 1] = 1
  vectors[4 * 768] = .9; vectors[4 * 768 + 1] = .1
  vectors[5 * 768] = .7; vectors[5 * 768 + 1] = .3
  vectors[6 * 768] = .2; vectors[6 * 768 + 1] = .8
  vectors[7 * 768] = 1
  const chunks = [
    chunk('p1-a', 'relevant-a', 'p1', 1), chunk('p1-b', 'relevant-b', 'p1', 2), chunk('p1-c', 'noise', 'p1', 3),
    chunk('p2-a', 'relevant-a', 'p2', 4), chunk('p2-b', 'relevant-b', 'p2', 5), chunk('p2-c', 'noise', 'p2', 6),
  ]
  return {
    vectors,
    pack: {
      schemaVersion: 2,
      id: 'demo', title: 'demo', shortTitle: 'demo', description: '', question: '', documents: [],
      presets: [
        { id: 'p1', label: '', size: 256, overlap: 20, chunkIds: ['p1-a', 'p1-b', 'p1-c'] },
        { id: 'p2', label: '', size: 128, overlap: 0, chunkIds: ['p2-a', 'p2-b', 'p2-c'] },
      ],
      chunks,
      queries: [{ id: 'q', text: '問題', vectorOffset: 0, tokenPreview: [{ id: 1, piece: '問題' }], relevantDocumentIds: ['relevant-a', 'relevant-b'], generation: { noContext: 'no', noisyContext: 'noise', grounded: 'ground', insufficient: 'insufficient', outcomeRules: { groundedMinRelevantDocuments: 2, noisyWhenNoRelevantDocument: true } } }],
      embeddingIndex: { model: 'test', dimensions: 768, dtype: 'float32-le', vectorCount: 8, vectorFile: '', projection: 'umap-2d', normalized: true },
      tokenizer: { name: 'test', model: 'test', previewLimit: 28, note: '' },
    } satisfies ThemePack,
  }
}

describe('PipelineRunV2', () => {
  it('Chunk preset 一路決定 Embedding／索引／Retrieval 使用的 Chunk IDs', () => {
    const loaded = theme()
    let run = createPipelineRun({ presetId: 'p1' })
    run = setPipelineQuery(loaded, run, 'q')
    expect(run.ranking.every((item) => item.chunkId.startsWith('p1-'))).toBe(true)
    run = setPipelinePreset(loaded, { ...run, completed: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] }, 'p2')
    expect(run.ranking.every((item) => item.chunkId.startsWith('p2-'))).toBe(true)
    expect(run.completed.every((id) => id < 4)).toBe(true)
    expect(run.contextChunkIds).toEqual([])
    expect(run.generationOutcome).toBeUndefined()
  })

  it('切換維度同步重算完整排名並清除下游狀態', () => {
    const loaded = theme()
    const selected = setPipelineQuery(loaded, createPipelineRun({ presetId: 'p1' }), 'q')
    const oldRanking = selected.ranking
    const next = setPipelineDimension(loaded, { ...selected, completed: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], contextChunkIds: ['p1-a'] }, 128)
    expect(next.ranking).not.toBe(oldRanking)
    expect(next.ranking).toHaveLength(3)
    expect(next.completed.every((id) => id < 6)).toBe(true)
    expect(next.contextChunkIds).toEqual([])
  })

  it('Retrieval 的 Top-3 完整自動帶入 A，不必再選一次', () => {
    const loaded = theme()
    let run = setPipelineQuery(loaded, createPipelineRun({ presetId: 'p1' }), 'q')
    run = setPipelineTopK(run, 3)
    const completed = completeWorkstation(loaded, run, 11, 'done')
    expect(completed.contextChunkIds).toEqual(completed.topKChunkIds)
    expect(completed.contextChunkIds).toHaveLength(3)
  })

  it('A 只能移除或排序 Top-K 內的片段', () => {
    const loaded = theme()
    let run = setPipelineQuery(loaded, createPipelineRun({ presetId: 'p1' }), 'q')
    run = completeWorkstation(loaded, setPipelineTopK(run, 2), 11, 'done')
    run = setPipelineContext(run, ['outside', run.topKChunkIds[1], run.topKChunkIds[1]])
    expect(run.contextChunkIds).toEqual([run.topKChunkIds[1]])
  })

  it('G 的回答、引用與資料不足由實際 Context 決定', () => {
    const loaded = theme()
    let run = setPipelineQuery(loaded, createPipelineRun({ presetId: 'p1' }), 'q')
    run = setPipelineTopK(run, 3)
    run = { ...run, contextChunkIds: ['p1-a', 'p1-b'] }
    expect(evaluateGeneration(loaded, run)).toMatchObject({ outcome: 'grounded', answer: 'ground' })
    run = { ...run, contextChunkIds: ['p1-a'] }
    expect(evaluateGeneration(loaded, run)).toMatchObject({ outcome: 'insufficient', answer: 'insufficient' })
    run = { ...run, contextChunkIds: ['p1-c'] }
    expect(evaluateGeneration(loaded, run)).toMatchObject({ outcome: 'noisy', answer: 'noise', citations: [] })
  })
})
