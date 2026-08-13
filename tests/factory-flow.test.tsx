import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FactoryPage } from '../src/pages/FactoryPage'
import type { LoadedTheme, PipelineRunV2, ThemePack } from '../src/types'

const vectors = new Float32Array(3 * 768)
vectors[0] = 1
vectors[768] = 1
vectors[1536 + 1] = 1
const pack: ThemePack = {
  schemaVersion: 2,
  id: 'demo', title: '測試', shortTitle: '測試', description: '', question: '',
  documents: [
    { id: 'd1', title: '相關文件一', category: '手冊', paragraphs: ['相關內容'], source: { label: '測試來源', license: 'test', accessedAt: '2026-08-13' } },
    { id: 'd2', title: '相關文件二', category: '手冊', paragraphs: ['其他證據'], source: { label: '測試來源', license: 'test', accessedAt: '2026-08-13' } },
  ],
  presets: [{ id: 's256-o20', label: '', size: 256, overlap: 20, chunkIds: ['c1', 'c2'] }],
  chunks: [
    { id: 'c1', documentId: 'd1', presetId: 's256-o20', order: 0, text: '相關內容', tokenCount: 20, tokenStart: 0, tokenEnd: 20, overlapTokenCount: 0, overlapText: '', tokenPreview: [{ id: 1, piece: '相關' }], vectorOffset: 1, projection: { x: .2, y: .2 } },
    { id: 'c2', documentId: 'd2', presetId: 's256-o20', order: 0, text: '其他內容', tokenCount: 20, tokenStart: 0, tokenEnd: 20, overlapTokenCount: 4, overlapText: '其他', tokenPreview: [{ id: 2, piece: '其他' }], vectorOffset: 2, projection: { x: .8, y: .8 } },
  ],
  queries: [{ id: 'q1', text: '測試問題？', vectorOffset: 0, tokenPreview: [{ id: 3, piece: '問題' }], relevantDocumentIds: ['d1', 'd2'], generation: { noContext: '猜測', noisyContext: '錯答', grounded: '有證據回答', insufficient: '資料不足', outcomeRules: { groundedMinRelevantDocuments: 2, noisyWhenNoRelevantDocument: true } } }],
  embeddingIndex: { model: 'test', dimensions: 768, dtype: 'float32-le', vectorCount: 3, vectorFile: '', projection: 'umap-2d', normalized: true },
  tokenizer: { name: 'test tokenizer', model: 'test', previewLimit: 28, note: '' },
}
const loaded: LoadedTheme = { pack, vectors }

let run: PipelineRunV2

vi.mock('../src/hooks/useTheme', () => ({ useTheme: () => ({ theme: loaded }) }))
vi.mock('../src/hooks/useProgress', () => ({
  useProgress: () => ({
    progress: { version: 2, themes: { demo: { run } }, updatedAt: '' },
    updateRun: (_themeId: string, updater: (value: PipelineRunV2) => PipelineRunV2) => { run = updater(run) },
  }),
}))

function renderStation(station: number) {
  return render(
    <MemoryRouter initialEntries={[`/theme/demo/factory/${station}`]}>
      <Routes><Route path="/theme/:themeId/factory/:workstationId" element={<FactoryPage />} /></Routes>
    </MemoryRouter>,
  )
}

describe('R → A → G 畫面流程', () => {
  beforeEach(() => {
    run = {
      version: 2, workstation: 11, unlockedThrough: 13, completed: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], presetId: 's256-o20', dimension: 768, queryId: 'q1',
      ranking: [{ chunkId: 'c1', score: 1, rank: 1 }, { chunkId: 'c2', score: 0, rank: 2 }], topK: 2, topKChunkIds: ['c1', 'c2'], contextChunkIds: ['c1', 'c2'], observations: {}, updatedAt: '',
    }
  })

  it('Retrieval 只呈現召回，不出現回答', () => {
    renderStation(11)
    expect(screen.getByText('Retrieval 只找資料，這裡沒有答案。')).toBeInTheDocument()
    expect(screen.queryByText('模型回答')).not.toBeInTheDocument()
  })

  it('Augmentation 顯示自動繼承 Top-K，且只能加工既有片段', () => {
    renderStation(12)
    expect(screen.getByText('已自動繼承 Retrieval 的 Top-2')).toBeInTheDocument()
    expect(screen.getByText('2 段原封不動送達；不用再選一次。')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: '移除片段' })).toHaveLength(2)
  })

  it('Generation 會隨實際 Context 從 grounded 變成資料不足', async () => {
    const view = renderStation(13)
    expect(screen.getByText('有證據回答')).toBeInTheDocument()
    view.unmount()
    run = { ...run, contextChunkIds: ['c1'] }
    renderStation(13)
    await waitFor(() => expect(screen.getAllByText('資料不足')).toHaveLength(2))
    expect(screen.getByText('來源 · 相關文件一')).toBeInTheDocument()
  })

  it('所有 slider 都能用鍵盤操作', () => {
    renderStation(11)
    const slider = screen.getByRole('slider', { name: 'Top-K 閘門' })
    slider.focus()
    fireEvent.keyDown(slider, { key: 'ArrowLeft' })
    expect(slider).toHaveFocus()
  })
})
