import math
import os
from typing import Optional

from llm import (
    DEFAULT_MAX_TOKENS,
    DEFAULT_TEMPERATURE,
    chat_llm,
    configure_langsmith,
    stream_chat_messages,
)

configure_langsmith()

from langchain_core.documents import Document
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from langchain_core.prompts import PromptTemplate
from langchain_core.runnables import RunnableConfig
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader

EMBEDDING_MODEL = "gemini-embedding-001"
embeddings = GoogleGenerativeAIEmbeddings(model=EMBEDDING_MODEL)


def _l2_distance_sq(a: list[float], b: list[float]) -> float:
    return sum((x - y) ** 2 for x, y in zip(a, b))


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


class InMemoryVectorStore:
    """Lightweight pure-Python vector store replacing FAISS for serverless deployments."""

    def __init__(self, documents: list[Document], vectors: list[list[float]], embedding_fn):
        self.documents = list(documents)
        self.vectors = [list(v) for v in vectors]
        self.embeddings = embedding_fn

    @property
    def ntotal(self) -> int:
        return len(self.documents)

    @classmethod
    def from_documents(cls, documents: list[Document], embedding_fn) -> "InMemoryVectorStore":
        texts = [doc.page_content for doc in documents]
        vectors = embedding_fn.embed_documents(texts) if texts else []
        return cls(documents=documents, vectors=vectors, embedding_fn=embedding_fn)

    def similarity_search_with_score(self, query: str, k: int = 4) -> list[tuple[Document, float]]:
        if not self.documents:
            return []
        query_vec = self.embeddings.embed_query(query)
        scored = [
            (doc, _l2_distance_sq(query_vec, vec))
            for doc, vec in zip(self.documents, self.vectors)
        ]
        scored.sort(key=lambda item: item[1])
        return scored[: max(1, k)]

    def similarity_search(self, query: str, k: int = 4) -> list[Document]:
        return [doc for doc, _ in self.similarity_search_with_score(query, k=k)]

    def max_marginal_relevance_search(
        self,
        query: str,
        k: int = 4,
        fetch_k: int = 16,
        lambda_mult: float = 0.5,
    ) -> list[Document]:
        if not self.documents:
            return []
        query_vec = self.embeddings.embed_query(query)
        candidates = [
            (idx, _cosine_similarity(query_vec, vec))
            for idx, vec in enumerate(self.vectors)
        ]
        candidates.sort(key=lambda item: item[1], reverse=True)
        pool = candidates[: max(1, min(fetch_k, len(candidates)))]

        selected_indices: list[int] = []
        remaining = list(pool)
        target_k = max(1, min(k, len(remaining)))

        while remaining and len(selected_indices) < target_k:
            best_pos = 0
            best_mmr = float("-inf")
            for pos, (idx, q_sim) in enumerate(remaining):
                if not selected_indices:
                    mmr_score = q_sim
                else:
                    max_doc_sim = max(
                        _cosine_similarity(self.vectors[idx], self.vectors[sel_idx])
                        for sel_idx in selected_indices
                    )
                    mmr_score = lambda_mult * q_sim - (1.0 - lambda_mult) * max_doc_sim
                if mmr_score > best_mmr:
                    best_mmr = mmr_score
                    best_pos = pos
            chosen_idx, _ = remaining.pop(best_pos)
            selected_indices.append(chosen_idx)

        return [self.documents[idx] for idx in selected_indices]

RAG_SYSTEM_PROMPT = """You are Logic AI, a precise research assistant.
Answer ONLY using the numbered source excerpts provided in the context.
Cite supporting excerpts inline using bracketed numbers like [1] or [2].
If the provided context does not contain enough information to answer, clearly state what is missing rather than guessing."""

RAG_PROMPT = PromptTemplate(
    template="""Context excerpts:
{context}

Question: {question}""",
    input_variables=["context", "question"],
)


def load_file(file_path: str):
    """Load a PDF or plain-text document into LangChain Document objects."""
    if file_path.lower().endswith(".pdf"):
        reader = PdfReader(file_path)
        return [
            Document(
                page_content=page.extract_text() or "",
                metadata={"source": file_path, "page": idx},
            )
            for idx, page in enumerate(reader.pages)
        ]

    last_exc = None
    for enc in ("utf-8", "utf-8-sig", "latin-1"):
        try:
            with open(file_path, "r", encoding=enc) as f:
                return [Document(page_content=f.read(), metadata={"source": file_path})]
        except UnicodeDecodeError as exc:
            last_exc = exc
            continue
    raise ValueError(f"Could not decode text file: {last_exc}")


def build_vector_store_with_stats(
    file_path: str,
    embeddings=embeddings,
    chunk_size: int = 500,
    chunk_overlap: int = 80,
    source_name: Optional[str] = None,
):
    """Index a PDF or TXT file into FAISS with per-page source metadata and stats."""
    docs = load_file(file_path)
    non_empty_docs = [doc for doc in docs if (doc.page_content or "").strip()]
    transcript = "\n".join(doc.page_content for doc in non_empty_docs)
    if not transcript.strip():
        raise ValueError("No readable text found in the uploaded file.")

    display_name = source_name or os.path.basename(file_path)
    for doc in non_empty_docs:
        raw_page = doc.metadata.get("page")
        doc.metadata["source"] = display_name
        if isinstance(raw_page, int):
            doc.metadata["page"] = raw_page + 1

    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
    )
    chunks = text_splitter.split_documents(non_empty_docs)
    store = InMemoryVectorStore.from_documents(chunks, embeddings)
    stats = {
        "page_count": len(docs),
        "char_count": len(transcript),
        "chunk_count": len(chunks),
        "chunk_size": chunk_size,
        "chunk_overlap": chunk_overlap,
        "embedding_model": EMBEDDING_MODEL,
        "sample_chunks": [
            {
                "content": c.page_content,
                "source": c.metadata.get("source", display_name),
                "page": c.metadata.get("page"),
            }
            for c in chunks[:6]
        ],
    }
    return store, stats


