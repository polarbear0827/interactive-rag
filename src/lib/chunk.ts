export function estimateTokens(text: string): number {
  const cjk = text.match(/[\u3400-\u9fff]/g)?.length ?? 0
  const latinWords = text.match(/[A-Za-z0-9]+/g)?.length ?? 0
  return cjk + latinWords
}

export function splitIntoChunks(text: string, size: number, overlapPercent: number): string[] {
  if (size <= 0) throw new Error('Chunk 大小必須大於 0')
  const units = text.match(/[\u3400-\u9fff]|[A-Za-z0-9]+|[^\s]/g) ?? []
  const overlap = Math.floor(size * Math.max(0, Math.min(80, overlapPercent)) / 100)
  const step = Math.max(1, size - overlap)
  const chunks: string[] = []
  for (let start = 0; start < units.length; start += step) {
    const chunk = units.slice(start, start + size).join('')
    if (chunk) chunks.push(chunk)
    if (start + size >= units.length) break
  }
  return chunks
}
