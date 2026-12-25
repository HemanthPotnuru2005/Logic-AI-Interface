import atexit
import json
import os
import tempfile
import threading
import time
import urllib.request
import uuid
from pathlib import Path
from typing import Literal, Optional

from flask import Flask, Response, jsonify, request, send_file, stream_with_context
from pydantic import BaseModel, Field, ValidationError

from llm import (
    DB_PATH,
    DEFAULT_MAX_TOKENS,
    DEFAULT_SYSTEM_PROMPT,
    DEFAULT_TEMPERATURE,
    MODEL_NAME,
    chatbot,
    clear_all_threads,
    clear_usage_logs,
    close_db,
    configure_langsmith,
    delete_thread,
    extract_usage_from_message,
    get_thread_messages,
    get_usage_summary,
    list_threads_with_metadata,
    merge_usage_dict,
    record_usage,
    rename_thread,
)

configure_langsmith()

import langsmith
from langchain_core.messages import AIMessage, AIMessageChunk, HumanMessage
from langchain_core.tracers.langchain import wait_for_all_tracers
from rag import (
    EMBEDDING_MODEL,
    build_vector_store_with_stats,
    merge_vector_stores,
    retrieve_with_scores,
    stream_rag,
)

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
STATIC_DIR.mkdir(parents=True, exist_ok=True)

app = Flask(__name__, static_folder=str(STATIC_DIR), static_url_path="/static")

# Thread-safe in-memory multi-document registry keyed by workspace session_id
_rag_lock = threading.Lock()
_rag_sessions: dict[str, dict[str, dict]] = {}

_keep_alive_lock = threading.Lock()
_keep_alive_started = False


def _get_keep_alive_config() -> tuple[Optional[str], int]:
    """Return the target keep-alive URL and ping interval in seconds."""
    base_url = (os.getenv("KEEP_ALIVE_URL") or os.getenv("RENDER_EXTERNAL_URL") or "").strip()
    interval = max(30, int(os.getenv("KEEP_ALIVE_INTERVAL", "600")))
    if not base_url:
        return None, interval
    target_url = base_url if base_url.endswith("/api/health") else f"{base_url.rstrip('/')}/api/health"
    return target_url, interval


def keep_backend_alive() -> None:
    """Start a background daemon thread that periodically pings the backend to keep it awake."""
    global _keep_alive_started
    target_url, interval = _get_keep_alive_config()
    if not target_url:
        return

    with _keep_alive_lock:
        if _keep_alive_started:
            return
        _keep_alive_started = True

    def ping_loop():
        while True:
            time.sleep(interval)
            try:
                urllib.request.urlopen(target_url, timeout=10)
            except Exception:
                pass

    threading.Thread(target=ping_loop, daemon=True, name="keep-backend-alive").start()


keep_backend_alive()
atexit.register(close_db)


class ChatRequest(BaseModel):
    thread_id: Optional[str] = None
    message: str = Field(..., min_length=1)
    use_rag: bool = False
    session_id: str = "default"
    temperature: float = Field(default=DEFAULT_TEMPERATURE, ge=0.0, le=1.5)
    max_tokens: int = Field(default=DEFAULT_MAX_TOKENS, ge=128, le=8192)
    system_prompt: str = DEFAULT_SYSTEM_PROMPT
    top_k: int = Field(default=4, ge=1, le=10)
    search_type: Literal["similarity", "mmr"] = "similarity"


class RagSearchRequest(BaseModel):
    query: str = Field(..., min_length=1)
    session_id: str = "default"
    k: int = Field(default=4, ge=1, le=10)
    search_type: Literal["similarity", "mmr"] = "similarity"


class ToggleDocRequest(BaseModel):
    session_id: str = "default"
    enabled: bool


class RenameThreadRequest(BaseModel):
    title: str = Field(..., max_length=120)


def _json_error(status_code: int, detail: str):
    return jsonify({"detail": detail}), status_code


def _parse_body(model_cls):
    payload = request.get_json(silent=True)
    if payload is None:
        payload = {}
    try:
        return model_cls.model_validate(payload), None
    except ValidationError as exc:
        return None, _json_error(422, str(exc))


