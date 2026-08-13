import type {
  EmbeddingDimension,
  GenerationOutcome,
  LoadedTheme,
  PipelineRunV2,
  RankedChunkSnapshot,
  ThemeChunk,
  ThemeQuery,
  WorkstationId,
} from '../types'
import { WORKSTATION_IDS } from '../types'
import { rankChunks } from './vector'

const DEFAULT_PRESET = 's256-o20'

export function createPipelineRun(overrides: Partial<PipelineRunV2> = {}): PipelineRunV2 {
  return {
    version: 2,
    workstation: 1,
    unlockedThrough: 1,
    completed: [],
    presetId: DEFAULT_PRESET,
    dimension: 768,
    ranking: [],
    topK: 3,
    topKChunkIds: [],
    contextChunkIds: [],
    observations: {},
    updatedAt: new Date(0).toISOString(),
    ...overrides,
  }
}

function snapshots(theme: LoadedTheme, run: PipelineRunV2): RankedChunkSnapshot[] {
  const query = theme.pack.queries.find((item) => item.id === run.queryId)
  if (!query) return []
  return rankChunks(theme, query, run.presetId, run.dimension).map(({ chunk, score, rank }) => ({
    chunkId: chunk.id,
    score,
    rank,
  }))
}

function withRanking(theme: LoadedTheme, run: PipelineRunV2): PipelineRunV2 {
  const ranking = snapshots(theme, run)
  return {
    ...run,
    ranking,
    topKChunkIds: ranking.slice(0, run.topK).map((item) => item.chunkId),
  }
}

export function invalidateFrom(run: PipelineRunV2, station: WorkstationId): PipelineRunV2 {
  return {
    ...run,
    completed: run.completed.filter((id) => id < station),
    contextChunkIds: station <= 11 ? [] : run.contextChunkIds,
    generationOutcome: undefined,
  }
}

export function setPipelinePreset(
  theme: LoadedTheme,
  run: PipelineRunV2,
  presetId: string,
  station: 3 | 4 = 4,
): PipelineRunV2 {
  if (!theme.pack.presets.some((preset) => preset.id === presetId)) return run
  return withRanking(theme, invalidateFrom({ ...run, presetId }, station))
}

export function setPipelineDimension(
  theme: LoadedTheme,
  run: PipelineRunV2,
  dimension: EmbeddingDimension,
): PipelineRunV2 {
  return withRanking(theme, invalidateFrom({ ...run, dimension }, 6))
}

export function setPipelineQuery(
  theme: LoadedTheme,
  run: PipelineRunV2,
  queryId: string,
): PipelineRunV2 {
  if (!theme.pack.queries.some((query) => query.id === queryId)) return run
  return withRanking(theme, invalidateFrom({ ...run, queryId }, 8))
}

export function setPipelineTopK(run: PipelineRunV2, topK: number): PipelineRunV2 {
  const safeTopK = Math.max(1, Math.min(6, Math.floor(topK)))
  const next = invalidateFrom({ ...run, topK: safeTopK }, 11)
  return {
    ...next,
    topKChunkIds: next.ranking.slice(0, safeTopK).map((item) => item.chunkId),
  }
}

export function inheritTopKAsContext(run: PipelineRunV2): PipelineRunV2 {
  return { ...run, contextChunkIds: [...run.topKChunkIds], generationOutcome: undefined }
}

export function setPipelineContext(run: PipelineRunV2, ids: string[]): PipelineRunV2 {
  const allowed = new Set(run.topKChunkIds)
  const unique = [...new Set(ids)].filter((id) => allowed.has(id))
  return invalidateFrom({ ...run, contextChunkIds: unique }, 12)
}

export function evaluateGeneration(
  theme: LoadedTheme,
  run: PipelineRunV2,
): { outcome: GenerationOutcome; answer: string; citations: ThemeChunk[] } {
  const query = theme.pack.queries.find((item) => item.id === run.queryId)
  if (!query) {
    return { outcome: 'insufficient', answer: '尚未選擇問題，無法生成有根據的回答。', citations: [] }
  }
  const chunks = run.contextChunkIds
    .map((id) => theme.pack.chunks.find((chunk) => chunk.id === id))
    .filter((chunk): chunk is ThemeChunk => Boolean(chunk))
  const relevantIds = new Set(query.relevantDocumentIds)
  const citations = chunks.filter((chunk) => relevantIds.has(chunk.documentId))
  const coveredDocuments = new Set(citations.map((chunk) => chunk.documentId))
  const targetCoverage = query.generation.outcomeRules?.groundedMinRelevantDocuments
    ?? Math.min(2, query.relevantDocumentIds.length)
  let outcome: GenerationOutcome = 'insufficient'
  if (citations.length === 0) outcome = 'noisy'
  else if (coveredDocuments.size >= targetCoverage) outcome = 'grounded'
  const answer = outcome === 'grounded'
    ? query.generation.grounded
    : outcome === 'noisy'
      ? query.generation.noisyContext
      : query.generation.insufficient
  return { outcome, answer, citations: citations.slice(0, 3) }
}

export function completeWorkstation(
  theme: LoadedTheme,
  run: PipelineRunV2,
  station: WorkstationId,
  observation: string,
): PipelineRunV2 {
  let next = run
  if (station === 11) next = inheritTopKAsContext(next)
  if (station === 13) next = { ...next, generationOutcome: evaluateGeneration(theme, next).outcome }
  const completed = next.completed.includes(station)
    ? next.completed
    : [...next.completed, station].sort((a, b) => a - b)
  const nextStation = Math.min(13, station + 1) as WorkstationId
  return {
    ...next,
    completed,
    observations: { ...next.observations, [station]: observation },
    unlockedThrough: Math.max(next.unlockedThrough, nextStation) as WorkstationId,
    workstation: nextStation,
    updatedAt: new Date().toISOString(),
  }
}

export function normalizePipelineRun(theme: LoadedTheme, candidate: PipelineRunV2): PipelineRunV2 {
  const presetId = theme.pack.presets.some((item) => item.id === candidate.presetId)
    ? candidate.presetId
    : DEFAULT_PRESET
  const queryId = candidate.queryId && theme.pack.queries.some((item) => item.id === candidate.queryId)
    ? candidate.queryId
    : undefined
  const completed = candidate.completed.filter((id): id is WorkstationId => WORKSTATION_IDS.includes(id))
  const normalized = createPipelineRun({ ...candidate, presetId, queryId, completed })
  const ranked = withRanking(theme, normalized)
  const allowed = new Set(ranked.topKChunkIds)
  return {
    ...ranked,
    contextChunkIds: normalized.contextChunkIds.filter((id) => allowed.has(id)),
  }
}

export function selectedQuery(theme: LoadedTheme, run: PipelineRunV2): ThemeQuery | undefined {
  return theme.pack.queries.find((item) => item.id === run.queryId)
}
