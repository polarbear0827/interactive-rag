import { describe, expect, it } from 'vitest'
import { estimateTokens, splitIntoChunks } from '../src/lib/chunk'

describe('chunk helpers', () => {
  it('估算繁中與英文 token', () => {
    expect(estimateTokens('植物艙 RAG 2026')).toBe(5)
  })

  it('依大小切塊且保留邊界', () => {
    const chunks = splitIntoChunks('甲乙丙丁戊己庚辛', 4, 0)
    expect(chunks).toEqual(['甲乙丙丁', '戊己庚辛'])
  })

  it('20% overlap 會重複前一塊的尾端', () => {
    const chunks = splitIntoChunks('甲乙丙丁戊己庚辛壬癸', 5, 20)
    expect(chunks[0]).toBe('甲乙丙丁戊')
    expect(chunks[1].startsWith('戊')).toBe(true)
  })
})
