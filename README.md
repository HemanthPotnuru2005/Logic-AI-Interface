
# Logic AI Interface

![Python](https://img.shields.io/badge/Python-3776AB?style=flat-square&logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-000000?style=flat-square&logo=flask&logoColor=white)
![LangChain](https://img.shields.io/badge/LangChain-1C3C3C?style=flat-square)
![LangGraph](https://img.shields.io/badge/LangGraph-1C3C3C?style=flat-square)
![Groq](https://img.shields.io/badge/Groq-F55036?style=flat-square)
![FAISS](https://img.shields.io/badge/FAISS-0467DF?style=flat-square)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite)
![LangSmith](https://img.shields.io/badge/LangSmith-121212?style=flat-square)

**An intelligent conversational workspace for AI-powered interactions and document-based knowledge retrieval.**

## Overview

Logic AI Interface is an AI-powered conversational application that combines large language models with Retrieval-Augmented Generation (RAG) to provide general AI conversations and context-aware document question answering.

The application enables users to upload documents, interact with their content, manage conversations, customize AI generation parameters, and receive streaming responses through a unified web interface.

Built using LangChain, LangGraph, Flask, and Groq, the project demonstrates the practical integration of modern AI engineering concepts into a full-stack application.

The frontend was designed and developed using Google Antigravity as an AI-assisted development environment.

## Live Demo

**Live Application:** [Launch Logic AI Interface](https://logic-ai-interface.onrender.com/)

## Key Features

### Conversational AI

- Natural language conversations powered by large language models.
- Conversation history and session management.
- Creation, selection, and deletion of conversations.
- Real-time response streaming using Server-Sent Events (SSE).
- Configurable language model generation parameters.

### Document Intelligence

- Retrieval-Augmented Generation (RAG).
- Support for PDF, TXT, and Markdown documents.
- Multiple document management.
- Automatic document processing and text chunking.
- Semantic similarity search using vector embeddings.
- Context-aware answers grounded in uploaded documents.
- Maximum Marginal Relevance (MMR) retrieval.

### Customization and Monitoring

- Configurable document chunk size and overlap.
- Adjustable retrieval parameters.
- Configurable LLM temperature and generation settings.
- Token usage tracking.
- LangSmith integration for tracing and debugging.
- SQLite-based conversation checkpointing.

### User Interface

- Custom web-based conversational interface.
- Integrated document management.
- Conversation history navigation.
- AI configuration controls.
- AI-assisted frontend development using Google Antigravity.

## Technology Stack

| Category | Technology |
| --- | --- |
| Programming Language | Python |
| Backend Framework | Flask |
| Frontend | HTML, CSS, JavaScript |
| UI Development | Google Antigravity |
| AI Framework | LangChain |
| Workflow Orchestration | LangGraph |
| LLM Provider | Groq |
| Language Model | OpenAI GPT-OSS 20B |
| Embedding Model | Google Gemini Embeddings |
| Vector Store | FAISS |
| Database | SQLite |
| Document Processing | PyPDF |
| Data Validation | Pydantic |
| Observability | LangSmith |
| Response Streaming | Server-Sent Events (SSE) |
| Deployment | Render |
| Version Control | Git and GitHub |

## System Architecture

Logic AI Interface supports two primary workflows: general AI conversations and document-based question answering.

### Conversational AI Architecture

```mermaid
flowchart TD
    A[User] --> B[Web Interface]
    B --> C[Flask Backend]
    C --> D[LangGraph Workflow]
    D <--> E[SQLite Checkpointing]
    D --> F[Groq API]
    F --> G[GPT-OSS 20B]
    G --> H[Streaming Response]
    H --> B
```

### Document Processing Pipeline

```mermaid
flowchart TD
    A[Document Upload] --> B[Document Loader]
    B --> C[Text Extraction]
    C --> D[Text Chunking]
    D --> E[Gemini Embeddings]
    E --> F[FAISS Vector Store]
```

### RAG Query Pipeline

```mermaid
flowchart TD
    A[User Question] --> B[Query Embedding]
    B --> C[Vector Search]
    D[FAISS Vector Store] --> C
    C --> E[Relevant Document Chunks]
    E --> F[Context and User Question]
    F --> G[Language Model]
    G --> H[Context-Aware Response]
    H --> I[User Interface]
```

## How It Works

### General Conversation Mode

1. The user submits a question through the web interface.
2. The Flask backend receives and processes the request.
3. LangGraph manages the conversation workflow and state.
4. SQLite checkpointing supports conversation history.
5. The language model generates a response through Groq.
6. The response is streamed back to the user interface.

### Document-Based RAG Mode

1. The user uploads one or more supported documents.
2. The application extracts text from the documents.
3. The extracted text is divided into smaller chunks.
4. Google Gemini generates vector embeddings for the chunks.
5. The embeddings are indexed in the vector store.
6. The user's question is converted into a query embedding.
7. Relevant document chunks are retrieved using vector search.
8. The retrieved context and user question are passed to the language model.
9. The generated response is displayed in the user interface.

## Retrieval Configuration

The application provides configurable retrieval settings to explore and optimize RAG performance.

| Parameter | Purpose |
| --- | --- |
| Chunk Size | Controls the size of individual document segments. |
| Chunk Overlap | Preserves context between adjacent document chunks. |
| Retrieval Count | Determines the number of relevant chunks retrieved. |
| MMR Retrieval | Balances relevance and diversity in retrieved content. |
| Temperature | Controls randomness in generated responses. |
| Maximum Tokens | Controls the maximum length of generated output. |

These settings allow users to experiment with different retrieval and generation configurations.

## Core Project Structure

```text
Logic-AI-Interface/
│
├── static/                  # Web interface and static assets
│
├── server.py                # Flask backend and API endpoints
├── llm.py                   # LLM integration and conversation workflow
├── rag.py                   # RAG implementation
├── rag_raw.py               # Additional retrieval implementation
├── app.py                   # Additional application entry point
│
├── requirements.txt         # Python dependencies
├── .gitignore               # Git exclusion rules
└── README.md                # Project documentation
```

## Getting Started

Follow the instructions below to run Logic AI Interface locally.

### Prerequisites

- Python
- Git
- Groq API key
- Google Gemini API key
- LangSmith API key (optional)

### 1. Clone the Repository

```bash
git clone https://github.com/HemanthPotnuru2005/Logic-AI-Interface.git
cd Logic-AI-Interface
```

### 2. Create a Virtual Environment

```bash
python -m venv venv
```

Activate the virtual environment.

**Windows (PowerShell):**

```powershell
.\venv\Scripts\Activate.ps1
```

**Windows (Command Prompt):**

```cmd
venv\Scripts\activate.bat
```

**macOS / Linux:**

```bash
source venv/bin/activate
```

### 3. Install Dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure Environment Variables

Create a `.env` file in the root directory.

```env
GROQ_API_KEY=your_groq_api_key
GOOGLE_API_KEY=your_google_api_key

# Optional LangSmith configuration
LANGSMITH_API_KEY=your_langsmith_api_key
LANGSMITH_TRACING=false
LANGSMITH_PROJECT=Logic-AI-Interface
```

API keys can be obtained from:

- [Groq Console](https://console.groq.com/keys)
- [Google AI Studio](https://aistudio.google.com/apikey)
- [LangSmith](https://smith.langchain.com/)

Never commit API keys or sensitive environment variables to version control.

### 5. Run the Application

```bash
python server.py
```

Open the local URL displayed in the terminal.

## Environment Variables

| Variable | Description | Required |
| --- | --- | --- |
| `GROQ_API_KEY` | Authenticates requests to Groq's LLM inference service. | Yes |
| `GOOGLE_API_KEY` | Authenticates requests to Google's embedding service. | Yes for RAG |
| `LANGSMITH_API_KEY` | Enables LangSmith authentication. | Optional |
| `LANGSMITH_TRACING` | Controls LangSmith tracing. | Optional |
| `LANGSMITH_PROJECT` | Defines the LangSmith project name. | Optional |

## Supported Document Formats

| Format | Extension |
| --- | --- |
| Portable Document Format | `.pdf` |
| Plain Text | `.txt` |
| Markdown | `.md` |

Document retrieval quality depends on the content, structure, and readability of the uploaded files.

## Example Use Cases

### General AI Assistance

- Explain programming concepts.
- Generate and explain code.
- Answer technical questions.
- Assist with learning and research.
- Summarize complex topics.

### Document-Based Assistance

- Ask questions about uploaded research papers.
- Retrieve information from technical documentation.
- Analyze reports and textual documents.
- Extract relevant information from study materials.
- Explore organizational knowledge and policies.

## Conversation Management

Logic AI Interface uses LangGraph and SQLite checkpointing to manage conversational state.

The conversation management system supports:

- Creating new conversations.
- Maintaining conversation history.
- Switching between conversations.
- Deleting conversations.
- Preserving conversation context for follow-up questions.

## Response Streaming

The application uses Server-Sent Events (SSE) to stream generated responses from the Flask backend to the frontend.

Instead of waiting for the complete response, users can view generated content progressively, providing a more responsive conversational experience.

## Observability and Monitoring

LangSmith integration supports monitoring and debugging AI workflows when tracing is enabled.

This helps developers inspect:

- LLM requests and responses.
- Workflow execution.
- Model behavior.
- Errors and debugging information.
- Token usage and performance metrics where available.

## AI-Assisted Frontend Development

The user interface was designed and implemented using Google Antigravity as an AI-assisted development environment.

The frontend uses HTML, CSS, and JavaScript to provide an interactive workspace for AI conversations, document management, retrieval configuration, and response visualization.

The backend integrates the interface with Flask, LangChain, LangGraph, document retrieval, conversation checkpointing, and external AI services.

## Deployment

Logic AI Interface is hosted on Render.

The deployed application requires the necessary API keys to be configured securely within the hosting environment.

| Configuration | Details |
| --- | --- |
| Hosting Platform | Render |
| Backend Framework | Flask |
| Environment Configuration | Hosting Environment Variables |
| LLM Inference | Groq API |
| Embedding Service | Google Gemini API |

## Current Limitations

- Response accuracy depends on document quality and retrieval relevance.
- External API rate limits may affect application availability.
- Local SQLite storage is not intended for distributed production workloads.
- In-memory document indexes may not persist across application restarts.
- User authentication and access isolation require further development before production use.
- AI-generated responses may contain inaccuracies and should be independently verified.
- Large documents may increase processing time and resource consumption.

## Roadmap

### AI and Retrieval

- [ ] Implement hybrid keyword and semantic search.
- [ ] Integrate document reranking.
- [ ] Add page-level source citations.
- [ ] Introduce RAG evaluation metrics.
- [ ] Support additional language models.
- [ ] Expand supported document formats.

### Backend and Infrastructure

- [ ] Implement user authentication.
- [ ] Introduce user-specific conversation and document isolation.
- [ ] Add API rate limiting and upload validation.
- [ ] Integrate persistent vector storage.
- [ ] Migrate to a production-ready database.
- [ ] Add automated testing and continuous integration.

### User Experience

- [ ] Introduce conversation export functionality.
- [ ] Add advanced document management.
- [ ] Improve accessibility and responsive design.
- [ ] Expand token usage and performance analytics.

## Learning Objectives

Logic AI Interface was developed to explore and implement modern AI engineering concepts, including:

- Large language model integration.
- Retrieval-Augmented Generation.
- Vector embeddings and semantic search.
- LangGraph workflow orchestration.
- Stateful conversational AI.
- SQLite-based checkpointing.
- Document ingestion and retrieval pipelines.
- Real-time response streaming.
- LLM observability and debugging.
- Full-stack AI application development.
- AI-assisted frontend development.
- Cloud deployment.

## Author

**Hemanth Potnuru**

[GitHub Profile](https://github.com/HemanthPotnuru2005)

---

**Logic AI Interface — Connecting conversations, documents, and artificial intelligence in a unified workspace.**
