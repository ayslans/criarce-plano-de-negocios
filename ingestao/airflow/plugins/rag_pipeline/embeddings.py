from typing import Any

from openai import OpenAI

# Os mesmos da busca, em backend/src/criarce/ia/busca.py: mudar um deles exige refazer a base.
EMBEDDING_MODEL = "text-embedding-3-small"
EMBEDDING_DIMENSIONS = 1536


class BatchEmbedder:
    def __init__(self, api_key: str, batch_size: int = 64, client: Any | None = None) -> None:
        if not client and not api_key:
            raise ValueError("OPENAI_API_KEY ausente")
        self._batch_size = batch_size
        self._client = client or OpenAI(api_key=api_key)

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for i in range(0, len(texts), self._batch_size):
            resp = self._client.embeddings.create(
                model=EMBEDDING_MODEL, input=texts[i : i + self._batch_size], dimensions=EMBEDDING_DIMENSIONS
            )
            vectors.extend(item.embedding for item in sorted(resp.data, key=lambda d: d.index))
        return vectors
