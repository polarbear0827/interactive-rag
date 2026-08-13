# /// script
# requires-python = ">=3.9"
# dependencies = [
#   "numpy>=1.26,<3",
#   "sentence-transformers>=5.1,<6",
#   "umap-learn>=0.5.7,<1",
# ]
# ///
"""Build browser-ready theme packs with real EmbeddingGemma vectors.

The default provider is google/embeddinggemma-300m through Sentence
Transformers. A local Ollama backend is available as a credential-free
alternative. Models are used only at build time; no weights or credentials ship
to the GitHub Pages site.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

import numpy as np
import umap


ROOT = Path(__file__).resolve().parents[1]
CORPUS_DIR = ROOT / "scripts" / "corpora"
OUTPUT_DIR = ROOT / "public" / "data"
HF_MODEL_NAME = "google/embeddinggemma-300m"
OLLAMA_MODEL_NAME = "embeddinggemma"
DIMENSIONS = 768
THEME_ORDER = {"plant-habitat": 0, "employee-handbook": 1, "taiwan-travel": 2}
PRESETS = (
    ("s128-o0", "128 tokens · 0% overlap", 128, 0),
    ("s128-o20", "128 tokens · 20% overlap", 128, 20),
    ("s256-o0", "256 tokens · 0% overlap", 256, 0),
    ("s256-o20", "256 tokens · 20% overlap", 256, 20),
    ("s512-o0", "512 tokens · 0% overlap", 512, 0),
    ("s512-o20", "512 tokens · 20% overlap", 512, 20),
)
PRIMARY_PRESET = "s256-o20"


@dataclass
class VectorItem:
    kind: str
    identifier: str
    prompt: str


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--all", action="store_true", help="Build every corpus")
    parser.add_argument("--theme", help="Build one theme id")
    parser.add_argument(
        "--backend",
        choices=("huggingface", "ollama"),
        default="huggingface",
        help="Embedding runtime used only by this offline build",
    )
    parser.add_argument("--model", help="Override the backend model name")
    parser.add_argument("--ollama-url", default="http://localhost:11434")
    parser.add_argument("--batch-size", type=int, default=24)
    return parser.parse_args()


def batched(items: list[Any], size: int) -> Iterable[list[Any]]:
    for start in range(0, len(items), size):
        yield items[start : start + size]


def token_units(text: str) -> list[str]:
    return re.findall(r"[\u3400-\u9fff]|[A-Za-z0-9]+|[^\s]", text)


def join_units(units: list[str]) -> str:
    parts: list[str] = []
    previous_ascii = False
    for unit in units:
        ascii_word = bool(re.fullmatch(r"[A-Za-z0-9]+", unit))
        if parts and previous_ascii and ascii_word:
            parts.append(" ")
        parts.append(unit)
        previous_ascii = ascii_word
    return "".join(parts).strip()


def chunk_text(text: str, size: int, overlap: int) -> list[tuple[str, int]]:
    units = token_units(text)
    overlap_units = math.floor(size * overlap / 100)
    step = max(1, size - overlap_units)
    chunks: list[tuple[str, int]] = []
    for start in range(0, len(units), step):
        selected = units[start : start + size]
        if not selected:
            break
        chunks.append((join_units(selected), len(selected)))
        if start + size >= len(units):
            break
    return chunks


def request_ollama_embeddings(url: str, model_name: str, prompts: list[str]) -> np.ndarray:
    payload = json.dumps({"model": model_name, "input": prompts}).encode("utf-8")
    request = urllib.request.Request(
        f"{url.rstrip('/')}/api/embed",
        data=payload,
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=600) as response:
            body = json.load(response)
    except (urllib.error.URLError, TimeoutError) as error:
        raise RuntimeError(
            "無法連線 Ollama。請先執行 `ollama serve` 與 `ollama pull embeddinggemma`。"
        ) from error
    embeddings = np.asarray(body.get("embeddings", []), dtype=np.float32)
    if embeddings.shape != (len(prompts), DIMENSIONS):
        raise RuntimeError(f"模型輸出維度錯誤：{embeddings.shape}")
    norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
    return embeddings / np.maximum(norms, 1e-12)


_HF_MODELS: dict[str, Any] = {}


def request_huggingface_embeddings(
    model_name: str,
    items: list[VectorItem],
    batch_size: int,
) -> np.ndarray:
    try:
        from sentence_transformers import SentenceTransformer
    except ImportError as error:
        raise RuntimeError("請以 `uv run scripts/build_themes.py ...` 執行建置工具。") from error

    if model_name not in _HF_MODELS:
        try:
            _HF_MODELS[model_name] = SentenceTransformer(model_name)
        except OSError as error:
            raise RuntimeError(
                "無法載入 gated EmbeddingGemma。請先接受 Gemma 使用條款，並只在本機設定 HF_TOKEN。"
            ) from error
    model = _HF_MODELS[model_name]
    vectors = np.empty((len(items), DIMENSIONS), dtype=np.float32)
    document_indices = [index for index, item in enumerate(items) if item.kind == "chunk"]
    query_indices = [index for index, item in enumerate(items) if item.kind == "query"]

    if document_indices:
        documents = [items[index].prompt for index in document_indices]
        encoded = model.encode_document(
            documents,
            batch_size=batch_size,
            normalize_embeddings=True,
            convert_to_numpy=True,
            show_progress_bar=True,
        )
        vectors[document_indices] = np.asarray(encoded, dtype=np.float32)
    if query_indices:
        queries = [items[index].prompt.split("| query: ", 1)[-1] for index in query_indices]
        encoded = model.encode_query(
            queries,
            batch_size=batch_size,
            normalize_embeddings=True,
            convert_to_numpy=True,
            show_progress_bar=True,
        )
        vectors[query_indices] = np.asarray(encoded, dtype=np.float32)
    if vectors.shape != (len(items), DIMENSIONS):
        raise RuntimeError(f"模型輸出維度錯誤：{vectors.shape}")
    return vectors


def create_embeddings(
    backend: str,
    model_name: str,
    ollama_url: str,
    items: list[VectorItem],
    batch_size: int,
) -> np.ndarray:
    if backend == "huggingface":
        return request_huggingface_embeddings(model_name, items, batch_size)
    batches: list[np.ndarray] = []
    for batch in batched(items, batch_size):
        batches.append(
            request_ollama_embeddings(
                ollama_url,
                model_name,
                [item.prompt for item in batch],
            )
        )
        print("·", end="", flush=True)
    print()
    return np.concatenate(batches, axis=0).astype(np.float32)


def project(vectors: np.ndarray) -> np.ndarray:
    count = len(vectors)
    reducer = umap.UMAP(
        n_components=2,
        n_neighbors=min(15, max(2, count - 1)),
        min_dist=0.22,
        metric="cosine",
        random_state=42,
        transform_seed=42,
        n_jobs=1,
    )
    points = reducer.fit_transform(vectors)
    minimum = points.min(axis=0)
    maximum = points.max(axis=0)
    normalized = (points - minimum) / np.maximum(maximum - minimum, 1e-8)
    return normalized * 0.84 + 0.08


def debug_scenarios() -> list[dict[str, str]]:
    return [
        {
            "id": "debug-chunking",
            "title": "答案總在 Chunk 邊界消失",
            "symptom": "檢索結果提到主題，卻缺少回答問題所需的後半句。",
            "fault": "chunking",
            "explanation": "Chunk 太小且沒有 overlap，關鍵條件被切到下一塊。",
            "repair": "增加 Chunk 大小或加入適度 overlap，再重新建立向量。",
        },
        {
            "id": "debug-embedding",
            "title": "相同語意的問法離得很遠",
            "symptom": "關鍵字不同時，即使意思相同也找不到相關文件。",
            "fault": "embedding",
            "explanation": "Query 與 Document 使用了不相容的編碼方式或錯誤 prompt。",
            "repair": "以 EmbeddingGemma 的 retrieval query/document prompt 重新編碼。",
        },
        {
            "id": "debug-retrieval",
            "title": "正確證據被雜訊淹沒",
            "symptom": "Context 裡有正確內容，也混入大量只共享少數詞彙的片段。",
            "fault": "retrieval",
            "explanation": "Top-K 過大，或缺少版本與類別的 metadata filter。",
            "repair": "降低 Top-K，先套用 metadata filter，必要時加入 reranker。",
        },
        {
            "id": "debug-augmentation",
            "title": "檢索正確，回答仍引用錯段",
            "symptom": "排名正常，但送給模型的內容被截斷或順序混亂。",
            "fault": "augmentation",
            "explanation": "Context 組裝超過 Token 預算，關鍵 Chunk 在裁切時被移除。",
            "repair": "依相關性與來源去重後排序，預留回答空間，再組成 Context。",
        },
    ]


def build_theme(
    source_path: Path,
    backend: str,
    model_name: str,
    model_label: str,
    ollama_url: str,
    batch_size: int,
) -> dict[str, Any]:
    source = json.loads(source_path.read_text(encoding="utf-8"))
    chunks: list[dict[str, Any]] = []
    presets: list[dict[str, Any]] = []
    vector_items: list[VectorItem] = []
    document_map = {document["id"]: document for document in source["documents"]}

    for preset_id, label, size, overlap in PRESETS:
        chunk_ids: list[str] = []
        for document in source["documents"]:
            body = "\n".join(document["paragraphs"])
            for order, (text, token_count) in enumerate(chunk_text(body, size, overlap)):
                chunk_id = f"{document['id']}-{preset_id}-{order + 1:02d}"
                chunk = {
                    "id": chunk_id,
                    "documentId": document["id"],
                    "presetId": preset_id,
                    "order": order,
                    "text": text,
                    "tokenCount": token_count,
                    "vectorOffset": len(vector_items),
                    "projection": {"x": 0.5, "y": 0.5},
                }
                chunks.append(chunk)
                chunk_ids.append(chunk_id)
                vector_items.append(
                    VectorItem(
                        kind="chunk",
                        identifier=chunk_id,
                        prompt=f"title: {document['title']} | text: {text}",
                    )
                )
        presets.append(
            {"id": preset_id, "label": label, "size": size, "overlap": overlap, "chunkIds": chunk_ids}
        )

    queries: list[dict[str, Any]] = []
    for query in source["queries"]:
        offset = len(vector_items)
        vector_items.append(
            VectorItem(
                kind="query",
                identifier=query["id"],
                prompt=f"task: search result | query: {query['text']}",
            )
        )
        queries.append(
            {
                "id": query["id"],
                "text": query["text"],
                "vectorOffset": offset,
                "relevantDocumentIds": query["relevantDocumentIds"],
                "generation": {
                    "noContext": query["noContext"],
                    "noisyContext": query["noisyContext"],
                    "grounded": query["grounded"],
                    "citationChunkIds": [],
                },
            }
        )

    print(f"[{source['id']}] embedding {len(vector_items)} vectors…", flush=True)
    vectors = create_embeddings(backend, model_name, ollama_url, vector_items, batch_size)
    points = project(vectors)
    for chunk in chunks:
        x, y = points[chunk["vectorOffset"]]
        chunk["projection"] = {"x": round(float(x), 6), "y": round(float(y), 6)}

    primary_chunks = [chunk for chunk in chunks if chunk["presetId"] == PRIMARY_PRESET]
    validation_queries: list[dict[str, Any]] = []
    for query in queries:
        query_vector = vectors[query["vectorOffset"]]
        ranked = sorted(
            (
                (float(np.dot(query_vector, vectors[chunk["vectorOffset"]])), chunk)
                for chunk in primary_chunks
            ),
            key=lambda item: item[0],
            reverse=True,
        )
        top_three = ranked[:3]
        relevant = set(query["relevantDocumentIds"])
        hit = any(chunk["documentId"] in relevant for _, chunk in top_three)
        citations = [
            chunk["id"] for _, chunk in top_three if chunk["documentId"] in relevant
        ][:2]
        if not citations:
            citations = [top_three[0][1]["id"]]
        query["generation"]["citationChunkIds"] = citations
        validation_queries.append(
            {
                "queryId": query["id"],
                "top3": [
                    {
                        "chunkId": chunk["id"],
                        "documentTitle": document_map[chunk["documentId"]]["title"],
                        "score": round(score, 6),
                    }
                    for score, chunk in top_three
                ],
                "relevantHitAt3": hit,
            }
        )
        if not hit:
            top_titles = ", ".join(
                document_map[chunk["documentId"]]["title"] for _, chunk in top_three
            )
            raise RuntimeError(
                f"{source['id']} / {query['id']} 在 Top-3 沒有人工標註的相關文件；"
                f"實際命中：{top_titles}"
            )

    theme_dir = OUTPUT_DIR / "themes" / source["id"]
    theme_dir.mkdir(parents=True, exist_ok=True)
    vector_file = theme_dir / "vectors.bin"
    vectors.astype("<f4").tofile(vector_file)
    pack = {
        "schemaVersion": 1,
        "id": source["id"],
        "title": source["title"],
        "shortTitle": source["shortTitle"],
        "description": source["description"],
        "question": source["question"],
        "documents": source["documents"],
        "presets": presets,
        "chunks": chunks,
        "queries": queries,
        "debugScenarios": debug_scenarios(),
        "embeddingIndex": {
            "model": model_label,
            "dimensions": DIMENSIONS,
            "dtype": "float32-le",
            "vectorCount": len(vector_items),
            "vectorFile": "vectors.bin",
            "projection": "umap-2d",
            "normalized": True,
        },
    }
    (theme_dir / "theme.json").write_text(
        json.dumps(pack, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    validation = {
        "schemaVersion": 1,
        "themeId": source["id"],
        "model": model_label,
        "vectorCount": len(vector_items),
        "dimensions": DIMENSIONS,
        "allVectorsNormalized": bool(
            np.allclose(np.linalg.norm(vectors, axis=1), np.ones(len(vectors)), atol=1e-4)
        ),
        "queries": validation_queries,
    }
    (theme_dir / "validation.json").write_text(
        json.dumps(validation, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return {
        "id": source["id"],
        "title": source["title"],
        "shortTitle": source["shortTitle"],
        "description": source["description"],
        "question": source["question"],
        "icon": source["icon"],
        "documentCount": len(source["documents"]),
        "chunkCount": len(chunks),
        "queryCount": len(queries),
        "dataPath": f"themes/{source['id']}/theme.json",
        "vectorPath": f"themes/{source['id']}/vectors.bin",
    }


def main() -> int:
    args = parse_args()
    model_name = args.model or (HF_MODEL_NAME if args.backend == "huggingface" else OLLAMA_MODEL_NAME)
    model_label = f"EmbeddingGemma 300M ({model_name})"
    paths = sorted(CORPUS_DIR.glob("*.json"))
    if args.theme:
        paths = [path for path in paths if path.stem == args.theme]
    elif not args.all:
        print("請使用 --all 或 --theme <id>", file=sys.stderr)
        return 2
    if not paths:
        print("找不到指定的主題語料", file=sys.stderr)
        return 2
    entries = [
        build_theme(
            path,
            args.backend,
            model_name,
            model_label,
            args.ollama_url,
            args.batch_size,
        )
        for path in paths
    ]
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest_path = OUTPUT_DIR / "manifest.json"
    existing: dict[str, Any] = {}
    if manifest_path.exists() and args.theme:
        existing_manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        existing = {entry["id"]: entry for entry in existing_manifest.get("themes", [])}
    for entry in entries:
        existing[entry["id"]] = entry
    if args.all:
        existing = {entry["id"]: entry for entry in entries}
    manifest = {
        "schemaVersion": 1,
        "generatedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "model": model_label,
        "dimensions": DIMENSIONS,
        "themes": sorted(
            existing.values(),
            key=lambda entry: (THEME_ORDER.get(entry["id"], 999), entry["id"]),
        ),
    }
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"wrote {manifest_path.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
