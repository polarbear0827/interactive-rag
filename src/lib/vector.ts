import type {
  EmbeddingDimension,
  LoadedTheme,
  SearchResult,
  ThemeChunk,
  ThemeQuery,
} from '../types'

export function normalizeVector(vector: ArrayLike<number>): Float32Array {
  let normSquared = 0
  for (let index = 0; index < vector.length; index += 1) {
    normSquared += vector[index] * vector[index]
  }
  const norm = Math.sqrt(normSquared)
  if (norm === 0) return Float32Array.from(vector)
  return Float32Array.from(vector, (value) => value / norm)
}

export function getVector(
  vectors: Float32Array,
  offset: number,
  dimension: EmbeddingDimension,
): Float32Array {
  const start = offset * 768
  return normalizeVector(vectors.subarray(start, start + dimension))
}

export function cosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length) throw new Error('向量維度必須相同')
  let dot = 0
  let aNorm = 0
  let bNorm = 0
  for (let index = 0; index < a.length; index += 1) {
    dot += a[index] * b[index]
    aNorm += a[index] * a[index]
    bNorm += b[index] * b[index]
  }
  if (aNorm === 0 || bNorm === 0) return 0
  return dot / (Math.sqrt(aNorm) * Math.sqrt(bNorm))
}

export function searchChunks(
  theme: LoadedTheme,
  query: ThemeQuery,
  presetId: string,
  dimension: EmbeddingDimension,
  topK: number,
): SearchResult[] {
  const safeTopK = Math.max(1, Math.floor(topK))
  return rankChunks(theme, query, presetId, dimension).slice(0, safeTopK)
}

export function rankChunks(
  theme: LoadedTheme,
  query: ThemeQuery,
  presetId: string,
  dimension: EmbeddingDimension,
): SearchResult[] {
  const queryVector = getVector(theme.vectors, query.vectorOffset, dimension)
  return theme.pack.chunks
    .filter((chunk) => chunk.presetId === presetId)
    .map((chunk) => ({
      chunk,
      score: cosineSimilarity(
        queryVector,
        getVector(theme.vectors, chunk.vectorOffset, dimension),
      ),
    }))
    .sort((a, b) => b.score - a.score)
    .map((result, index) => ({ ...result, rank: index + 1 }))
}

export function estimateContextTokens(chunks: ThemeChunk[]): number {
  return chunks.reduce((total, chunk) => total + chunk.tokenCount + 12, 0)
}