def build_vector_store(file_path: str, embeddings=embeddings):
    """Index a PDF or TXT file into a FAISS vector store."""
    store, _ = build_vector_store_with_stats(file_path, embeddings=embeddings)
    return store


def merge_vector_stores(
    stores: list[InMemoryVectorStore],
    embeddings=embeddings,
) -> Optional[InMemoryVectorStore]:
    """Merge multiple in-memory vector stores non-destructively into a unified store."""
    if not stores:
        return None
    if len(stores) == 1:
        return stores[0]

    merged_docs: list[Document] = []
    merged_vectors: list[list[float]] = []
    for store in stores:
        merged_docs.extend(store.documents)
        merged_vectors.extend(store.vectors)
    return InMemoryVectorStore(
        documents=merged_docs,
        vectors=merged_vectors,
        embedding_fn=embeddings,
    )


def retrieve(question: str, store=None, k: int = 4):
    """Retrieve the top-k most similar document chunks."""
    if store is None:
        return []
    return store.similarity_search(question, k=k)


def retrieve_with_scores(
    question: str,
    store=None,
    k: int = 4,
    search_type: str = "similarity",
) -> list[dict]:
    """Retrieve top-k chunks with source metadata using similarity or MMR search."""
    if store is None:
        return []
    total_vectors = getattr(store, "ntotal", 0)
    if total_vectors == 0:
        return []
    effective_k = max(1, min(int(k), int(total_vectors)))

    if search_type == "mmr":
        docs = store.max_marginal_relevance_search(
            question,
            k=effective_k,
            fetch_k=min(max(effective_k * 4, 16), int(total_vectors)),
        )
        return [
            {
                "index": idx + 1,
                "content": doc.page_content,
                "source": doc.metadata.get("source", "Document"),
                "page": doc.metadata.get("page"),
                "score": None,
                "search_type": "mmr",
            }
            for idx, doc in enumerate(docs)
        ]

    results = store.similarity_search_with_score(question, k=effective_k)
    return [
        {
            "index": idx + 1,
            "content": doc.page_content,
            "source": doc.metadata.get("source", "Document"),
            "page": doc.metadata.get("page"),
            "score": round(float(score), 4),
            "search_type": "similarity",
        }
        for idx, (doc, score) in enumerate(results)
    ]


def _format_numbered_context(sources: list[dict]) -> str:
    blocks = []
    for item in sources:
        page_str = f", p.{item['page']}" if item.get("page") else ""
        header = f"[{item['index']}] ({item.get('source', 'Document')}{page_str})"
        blocks.append(f"{header}\n{item['content']}")
    return "\n\n".join(blocks)


def final_prompt(context: str, question: str) -> str:
    """Generate a single-turn RAG answer from retrieved context."""
    prompt_value = RAG_PROMPT.invoke({"context": context, "question": question})
    return chat_llm(prompt_value.to_string(), system_message=RAG_SYSTEM_PROMPT)


def ask_rag(question: str, store=None, k: int = 4) -> str:
    """Retrieve context for a question and return the grounded answer."""
    sources = retrieve_with_scores(question, store=store, k=k)
    context = _format_numbered_context(sources)
    return final_prompt(context, question)


def stream_rag(
    question: str,
    store=None,
    k: int = 4,
    search_type: str = "similarity",
    history: Optional[list[dict]] = None,
    temperature: float = DEFAULT_TEMPERATURE,
    max_tokens: int = DEFAULT_MAX_TOKENS,
    system_prompt: Optional[str] = None,
    usage_out: Optional[dict] = None,
    config: Optional[RunnableConfig] = None,
):
    """Retrieve numbered source chunks and stream a history-aware grounded RAG response."""
    sources = retrieve_with_scores(question, store=store, k=k, search_type=search_type)
    context = _format_numbered_context(sources)
    prompt_value = RAG_PROMPT.invoke({"context": context, "question": question})

    sys_text = RAG_SYSTEM_PROMPT
    if system_prompt and system_prompt.strip():
        sys_text = f"{RAG_SYSTEM_PROMPT}\n\nAdditional workspace instruction:\n{system_prompt.strip()}"

    lc_messages: list[BaseMessage] = [SystemMessage(content=sys_text)]
    if history:
        for msg in history[-6:]:
            content = (msg.get("content") or "").strip()
            if not content:
                continue
            if msg.get("role") == "user":
                lc_messages.append(HumanMessage(content=content))
            else:
                lc_messages.append(AIMessage(content=content))

    lc_messages.append(HumanMessage(content=prompt_value.to_string()))
    token_stream = stream_chat_messages(
        lc_messages,
        temperature=temperature,
        max_tokens=max_tokens,
        usage_out=usage_out,
        config=config,
    )
    return sources, token_stream