def _sse(event: str, payload: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(payload)}\n\n"


def _serialize_session_docs(session_id: str) -> dict:
    with _rag_lock:
        docs_map = _rag_sessions.get(session_id, {})
        docs_list = [
            {
                "doc_id": d["doc_id"],
                "filename": d["filename"],
                "ext": d["ext"],
                "size_bytes": d["size_bytes"],
                "enabled": d["enabled"],
                "stats": d["stats"],
            }
            for d in docs_map.values()
        ]
    enabled_docs = [d for d in docs_list if d["enabled"]]
    total_chunks = sum(d["stats"]["chunk_count"] for d in enabled_docs)
    return {
        "active": len(docs_list) > 0,
        "documents": docs_list,
        "enabled_count": len(enabled_docs),
        "total_chunks": total_chunks,
    }


def _get_active_merged_store(session_id: str):
    with _rag_lock:
        docs_map = _rag_sessions.get(session_id, {})
        enabled = [d for d in docs_map.values() if d["enabled"]]
        stores = [d["store"] for d in enabled]
        filenames = [d["filename"] for d in enabled]
    merged = merge_vector_stores(stores)
    return merged, filenames


@app.get("/")
def serve_index():
    index_path = STATIC_DIR / "index.html"
    if not index_path.exists():
        return _json_error(404, "Frontend assets not found.")
    response = send_file(index_path)
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
    return response


@app.after_request
def disable_stale_asset_cache(response):
    if request.path in {"/", "/static/index.html", "/static/styles.css", "/static/app.js"}:
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
    return response


@app.get("/mascot.png")
def serve_mascot():
    mascot_path = STATIC_DIR / "mascot_llm.png"
    if not mascot_path.exists():
        mascot_path = BASE_DIR / "Neon LLM Chillwave Portrait.png"
    if not mascot_path.exists():
        return _json_error(404, "Mascot image not found.")
    return send_file(mascot_path, mimetype="image/png")


@app.get("/api/health")
def health():
    target_url, interval = _get_keep_alive_config()
    ls_cfg = configure_langsmith()
    return jsonify(
        {
            "status": "ok",
            "model": MODEL_NAME,
            "embedding_model": EMBEDDING_MODEL,
            "default_system_prompt": DEFAULT_SYSTEM_PROMPT,
            "default_temperature": DEFAULT_TEMPERATURE,
            "default_max_tokens": DEFAULT_MAX_TOKENS,
            "db_path": DB_PATH,
            "langsmith": ls_cfg,
            "keep_alive": {
                "enabled": bool(target_url),
                "interval_seconds": interval,
            },
        }
    )


@app.get("/api/threads")
def get_threads():
    return jsonify({"threads": list_threads_with_metadata()})


@app.get("/api/threads/<thread_id>")
def get_thread(thread_id: str):
    return jsonify({"thread_id": thread_id, "messages": get_thread_messages(thread_id)})


@app.patch("/api/threads/<thread_id>")
def update_thread_title(thread_id: str):
    req, err = _parse_body(RenameThreadRequest)
    if err:
        return err
    cleaned = rename_thread(thread_id, req.title)
    return jsonify({"thread_id": thread_id, "title": cleaned})


@app.delete("/api/threads/<thread_id>")
def remove_thread(thread_id: str):
    delete_thread(thread_id)
    return jsonify({"deleted": thread_id})


@app.delete("/api/threads")
def wipe_threads():
    clear_all_threads()
    return jsonify({"cleared": True})


@app.get("/api/usage")
def usage_summary():
    return jsonify(get_usage_summary())


@app.delete("/api/usage")
def reset_usage_summary():
    clear_usage_logs()
    return jsonify(get_usage_summary())


@app.get("/api/rag/status")
def rag_status():
    session_id = request.args.get("session_id", "default")
    return jsonify(_serialize_session_docs(session_id))


