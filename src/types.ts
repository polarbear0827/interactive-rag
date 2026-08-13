export const DIMENSIONS = [128, 256, 768] as const
export const MISSION_IDS = [1, 2, 3, 4, 5, 6] as const

export type EmbeddingDimension = (typeof DIMENSIONS)[number]
export type MissionId = (typeof MISSION_IDS)[number]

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
  schemaVersion: 1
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
  vectorOffset: number
  projection: { x: number; y: number }
}

export interface GenerationScenario {
  noContext: string
  noisyContext: string
  grounded: string
  citationChunkIds: string[]
}

export interface ThemeQuery {
  id: string
  text: string
  vectorOffset: number
  relevantDocumentIds: string[]
  generation: GenerationScenario
}

export interface DebugScenario {
  id: string
  title: string
  symptom: string
  fault: 'chunking' | 'embedding' | 'retrieval' | 'augmentation'
  explanation: string
  repair: string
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
  schemaVersion: 1
  id: string
  title: string
  shortTitle: string
  description: string
  question: string
  documents: ThemeDocument[]
  presets: ChunkPreset[]
  chunks: ThemeChunk[]
  queries: ThemeQuery[]
  debugScenarios: DebugScenario[]
  embeddingIndex: EmbeddingIndex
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
  experienced: MissionId[]
  lastMission: MissionId
  parameters: MissionParameters
  observations: Partial<Record<MissionId, string>>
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
