import type { LoadedTheme, ThemeManifest, ThemePack } from '../types'

const cache = new Map<string, Promise<LoadedTheme>>()

function dataUrl(path: string) {
  return `${import.meta.env.BASE_URL}data/${path}`
}

async function expectOk(response: Response, label: string) {
  if (!response.ok) throw new Error(`${label}載入失敗（${response.status}）`)
  return response
}

export async function loadManifest(): Promise<ThemeManifest> {
  const response = await expectOk(await fetch(dataUrl('manifest.json')), '主題清單')
  return response.json() as Promise<ThemeManifest>
}

export function loadTheme(themeId: string): Promise<LoadedTheme> {
  const existing = cache.get(themeId)
  if (existing) return existing
  const request = (async () => {
    const base = `themes/${themeId}`
    const [packResponse, vectorResponse] = await Promise.all([
      expectOk(await fetch(dataUrl(`${base}/theme.json`)), '主題資料'),
      expectOk(await fetch(dataUrl(`${base}/vectors.bin`)), '向量索引'),
    ])
    const pack = (await packResponse.json()) as ThemePack
    const vectors = new Float32Array(await vectorResponse.arrayBuffer())
    const expectedLength = pack.embeddingIndex.vectorCount * pack.embeddingIndex.dimensions
    if (vectors.length !== expectedLength) {
      throw new Error(`向量索引長度錯誤：預期 ${expectedLength}，實際 ${vectors.length}`)
    }
    return { pack, vectors }
  })()
  cache.set(themeId, request)
  return request
}