@app.post("/api/rag/upload")
def upload_rag_document():
    file = request.files.get("file")
    if file is None:
        return _json_error(400, "No file uploaded.")

    session_id = request.form.get("session_id", "default")
    try:
        chunk_size = int(request.form.get("chunk_size", 500))
        chunk_overlap = int(request.form.get("chunk_overlap", 80))
    except ValueError:
        return _json_error(400, "chunk_size and chunk_overlap must be integers.")

    filename = file.filename or "document.txt"
    ext = os.path.splitext(filename)[1].lower()
    if ext not in {".pdf", ".txt", ".md"}:
        return _json_error(400, "Only PDF, TXT, and MD files are supported.")

    raw_bytes = file.read()
    if not raw_bytes:
        return _json_error(400, "Uploaded file is empty.")

    safe_chunk_size = max(150, min(chunk_size, 2000))
    safe_overlap = max(0, min(chunk_overlap, safe_chunk_size // 2))

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
            tmp.write(raw_bytes)
            tmp_path = tmp.name

        store, stats = build_vector_store_with_stats(
            tmp_path,
            chunk_size=safe_chunk_size,
            chunk_overlap=safe_overlap,
            source_name=filename,
        )
    except Exception as exc:
        return _json_error(400, str(exc))
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)

    doc_id = str(uuid.uuid4())
    with _rag_lock:
        docs_map = _rag_sessions.setdefault(session_id, {})
        existing_id = next((k for k, v in docs_map.items() if v["filename"] == filename), None)
        if existing_id:
            doc_id = existing_id
        docs_map[doc_id] = {
            "doc_id": doc_id,
            "filename": filename,
            "ext": ext.lstrip(".").upper(),
            "size_bytes": len(raw_bytes),
            "enabled": True,
            "store": store,
            "stats": stats,
        }

    status_payload = _serialize_session_docs(session_id)
    status_payload["uploaded_doc_id"] = doc_id
    status_payload["uploaded_filename"] = filename
    return jsonify(status_payload)


@app.patch("/api/rag/docs/<doc_id>")
def toggle_rag_document(doc_id: str):
    req, err = _parse_body(ToggleDocRequest)
    if err:
        return err
    with _rag_lock:
        docs_map = _rag_sessions.get(req.session_id, {})
        if doc_id not in docs_map:
            return _json_error(404, "Document not found.")
        docs_map[doc_id]["enabled"] = req.enabled
    return jsonify(_serialize_session_docs(req.session_id))


@app.delete("/api/rag/docs/<doc_id>")
def delete_rag_document(doc_id: str):
    session_id = request.args.get("session_id", "default")
    with _rag_lock:
        docs_map = _rag_sessions.get(session_id, {})
        docs_map.pop(doc_id, None)
    return jsonify(_serialize_session_docs(session_id))


@app.post("/api/rag/search")
def search_rag_chunks():
    req, err = _parse_body(RagSearchRequest)
    if err:
        return err
    merged_store, filenames = _get_active_merged_store(req.session_id)
    if merged_store is None:
        return _json_error(404, "No active documents are enabled for search.")
    results = retrieve_with_scores(
        req.query,
        store=merged_store,
        k=req.k,
        search_type=req.search_type,
    )
    return jsonify({"filenames": filenames, "results": results})


@app.delete("/api/rag")
def clear_rag_documents():
    session_id = request.args.get("session_id", "default")
    with _rag_lock:
        _rag_sessions.pop(session_id, None)
    return jsonify(_serialize_session_docs(session_id))


@app.post("/api/chat/stream")
def stream_chat():
    req, err = _parse_body(ChatRequest)
    if err:
        return err
    thread_id = req.thread_id or str(uuid.uuid4())
    user_message = req.message.strip()
    if not user_message:
        return _json_error(400, "Message cannot be empty.")

    merged_store, active_filenames = _get_active_merged_store(req.session_id)
    use_rag = bool(req.use_rag and merged_store is not None)
    prior_history = get_thread_messages(thread_id) if use_rag else []

    config = {
        "configurable": {
            "thread_id": thread_id,
            "system_prompt": req.system_prompt,
            "temperature": req.temperature,
            "max_tokens": req.max_tokens,
        },
        "metadata": {"thread_id": thread_id},
        "run_name": "rag_turn" if use_rag else "chat_turn",
    }

    def event_generator():
        started = time.perf_counter()
        ls_cfg = configure_langsmith()
        turn_usage = {
            "input_tokens": 0,
            "output_tokens": 0,
            "reasoning_tokens": 0,
            "total_tokens": 0,
        }
        yield _sse(
            "meta",
            {
                "thread_id": thread_id,
                "mode": "rag" if use_rag else "chat",
                "filenames": active_filenames,
            },
        )
        try:
            with langsmith.tracing_context(
                project_name=ls_cfg["project"],
                enabled=ls_cfg["enabled"],
            ):
                if use_rag:
                    with langsmith.trace(
                        name="rag_turn",
                        run_type="chain",
                        inputs={
                            "question": user_message,
                            "filenames": active_filenames,
                            "search_type": req.search_type,
                            "top_k": req.top_k,
                        },
                        metadata={"thread_id": thread_id, "mode": "rag"},
                    ) as rag_run:
                        yield _sse(
                            "status",
                            {
                                "step": "retrieving",
                                "label": f"Searching {len(active_filenames)} document(s) via {req.search_type.upper()}...",
                            },
                        )
                        sources, token_stream = stream_rag(
                            user_message,
                            store=merged_store,
                            k=req.top_k,
                            search_type=req.search_type,
                            history=prior_history,
                            temperature=req.temperature,
                            max_tokens=req.max_tokens,
                            system_prompt=req.system_prompt,
                            usage_out=turn_usage,
                            config=config,
                        )
                        yield _sse(
                            "sources",
                            {
                                "filenames": active_filenames,
                                "sources": sources,
                            },
                        )
                        yield _sse(
                            "status",
                            {
                                "step": "synthesizing",
                                "label": f"Retrieved {len(sources)} source excerpt(s) · Generating cited answer...",
                            },
                        )
                        chunks: list[str] = []
                        for delta in token_stream:
                            chunks.append(delta)
                            yield _sse("token", {"delta": delta})

                        full_answer = "".join(chunks)
                        rag_run.end(
                            outputs={
                                "answer": full_answer,
                                "sources_count": len(sources),
                            }
                        )
                        ai_kwargs = {"content": full_answer}
                        if turn_usage["total_tokens"] > 0:
                            ai_kwargs["usage_metadata"] = {
                                "input_tokens": turn_usage["input_tokens"],
                                "output_tokens": turn_usage["output_tokens"],
                                "total_tokens": turn_usage["total_tokens"],
                                "output_token_details": {"reasoning": turn_usage["reasoning_tokens"]},
                            }
                        chatbot.update_state(
                            config,
                            {
                                "messages": [
                                    HumanMessage(content=user_message),
                                    AIMessage(**ai_kwargs),
                                ]
                            },
                        )
                else:
                    yield _sse(
                        "status",
                        {
                            "step": "generating",
                            "label": "Reasoning with LangGraph...",
                        },
                    )
                    for message_chunk, _metadata in chatbot.stream(
                        {"messages": [HumanMessage(content=user_message)]},
                        config=config,
                        stream_mode="messages",
                    ):
                        if isinstance(message_chunk, AIMessageChunk):
                            merge_usage_dict(turn_usage, extract_usage_from_message(message_chunk))
                            if message_chunk.content:
                                yield _sse("token", {"delta": message_chunk.content})

            duration_ms = round((time.perf_counter() - started) * 1000)
            record_usage(
                thread_id=thread_id,
                mode="rag" if use_rag else "chat",
                usage=turn_usage,
                duration_ms=duration_ms,
            )
            yield _sse(
                "done",
                {
                    "thread_id": thread_id,
                    "mode": "rag" if use_rag else "chat",
                    "duration_ms": duration_ms,
                    "usage": turn_usage,
                },
            )
        except Exception as exc:
            yield _sse("error", {"detail": str(exc)})
        finally:
            threading.Thread(
                target=wait_for_all_tracers,
                daemon=True,
                name="flush-langsmith-tracers",
            ).start()

    return Response(
        stream_with_context(event_generator()),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    app.run(host="0.0.0.0", port=port, debug=False, threaded=True)
