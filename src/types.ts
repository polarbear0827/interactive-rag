export const DIMENSIONS = [128, 256, 768] as const
export const WORKSTATION_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] as const

export type EmbeddingDimension = (typeof DIMENSIONS)[number]
export type WorkstationId = (typeof WORKSTATION_IDS)[number]
type LegacyMissionId = 1 | 2 | 3 | 4 | 5 | 6

export interface ThemeManifestEntry {
  id: string
  title: string
  shortTitle: string
  description: string
  question: string
  icon: 'leaf' | 'briefcase' | 'island'
  documentCount: number
  chunkCount: number
  queryCount: number
  dataPath: string
  vectorPath: string
}

export interface ThemeManifest {
  schemaVersion: 2
  generatedAt: string
  model: string
  dimensions: 768
  themes: ThemeManifestEntry[]
}

export interface SourceAttribution {
  label: string
  url?: string
  license: string
  accessedAt: string
}

export interface ThemeDocument {
  id: string
  title: string
  category: string
  paragraphs: string[]
  source: SourceAttribution
}

export interface ChunkPreset {
  id: string
  label: string
  size: 128 | 256 | 512
  overlap: 0 | 10 | 20 | 30 | 40
  chunkIds: string[]
}

export interface ThemeChunk {
  id: string
  documentId: string
  presetId: string
  order: number
  text: string
  tokenCount: number
  tokenStart: number
  tokenEnd: number
  overlapTokenCount: number
  overlapText: string
  tokenPreview: TokenPreview[]
  vectorOffset: number
  projection: { x: number; y: number }
}

export interface GenerationScenario {
  noContext: string
  noisyContext: string
  grounded: string
  insufficient: string
  outcomeRules: {
    groundedMinRelevantDocuments: number
    noisyWhenNoRelevantDocument: true
  }
}

export interface TokenPreview {
  id: number
  piece: string
}

export interface ThemeQuery {
  id: string
  text: string
  vectorOffset: number
  tokenPreview: TokenPreview[]
  relevantDocumentIds: string[]
  generation: GenerationScenario
}

export interface EmbeddingIndex {
  model: string
  dimensions: 768
  dtype: 'float32-le'
  vectorCount: number
  vectorFile: string
  projection: 'umap-2d'
  normalized: true
}

export interface ThemePack {
  schemaVersion: 2
  id: string
  title: string
  shortTitle: string
  description: string
  question: string
  documents: ThemeDocument[]
  presets: ChunkPreset[]
  chunks: ThemeChunk[]
  queries: ThemeQuery[]
  embeddingIndex: EmbeddingIndex
  tokenizer: {
    name: string
    model: string
    previewLimit: number
    note: string
  }
}

export interface LoadedTheme {
  pack: ThemePack
  vectors: Float32Array
}

export interface MissionParameters {
  presetId: string
  dimension: EmbeddingDimension
  topK: number
  contextChunkIds: string[]
  generationMode: 'no-context' | 'noisy' | 'grounded'
}

export interface ThemeProgress {
  experienced: LegacyMissionId[]
  lastMission: LegacyMissionId
  parameters: MissionParameters
  observations: Partial<Record<LegacyMissionId, string>>
}

export interface ProgressV1 {
  version: 1
  currentThemeId?: string
  themes: Record<string, ThemeProgress>
  updatedAt: string
}

export interface SearchResult {
  chunk: ThemeChunk
  score: number
  rank: number
}

export interface RankedChunkSnapshot {
  chunkId: string
  score: number
  rank: number
}

export type GenerationOutcome = 'grounded' | 'insufficient' | 'noisy'

export interface PipelineRunV2 {
  version: 2
  workstation: WorkstationId
  unlockedThrough: WorkstationId
  completed: WorkstationId[]
  presetId: string
  dimension: EmbeddingDimension
  queryId?: string
  ranking: RankedChunkSnapshot[]
  topK: number
  topKChunkIds: string[]
  contextChunkIds: string[]
  generationOutcome?: GenerationOutcome
  observations: Partial<Record<WorkstationId, string>>
  updatedAt: string
}

export interface ThemeProgressV2 {
  run: PipelineRunV2
}

export interface ProgressV2 {
  version: 2
  currentThemeId?: string
  themes: Record<string, ThemeProgressV2>
  updatedAt: string
}
