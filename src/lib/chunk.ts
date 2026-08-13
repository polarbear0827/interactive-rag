export function estimateTokens(text: string): number {
  const cjk = text.match(/[\u3400-\u9fff]/g)?.length ?? 0
  const latinWords = text.match(/[A-Za-z0-9]+/g)?.length ?? 0
  return cjk + latinWords
}

export interface ChunkSegment {
  text: string
  overlapText: string
  uniqueText: string
  tokenCount: number
  overlapCount: number
}

function tokenUnits(text: string): string[] {
  return text.match(/[\u3400-\u9fff]|[A-Za-z0-9]+|[^\s]/g) ?? []
}

function joinUnits(units: string[]): string {
  return units.reduce((text, unit, index) => {
    const previous = units[index - 1]
    const needsSpace = index > 0 && /[A-Za-z0-9]/.test(previous) && /[A-Za-z0-9]/.test(unit)
    return `${text}${needsSpace ? ' ' : ''}${unit}`
  }, '')
}

export function splitIntoChunkSegments(text: string, size: number, overlapPercent: number): ChunkSegment[] {
  if (size <= 0) throw new Error('Chunk 大小必須大於 0')
  const units = tokenUnits(text)
  const overlapCount = Math.floor(size * Math.max(0, Math.min(80, overlapPercent)) / 100)
  const step = Math.max(1, size - overlapCount)
  const chunks: ChunkSegment[] = []
  for (let start = 0; start < units.length; start += step) {
    const selected = units.slice(start, start + size)
    if (!selected.length) break
    const repeated = start === 0 ? [] : selected.slice(0, overlapCount)
    const unique = selected.slice(repeated.length)
    chunks.push({
      text: joinUnits(selected),
      overlapText: joinUnits(repeated),
      uniqueText: joinUnits(unique),
      tokenCount: selected.length,
      overlapCount: repeated.length,
    })
    if (start + size >= units.length) break
  }
  return chunks
}

export function splitIntoChunks(text: string, size: number, overlapPercent: number): string[] {
  return splitIntoChunkSegments(text, size, overlapPercent).map((chunk) => chunk.text)
}
