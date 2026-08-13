import { useMemo, useState } from 'react'
import type { SearchResult, ThemeChunk, ThemePack } from '../types'
import { DocumentIcon } from './Icons'

interface VectorCanvasProps {
  pack: ThemePack
  presetId: string
  queryText: string
  results: SearchResult[]
  executed?: boolean
  comparisonResults?: SearchResult[]
}

function position(chunk: ThemeChunk) {
  return {
    x: 80 + chunk.projection.x * 840,
    y: 54 + chunk.projection.y * 330,
  }
}

export function VectorCanvas({
  pack,
  presetId,
  queryText,
  results,
  executed = false,
  comparisonResults = [],
}: VectorCanvasProps) {
  const chunks = useMemo(
    () => pack.chunks.filter((chunk) => chunk.presetId === presetId),
    [pack.chunks, presetId],
  )
  const documents = useMemo(
    () => new Map(pack.documents.map((document) => [document.id, document])),
    [pack.documents],
  )
  const resultMap = useMemo(
    () => new Map(results.map((result) => [result.chunk.id, result])),
    [results],
  )
  const comparisonIds = useMemo(
    () => new Set(comparisonResults.map((result) => result.chunk.id)),
    [comparisonResults],
  )
  const [selectedId, setSelectedId] = useState<string | null>(results[0]?.chunk.id ?? null)
  const selectedChunk = chunks.find((chunk) => chunk.id === selectedId)
  const selectedResult = selectedChunk ? resultMap.get(selectedChunk.id) : undefined
  const selectedPosition = selectedChunk ? position(selectedChunk) : undefined

  const selectNode = (chunkId: string) => setSelectedId((current) => current === chunkId ? null : chunkId)

  return (
    <div className={`vector-stage ${executed ? 'is-executed' : ''}`}>
      <svg className="vector-canvas" viewBox="0 0 1000 430" role="img" aria-label={`向量空間，共 ${chunks.length} 個 Chunk`}>
        <circle className="distance-ring" cx="500" cy="220" r="92" />
        <circle className="distance-ring is-outer" cx="500" cy="220" r="190" />
        {results.map((result) => {
          const point = position(result.chunk)
          return (
            <line
              key={`line-${result.chunk.id}`}
              className="retrieval-line"
              x1="500"
              y1="220"
              x2={point.x}
              y2={point.y}
              style={{ '--line-delay': `${(result.rank - 1) * 80}ms` } as React.CSSProperties}
            />
          )
        })}
        {chunks.map((chunk) => {
          const point = position(chunk)
          const result = resultMap.get(chunk.id)
          const compared = comparisonIds.has(chunk.id)
          return (
            <g
              key={chunk.id}
              className={`vector-node ${result ? 'is-result' : ''} ${selectedId === chunk.id ? 'is-focused' : ''} ${compared ? 'is-compared' : ''}`}
              transform={`translate(${point.x} ${point.y})`}
              role="button"
              tabIndex={0}
              aria-label={`${documents.get(chunk.documentId)?.title ?? chunk.id}${result ? `，第 ${result.rank} 名，相似度 ${result.score.toFixed(3)}` : ''}`}
              onClick={() => selectNode(chunk.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  selectNode(chunk.id)
                }
              }}
            >
              <circle r={result ? 28 : 21} />
              <foreignObject x={result ? -15 : -12} y={result ? -15 : -12} width={result ? 30 : 24} height={result ? 30 : 24}>
                <DocumentIcon width="100%" height="100%" />
              </foreignObject>
              {result && (
                <g className="rank-marker" transform="translate(-23 -24)">
                  <circle r="12" />
                  <text textAnchor="middle" dominantBaseline="central">{result.rank}</text>
                </g>
              )}
            </g>
          )
        })}
        <g className="query-node" transform="translate(500 220)">
          <circle r="25" />
          <text textAnchor="middle" dominantBaseline="central">Q</text>
        </g>
        <foreignObject x="535" y="196" width="350" height="54" className="query-label-object">
          <div className="query-label">{queryText}</div>
        </foreignObject>
      </svg>

      {selectedChunk && selectedPosition && (
        <div
          className="node-popover"
          style={{
            left: `${Math.min(72, Math.max(12, selectedPosition.x / 10 + 4))}%`,
            top: `${Math.min(68, Math.max(12, selectedPosition.y / 4.3 + 2))}%`,
          }}
        >
          <div className="popover-meta">
            <span>{selectedChunk.id}</span>
            {selectedResult && <strong>{selectedResult.score.toFixed(3)}</strong>}
          </div>
          <h3>{documents.get(selectedChunk.documentId)?.title}</h3>
          <p>{selectedChunk.text}</p>
        </div>
      )}

      <div className="mobile-vector-list">
        <div className="mobile-query"><span>Q</span><p>{queryText}</p></div>
        <div className="mobile-result-list">
          {results.map((result) => (
            <button key={result.chunk.id} onClick={() => selectNode(result.chunk.id)}>
              <span className="mobile-rank">{result.rank}</span>
              <span><strong>{documents.get(result.chunk.documentId)?.title}</strong><small>{result.chunk.text}</small></span>
              <b>{result.score.toFixed(3)}</b>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
