import os
import tempfile
import uuid

import streamlit as st
from langchain_core.messages import AIMessageChunk, HumanMessage

from llm import chatbot, clear_all_threads, retrieve_all_threads 
from rag import ask_rag, build_vector_store


# **************************************** utility functions *************************

def generate_thread_id():
    thread_id = str(uuid.uuid4())
    return thread_id

def reset_chat():
    thread_id = generate_thread_id()
    st.session_state['thread_id'] = thread_id
    add_thread(st.session_state['thread_id'])
    st.session_state['message_history'] = []

def reset_database():  # added: delete all saved chats from database and start fresh
    clear_all_threads()  # added: clear all conversations from SQLite
    st.session_state['chat_threads'] = []  # added: empty the sidebar conversation list
    reset_chat()  # added: create one fresh empty chat
    st.rerun()  # added: refresh the page right away so old chats disappear

def add_thread(thread_id):
    if thread_id not in st.session_state['chat_threads']:
        st.session_state['chat_threads'].append(thread_id)

def load_conversation(thread_id):
    state = chatbot.get_state(config={'configurable': {'thread_id': thread_id}})
    return state.values.get('messages', [])

def index_uploaded_file(uploaded_file):
    if uploaded_file is None:
        st.session_state['rag_vector_store'] = None
        st.session_state['rag_file_key'] = None
        st.session_state['rag_error'] = None
        return

    file_key = (uploaded_file.name, uploaded_file.size)
    if file_key == st.session_state['rag_file_key']:
        return
# uploading part of the rag
    suffix = os.path.splitext(uploaded_file.name)[1] or '.txt'
    tmp_path = None
    try:
        with st.spinner(f'Indexing {uploaded_file.name}...'):
            with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
                tmp.write(uploaded_file.getvalue())
                tmp_path = tmp.name
            st.session_state['rag_vector_store'] = build_vector_store(tmp_path)
            st.session_state['rag_file_key'] = file_key
            st.session_state['rag_error'] = None
    except Exception as exc:
        st.session_state['rag_vector_store'] = None
        st.session_state['rag_file_key'] = file_key
        st.session_state['rag_error'] = str(exc)
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)


# **************************************** Session Setup ******************************
if 'message_history' not in st.session_state:
    st.session_state['message_history'] = []

if 'thread_id' not in st.session_state:
    st.session_state['thread_id'] = generate_thread_id()

if 'chat_threads' not in st.session_state:
    st.session_state['chat_threads'] = retrieve_all_threads() or []

if 'rag_vector_store' not in st.session_state:
    st.session_state['rag_vector_store'] = None

if 'rag_file_key' not in st.session_state:
    st.session_state['rag_file_key'] = None

if 'rag_error' not in st.session_state:
    st.session_state['rag_error'] = None

add_thread(st.session_state['thread_id'])


# **************************************** Sidebar UI *********************************

st.sidebar.title('LangGraph Chatbot')

with st.sidebar.container(horizontal=True):  # changed: put New Chat and Reset Database side by side
    if st.button('New Chat'):  # changed: moved New Chat inside the horizontal row
        reset_chat()
    if st.button('Reset Database'):  # added: button next to New Chat to wipe all saved chats
        reset_database()  # added: delete all chats from DB and start fresh

st.sidebar.header('Document RAG')
uploaded_file = st.sidebar.file_uploader(
    'Upload PDF or TXT', type=['pdf', 'txt'], key='rag_uploader'
)
index_uploaded_file(uploaded_file)

use_rag = False
if st.session_state['rag_error']:
    st.sidebar.error(st.session_state['rag_error'])
elif st.session_state['rag_vector_store'] is not None and uploaded_file is not None:
    st.sidebar.success(f"Ready: {uploaded_file.name}")
    use_rag = st.sidebar.checkbox('Answer using uploaded document', value=True, key='use_rag')

st.sidebar.header('My Conversations')

for thread_id in st.session_state['chat_threads'][::-1]:
    if st.sidebar.button(str(thread_id), key=f"thread_{thread_id}"):
        st.session_state['thread_id'] = thread_id
        messages = load_conversation(thread_id)

        temp_messages = []

        for msg in messages:
            if isinstance(msg, HumanMessage):
                role='user'
            else:
                role='assistant'
            temp_messages.append({'role': role, 'content': msg.content})

        st.session_state['message_history'] = temp_messages


# **************************************** Main UI ************************************

for message in st.session_state['message_history']:
    with st.chat_message(message['role']):
        st.markdown(message['content'])

user_input = st.chat_input('Type here')

if user_input:

    st.session_state['message_history'].append({'role': 'user', 'content': user_input})
    with st.chat_message('user'):
        st.markdown(user_input)

    CONFIG = {
        "configurable": {"thread_id": st.session_state["thread_id"]},
        "metadata": {
            "thread_id": st.session_state["thread_id"]
        },
        "run_name": "chat_turn",
    }

    with st.chat_message('assistant'):
        if use_rag and st.session_state['rag_vector_store'] is not None:
            with st.spinner('Searching document...'):
                ai_message = ask_rag(
                    user_input, store=st.session_state['rag_vector_store']
                )
            st.markdown(ai_message)
        else:
            ai_message = st.write_stream(
                message_chunk.content for message_chunk, metadata in chatbot.stream(
                    {'messages': [HumanMessage(content=user_input)]},
                    config= CONFIG,
                    stream_mode= 'messages'
                )
                if isinstance(message_chunk, AIMessageChunk) and message_chunk.content
            )

    st.session_state['message_history'].append({'role': 'assistant', 'content': ai_message})
