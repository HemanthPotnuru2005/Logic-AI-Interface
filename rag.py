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

from langchain_community.document_loaders import PyPDFLoader, TextLoader
from langchain_community.vectorstores import FAISS
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from langchain_core.prompts import PromptTemplate
from langchain_core.runnables import RunnableConfig
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter

EMBEDDING_MODEL = "gemini-embedding-001"
embeddings = GoogleGenerativeAIEmbeddings(model=EMBEDDING_MODEL)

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
        return PyPDFLoader(file_path).load()

    last_exc = None
    for enc in ("utf-8", "utf-8-sig", "latin-1"):
        try:
            return TextLoader(file_path, encoding=enc).load()
        except (UnicodeDecodeError, RuntimeError) as exc:
            cause = exc.__cause__
            if isinstance(exc, UnicodeDecodeError) or isinstance(cause, UnicodeDecodeError):
                last_exc = cause or exc
                continue
            raise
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
    store = FAISS.from_documents(chunks, embeddings)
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


def merge_vector_stores(stores: list[FAISS], embeddings=embeddings) -> Optional[FAISS]:
    """Merge multiple FAISS vector stores non-destructively into a unified store."""
    if not stores:
        return None
    if len(stores) == 1:
        return stores[0]

    base_bytes = stores[0].serialize_to_bytes()
    merged = FAISS.deserialize_from_bytes(
        base_bytes,
        embeddings,
        allow_dangerous_deserialization=True,
    )
    for extra in stores[1:]:
        merged.merge_from(extra)
    return merged


def retrieve(question: str, store=None, k: int = 4):
    """Retrieve the top-k most similar document chunks."""
    if store is None:
        return []
    retriever = store.as_retriever(search_type="similarity", search_kwargs={"k": k})
    return retriever.invoke(question)


def retrieve_with_scores(
    question: str,
    store=None,
    k: int = 4,
    search_type: str = "similarity",
) -> list[dict]:
    """Retrieve top-k chunks with source metadata using similarity or MMR search."""
    if store is None:
        return []
    total_vectors = getattr(getattr(store, "index", None), "ntotal", 0)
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


