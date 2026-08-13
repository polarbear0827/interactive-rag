import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const dataRoot = resolve(root, 'public/data')
const manifest = JSON.parse(await readFile(resolve(dataRoot, 'manifest.json'), 'utf8'))

if (manifest.schemaVersion !== 1 || manifest.dimensions !== 768) {
  throw new Error('manifest schema 或 dimensions 錯誤')
}

for (const entry of manifest.themes) {
  const directory = resolve(dataRoot, 'themes', entry.id)
  const pack = JSON.parse(await readFile(resolve(directory, 'theme.json'), 'utf8'))
  const validation = JSON.parse(await readFile(resolve(directory, 'validation.json'), 'utf8'))
  const bytes = await readFile(resolve(directory, 'vectors.bin'))
  if (bytes.byteLength !== pack.embeddingIndex.vectorCount * 768 * 4) {
    throw new Error(`${entry.id}: vectors.bin 長度不符`)
  }
  const chunkIds = new Set(pack.chunks.map((chunk) => chunk.id))
  if (chunkIds.size !== pack.chunks.length || pack.chunks.some((chunk) => !chunk.text.trim())) {
    throw new Error(`${entry.id}: Chunk ID 重複或文字為空`)
  }
  const maxOffset = Math.max(
    ...pack.chunks.map((chunk) => chunk.vectorOffset),
    ...pack.queries.map((query) => query.vectorOffset),
  )
  if (maxOffset >= pack.embeddingIndex.vectorCount) {
    throw new Error(`${entry.id}: vectorOffset 超出索引`)
  }
  if (!validation.allVectorsNormalized || validation.queries.some((query) => !query.relevantHitAt3)) {
    throw new Error(`${entry.id}: 向量正規化或 Top-3 relevance 驗證失敗`)
  }
  for (const preset of pack.presets) {
    if (preset.chunkIds.some((id) => !chunkIds.has(id))) throw new Error(`${entry.id}: preset 引用不存在的 Chunk`)
  }
  console.log(`${entry.id}: ${pack.documents.length} docs · ${pack.chunks.length} chunks · ${pack.embeddingIndex.vectorCount} vectors ✓`)
}
