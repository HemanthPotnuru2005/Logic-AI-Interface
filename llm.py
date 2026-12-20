import atexit
from datetime import datetime, timezone
from functools import lru_cache
import os
from pathlib import Path
import sqlite3
import threading
from typing import Annotated, Optional, TypedDict

from dotenv import dotenv_values, load_dotenv

_env_lock = threading.Lock()
_ENV_FILE = Path(__file__).resolve().parent / ".env"


def configure_langsmith() -> dict:
    """Load `.env` with override and synchronize LangChain/LangSmith tracing env vars."""
    with _env_lock:
        env_file_values = dotenv_values(_ENV_FILE) if _ENV_FILE.exists() else {}
        if _ENV_FILE.exists():
            load_dotenv(dotenv_path=_ENV_FILE, override=True)

        tracing_val = (
            (env_file_values.get("LANGCHAIN_TRACING_V2") or "").strip()
            or (env_file_values.get("LANGSMITH_TRACING") or "").strip()
            or (os.environ.get("LANGCHAIN_TRACING_V2") or "").strip()
            or (os.environ.get("LANGSMITH_TRACING") or "").strip()
        )
        if tracing_val:
            os.environ["LANGCHAIN_TRACING_V2"] = tracing_val
            os.environ["LANGSMITH_TRACING"] = tracing_val

        project = (
            (env_file_values.get("LANGCHAIN_PROJECT") or "").strip()
            or (env_file_values.get("LANGSMITH_PROJECT") or "").strip()
            or (os.environ.get("LANGCHAIN_PROJECT") or "").strip()
            or (os.environ.get("LANGSMITH_PROJECT") or "").strip()
        )
        if project:
            os.environ["LANGCHAIN_PROJECT"] = project
            os.environ["LANGSMITH_PROJECT"] = project

        endpoint = (
            (env_file_values.get("LANGCHAIN_ENDPOINT") or "").strip()
            or (env_file_values.get("LANGSMITH_ENDPOINT") or "").strip()
            or (os.environ.get("LANGCHAIN_ENDPOINT") or "").strip()
            or (os.environ.get("LANGSMITH_ENDPOINT") or "").strip()
        )
        if endpoint:
            os.environ["LANGCHAIN_ENDPOINT"] = endpoint
            os.environ["LANGSMITH_ENDPOINT"] = endpoint

        langsmith_key = (
            (env_file_values.get("LANGSMITH_API_KEY") or "").strip()
            or (os.environ.get("LANGSMITH_API_KEY") or "").strip()
        )
        langchain_key = (
            (env_file_values.get("LANGCHAIN_API_KEY") or "").strip()
            or (os.environ.get("LANGCHAIN_API_KEY") or "").strip()
        )
        active_key = langsmith_key or langchain_key
        if active_key:
            os.environ["LANGSMITH_API_KEY"] = active_key
            os.environ["LANGCHAIN_API_KEY"] = active_key

        enabled = tracing_val.lower() in {"1", "true", "yes", "on"} and bool(active_key)
        return {
            "enabled": enabled,
            "project": project or "default",
            "endpoint": endpoint or "https://api.smith.langchain.com",
        }


configure_langsmith()

from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage
from langchain_core.runnables import RunnableConfig
from langchain_groq import ChatGroq
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages

MODEL_NAME = "openai/gpt-oss-20b"
DEFAULT_TEMPERATURE = 0.7
DEFAULT_MAX_TOKENS = 2000
DEFAULT_SYSTEM_PROMPT = "You are Logic AI, a helpful, clear, and thoughtful assistant."
_db_lock = threading.Lock()


@lru_cache(maxsize=16)
def get_llm(temperature: float = DEFAULT_TEMPERATURE, max_tokens: int = DEFAULT_MAX_TOKENS) -> ChatGroq:
    """Return a cached ChatGroq client for the given sampling configuration."""
    return ChatGroq(model=MODEL_NAME, temperature=temperature, max_tokens=max_tokens)


llm = get_llm()


class ChatState(TypedDict):
    messages: Annotated[list[BaseMessage], add_messages]


