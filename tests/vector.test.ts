import { describe, expect, it } from 'vitest'
import { cosineSimilarity, estimateContextTokens, getVector, normalizeVector, searchChunks } from '../src/lib/vector'
import type { LoadedTheme, ThemeChunk, ThemePack } from '../src/types'

function syntheticTheme(): LoadedTheme {
  const vectors = new Float32Array(4 * 768)
  vectors[0] = 1
  vectors[768 + 0] = 0.9
  vectors[768 + 1] = 0.1
  vectors[1536 + 0] = 0.4
  vectors[1536 + 1] = 0.8
  vectors[2304 + 1] = 1
  const chunks: ThemeChunk[] = [
    { id: 'a', documentId: 'd1', presetId: 'p', order: 0, text: 'a', tokenCount: 20, tokenStart: 0, tokenEnd: 20, overlapTokenCount: 0, overlapText: '', tokenPreview: [{ id: 1, piece: 'a' }], vectorOffset: 1, projection: { x: .2, y: .2 } },
    { id: 'b', documentId: 'd2', presetId: 'p', order: 0, text: 'b', tokenCount: 30, tokenStart: 0, tokenEnd: 30, overlapTokenCount: 0, overlapText: '', tokenPreview: [{ id: 2, piece: 'b' }], vectorOffset: 2, projection: { x: .5, y: .5 } },
    { id: 'c', documentId: 'd3', presetId: 'p', order: 0, text: 'c', tokenCount: 40, tokenStart: 0, tokenEnd: 40, overlapTokenCount: 0, overlapText: '', tokenPreview: [{ id: 3, piece: 'c' }], vectorOffset: 3, projection: { x: .8, y: .8 } },
  ]
  const pack = {
    chunks,
    queries: [{ id: 'q', text: 'query', vectorOffset: 0, tokenPreview: [{ id: 4, piece: 'q' }], relevantDocumentIds: ['d1'], generation: { noContext: '', noisyContext: '', grounded: '', insufficient: '', outcomeRules: { groundedMinRelevantDocuments: 1, noisyWhenNoRelevantDocument: true } } }],
  } as unknown as ThemePack
  return { pack, vectors }
}

describe('vector helpers', () => {
  it('正規化向量', () => {
    const vector = normalizeVector([3, 4])
    expect(vector[0]).toBeCloseTo(.6)
    expect(vector[1]).toBeCloseTo(.8)
  })

  it('計算 cosine similarity', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1)
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0)
  })

  it('截取 Matryoshka 維度後重新正規化', () => {
    const theme = syntheticTheme()
    const vector = getVector(theme.vectors, 1, 128)
    expect(vector).toHaveLength(128)
    expect(cosineSimilarity(vector, vector)).toBeCloseTo(1)
  })

  it('Top-K 依分數排序且至少回傳一筆', () => {
    const theme = syntheticTheme()
    const results = searchChunks(theme, theme.pack.queries[0], 'p', 768, 2)
    expect(results.map((result) => result.chunk.id)).toEqual(['a', 'b'])
    expect(results.map((result) => result.rank)).toEqual([1, 2])
    expect(searchChunks(theme, theme.pack.queries[0], 'p', 768, 0)).toHaveLength(1)
  })

  it('Token budget 含每段提示開銷', () => {
    const theme = syntheticTheme()
    expect(estimateContextTokens(theme.pack.chunks.slice(0, 2))).toBe(74)
  })
})