def chat_node(state: ChatState, config: RunnableConfig):
    """Run one turn of the LangGraph chat model with optional configurable parameters."""
    configurable = (config or {}).get("configurable", {})
    system_prompt = (configurable.get("system_prompt") or "").strip()
    temperature = float(configurable.get("temperature", DEFAULT_TEMPERATURE))
    max_tokens = int(configurable.get("max_tokens", DEFAULT_MAX_TOKENS))

    messages = list(state["messages"])
    if system_prompt and messages and not isinstance(messages[0], SystemMessage):
        messages = [SystemMessage(content=system_prompt), *messages]

    active_llm = get_llm(temperature=temperature, max_tokens=max_tokens)
    response = active_llm.invoke(messages)
    return {"messages": [response]}


if os.getenv("VERCEL"):
    DB_PATH = "/tmp/chatbot.db"
else:
    os.makedirs("data", exist_ok=True)
    DB_PATH = os.path.join("data", "chatbot.db")

conn = sqlite3.connect(database=DB_PATH, check_same_thread=False)
checkpointer = SqliteSaver(conn=conn)
checkpointer.setup()


def _init_metadata_tables() -> None:
    """Create workspace metadata and token usage tables in chatbot.db if absent."""
    with _db_lock:
        cur = conn.cursor()
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS thread_metadata (
                thread_id TEXT PRIMARY KEY,
                custom_title TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS usage_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                thread_id TEXT NOT NULL,
                mode TEXT NOT NULL,
                model TEXT NOT NULL,
                input_tokens INTEGER NOT NULL DEFAULT 0,
                output_tokens INTEGER NOT NULL DEFAULT 0,
                reasoning_tokens INTEGER NOT NULL DEFAULT 0,
                total_tokens INTEGER NOT NULL DEFAULT 0,
                duration_ms INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.commit()


_init_metadata_tables()

graph = StateGraph(ChatState)
graph.add_node("chat_node", chat_node)
graph.add_edge(START, "chat_node")
graph.add_edge("chat_node", END)

chatbot = graph.compile(checkpointer=checkpointer)


def extract_usage_from_message(msg: BaseMessage) -> Optional[dict]:
    """Extract normalized token counts from a LangChain message's usage_metadata."""
    raw = getattr(msg, "usage_metadata", None)
    if not isinstance(raw, dict):
        return None
    input_tokens = int(raw.get("input_tokens") or 0)
    output_tokens = int(raw.get("output_tokens") or 0)
    total_tokens = int(raw.get("total_tokens") or (input_tokens + output_tokens))
    details = raw.get("output_token_details") or {}
    reasoning_tokens = int(details.get("reasoning") or 0) if isinstance(details, dict) else 0
    if total_tokens <= 0 and input_tokens <= 0 and output_tokens <= 0:
        return None
    return {
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
        "reasoning_tokens": reasoning_tokens,
        "total_tokens": total_tokens,
    }


def merge_usage_dict(target: dict, candidate: Optional[dict]) -> None:
    """Update a running usage dictionary with non-zero token fields from a streamed chunk."""
    if not candidate:
        return
    for key in ("input_tokens", "output_tokens", "reasoning_tokens", "total_tokens"):
        val = int(candidate.get(key) or 0)
        if val > 0:
            target[key] = max(int(target.get(key) or 0), val)


def retrieve_all_threads():
    """Return all saved thread IDs from the SQLite checkpointer."""
    all_threads = []
    seen = set()
    for checkpoint in checkpointer.list(None):
        tid = str(checkpoint.config["configurable"]["thread_id"])
        if tid not in seen:
            seen.add(tid)
            all_threads.append(tid)
    return all_threads


def _get_custom_titles_map() -> dict[str, str]:
    with _db_lock:
        rows = conn.execute("SELECT thread_id, custom_title FROM thread_metadata").fetchall()
    return {row[0]: row[1] for row in rows}


def rename_thread(thread_id: str, title: str) -> str:
    """Set or clear a custom display title for a conversation thread."""
    cleaned = " ".join((title or "").split())[:80]
    now = datetime.now(timezone.utc).isoformat()
    with _db_lock:
        if not cleaned:
            conn.execute("DELETE FROM thread_metadata WHERE thread_id = ?", (thread_id,))
        else:
            conn.execute(
                """
                INSERT INTO thread_metadata (thread_id, custom_title, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(thread_id) DO UPDATE SET
                    custom_title = excluded.custom_title,
                    updated_at = excluded.updated_at
                """,
                (thread_id, cleaned, now),
            )
        conn.commit()
    return cleaned


def get_thread_messages(thread_id: str) -> list[dict]:
    """Load persisted messages for a thread formatted for UI consumption."""
    state = chatbot.get_state(config={"configurable": {"thread_id": thread_id}})
    raw_messages = state.values.get("messages", [])
    formatted = []
    for msg in raw_messages:
        if isinstance(msg, SystemMessage):
            continue
        role = "user" if isinstance(msg, HumanMessage) else "assistant"
        entry = {"role": role, "content": msg.content}
        if role == "assistant":
            usage = extract_usage_from_message(msg)
            if usage:
                entry["usage"] = usage
        formatted.append(entry)
    return formatted


def list_threads_with_metadata() -> list[dict]:
    """Return all persisted conversations with title, preview, message count, and token total."""
    custom_titles = _get_custom_titles_map()
    threads = []
    for thread_id in retrieve_all_threads():
        messages = get_thread_messages(thread_id)
        if not messages:
            continue
        first_user = next((m["content"] for m in messages if m["role"] == "user" and m["content"]), "")
        auto_title = " ".join(first_user.split())[:52] or f"Session {thread_id[:8]}"
        if len(" ".join(first_user.split())) > 52:
            auto_title += "..."

        custom = custom_titles.get(thread_id)
        title = custom or auto_title
        last_msg = " ".join((messages[-1]["content"] or "").split())[:90]
        thread_tokens = sum((m.get("usage") or {}).get("total_tokens", 0) for m in messages)
        threads.append(
            {
                "thread_id": thread_id,
                "title": title,
                "is_custom_title": bool(custom),
                "preview": last_msg,
                "message_count": len(messages),
                "total_tokens": thread_tokens,
            }
        )
    return threads


def record_usage(
    thread_id: str,
    mode: str,
    usage: Optional[dict],
    duration_ms: int = 0,
    model: str = MODEL_NAME,
) -> None:
    """Persist a single turn's token usage telemetry into SQLite."""
    if not usage or int(usage.get("total_tokens") or 0) <= 0:
        return
    now = datetime.now(timezone.utc).isoformat()
    with _db_lock:
        conn.execute(
            """
            INSERT INTO usage_logs (
                thread_id, mode, model, input_tokens, output_tokens,
                reasoning_tokens, total_tokens, duration_ms, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                thread_id,
                mode,
                model,
                int(usage.get("input_tokens") or 0),
                int(usage.get("output_tokens") or 0),
                int(usage.get("reasoning_tokens") or 0),
                int(usage.get("total_tokens") or 0),
                int(duration_ms or 0),
                now,
            ),
        )
        conn.commit()


def _backfill_usage_if_empty() -> None:
    """Seed usage_logs once from existing persisted checkpoints if usage_logs is empty."""
    with _db_lock:
        count = conn.execute("SELECT COUNT(*) FROM usage_logs").fetchone()[0]
    if count > 0:
        return
    for thread_id in retrieve_all_threads():
        for msg in get_thread_messages(thread_id):
            if msg["role"] == "assistant" and msg.get("usage"):
                record_usage(thread_id=thread_id, mode="chat", usage=msg["usage"], duration_ms=0)


_backfill_usage_if_empty()


def get_usage_summary() -> dict:
    """Aggregate token usage statistics across lifetime logs and saved threads."""
    with _db_lock:
        totals = conn.execute(
            """
            SELECT
                COUNT(*),
                COALESCE(SUM(input_tokens), 0),
                COALESCE(SUM(output_tokens), 0),
                COALESCE(SUM(reasoning_tokens), 0),
                COALESCE(SUM(total_tokens), 0),
                COALESCE(AVG(NULLIF(duration_ms, 0)), 0)
            FROM usage_logs
            """
        ).fetchone()
        by_mode_rows = conn.execute(
            """
            SELECT mode, COUNT(*), COALESCE(SUM(total_tokens), 0)
            FROM usage_logs
            GROUP BY mode
            """
        ).fetchall()
        by_thread_rows = conn.execute(
            """
            SELECT
                u.thread_id,
                COALESCE(tm.custom_title, ''),
                COUNT(*),
                COALESCE(SUM(u.input_tokens), 0),
                COALESCE(SUM(u.output_tokens), 0),
                COALESCE(SUM(u.reasoning_tokens), 0),
                COALESCE(SUM(u.total_tokens), 0),
                MAX(u.created_at)
            FROM usage_logs u
            LEFT JOIN thread_metadata tm ON tm.thread_id = u.thread_id
            GROUP BY u.thread_id
            ORDER BY MAX(u.created_at) DESC
            LIMIT 20
            """
        ).fetchall()

    thread_titles = {t["thread_id"]: t["title"] for t in list_threads_with_metadata()}
    by_mode = {row[0]: {"turns": row[1], "total_tokens": row[2]} for row in by_mode_rows}
    by_thread = [
        {
            "thread_id": row[0],
            "title": row[1] or thread_titles.get(row[0]) or f"Deleted ({row[0][:8]})",
            "turns": row[2],
            "input_tokens": row[3],
            "output_tokens": row[4],
            "reasoning_tokens": row[5],
            "total_tokens": row[6],
        }
        for row in by_thread_rows
    ]

    return {
        "total_turns": totals[0],
        "input_tokens": totals[1],
        "output_tokens": totals[2],
        "reasoning_tokens": totals[3],
        "total_tokens": totals[4],
        "avg_duration_ms": round(float(totals[5] or 0)),
        "by_mode": by_mode,
        "by_thread": by_thread,
    }


def clear_usage_logs() -> None:
    """Clear recorded token usage history."""
    with _db_lock:
        conn.execute("DELETE FROM usage_logs")
        conn.commit()


def close_db() -> None:
    """Close the shared SQLite connection cleanly on process shutdown."""
    with _db_lock:
        try:
            conn.close()
        except Exception:
            pass


atexit.register(close_db)


def delete_thread(thread_id: str) -> None:
    """Delete a single conversation thread and its custom title from SQLite."""
    checkpointer.setup()
    with checkpointer.cursor() as cur:
        cur.execute("DELETE FROM checkpoints WHERE thread_id = ?", (thread_id,))
        cur.execute("DELETE FROM writes WHERE thread_id = ?", (thread_id,))
    with _db_lock:
        conn.execute("DELETE FROM thread_metadata WHERE thread_id = ?", (thread_id,))
    conn.commit()


def clear_all_threads():
    """Delete all saved conversations and custom titles from the SQLite database."""
    checkpointer.setup()
    with checkpointer.cursor() as cur:
        cur.execute("DELETE FROM checkpoints")
        cur.execute("DELETE FROM writes")
    with _db_lock:
        conn.execute("DELETE FROM thread_metadata")
    conn.commit()


def chat_llm(
    messages: str,
    system_message: str = DEFAULT_SYSTEM_PROMPT,
    temperature: float = DEFAULT_TEMPERATURE,
    max_tokens: int = DEFAULT_MAX_TOKENS,
):
    """Run a single-turn completion without graph state persistence."""
    active_llm = get_llm(temperature=temperature, max_tokens=max_tokens)
    all_messages = [SystemMessage(content=system_message), HumanMessage(content=messages)]
    response = active_llm.invoke(all_messages)
    return response.content


def stream_chat_llm(
    messages: str,
    system_message: str = DEFAULT_SYSTEM_PROMPT,
    temperature: float = DEFAULT_TEMPERATURE,
    max_tokens: int = DEFAULT_MAX_TOKENS,
):
    """Stream a single-turn completion token by token."""
    active_llm = get_llm(temperature=temperature, max_tokens=max_tokens)
    all_messages = [SystemMessage(content=system_message), HumanMessage(content=messages)]
    for chunk in active_llm.stream(all_messages):
        if chunk.content:
            yield chunk.content


def stream_chat_messages(
    lc_messages: list[BaseMessage],
    temperature: float = DEFAULT_TEMPERATURE,
    max_tokens: int = DEFAULT_MAX_TOKENS,
    usage_out: Optional[dict] = None,
    config: Optional[RunnableConfig] = None,
):
    """Stream a multi-message LangChain conversation token by token and capture usage."""
    active_llm = get_llm(temperature=temperature, max_tokens=max_tokens)
    for chunk in active_llm.stream(lc_messages, config=config):
        if usage_out is not None:
            merge_usage_dict(usage_out, extract_usage_from_message(chunk))
        if chunk.content:
            yield chunk.content

