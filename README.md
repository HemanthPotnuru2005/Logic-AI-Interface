🧠 Logic AI Interface
An Intelligent AI Workspace for Conversational AI & Document-Based Question Answering

Logic AI Interface is an AI-powered conversational workspace that combines Large Language Models (LLMs), Retrieval-Augmented Generation (RAG), semantic search, and LangGraph to create an intelligent and context-aware chat experience.

The application allows users to interact with AI, upload PDF and TXT documents, ask questions based on their uploaded content, and manage persistent conversations through an intuitive interface.

Built with Python and modern AI technologies, the project aims to make document understanding and AI-powered information retrieval simple, interactive, and efficient.

✨ Features
AI-Powered Chat: Interact with an LLM through a conversational interface.
Document-Based RAG: Upload PDF and TXT files and ask questions about their content.
Semantic Search: Uses FAISS vector search to retrieve relevant information from documents.
LangGraph Integration: Manages conversational workflows and maintains chat state.
Persistent Chat History: Stores conversations using SQLite.
Multiple Conversations: Create new chats and revisit previous conversations.
Streaming Responses: Receive AI-generated responses incrementally.
Document Indexing: Converts uploaded documents into searchable vector representations.
Conversation Management: Reset individual conversations or clear saved chat history.
🛠️ Tech Stack
Technology	Purpose
Python	Core programming language
Streamlit	Interactive user interface
Flask	Backend API layer
LangChain	LLM and document processing integration
LangGraph	Conversation workflow and state management
Groq	LLM inference
Google Gemini Embeddings	Text embedding generation
FAISS	Vector storage and similarity search
SQLite	Persistent conversation storage
🏗️ Architecture

The application combines conversational AI with document retrieval to provide two complementary experiences.

1. General AI Chat
The user submits a message through the chat interface.
The message is passed to the LangGraph-powered chatbot.
The LLM processes the input using Groq.
The generated response is streamed back to the interface.
Conversation state is maintained for future interactions.
2. Document-Based Question Answering (RAG)
The user uploads a PDF or TXT document.
The document is processed and divided into smaller text chunks.
Gemini embeddings convert the chunks into vector representations.
FAISS indexes the vectors for efficient similarity search.
When the user asks a question, relevant document chunks are retrieved.
The retrieved context is used to generate a relevant answer.
🔄 RAG Workflow
text
       User Uploads Document
                |
                v
        Document Processing
                |
                v
          Text Chunking
                |
                v
       Gemini Embeddings
                |
                v
         FAISS Vector Store
                |
                v
          User Question
                |
                v
       Semantic Similarity Search
                |
                v
        Relevant Context
                |
                v
          LLM Processing
                |
                v
        AI-Generated Answer

📂 Project Structure
text
Logic-AI-Interface/
│
├── static/
│
├── app.py             # Main Streamlit application
├── server.py          # Server entry point
├── llm.py             # LLM and LangGraph implementation
├── rag.py             # Document processing and RAG pipeline
├── rag_raw.py         # Additional RAG implementation
│
├── requirements.txt   # Python dependencies
├── .gitignore
└── README.md

⚙️ Installation & Setup
Prerequisites
Python 3.10+
Git
Groq API key
Google Gemini API key
Step 1: Clone the Repository
bash
git clone https://github.com/HemanthPotnuru2005/Logic-AI-Interface.git

bash
cd Logic-AI-Interface

Step 2: Create a Virtual Environment
bash
python -m venv venv


Activate the environment:

Windows:

bash
venv\Scripts\activate


Linux / macOS:

bash
source venv/bin/activate

Step 3: Install Dependencies
bash
pip install -r requirements.txt

Step 4: Configure API Keys

Create a .env file in the project root and configure the API credentials required by the application.

env
GROQ_API_KEY=your_groq_api_key
GOOGLE_API_KEY=your_google_api_key


Use the environment variable names expected by your implementation if they differ.

Step 5: Run the Application

Launch the Streamlit interface:

bash
streamlit run app.py


Open the local URL displayed in your terminal to access the application.

💡 Use Cases
Research paper analysis and question answering.
Understanding lengthy PDF documents.
Extracting information from text files.
AI-assisted learning and studying.
Document-based knowledge retrieval.
Context-aware conversational AI applications.
🔮 Future Improvements
Support for uploading and querying multiple documents simultaneously.
Advanced document management and indexing.
Source citations and page-level references in generated answers.
Improved conversation memory and context retention.
Support for additional document formats.
User authentication and personalized workspaces.
Cloud deployment and scalable vector storage.
🤝 Contributing

Contributions, suggestions, and improvements are welcome!

Fork the repository.
Create a new feature branch.
Commit your changes.
Push your branch.
Open a Pull Request.
👨‍💻 Author

Hemanth Potnuru

GitHub: @HemanthPotnuru2005

Project: Logic AI Interface

⭐ If you find this project interesting, consider giving it a star!

Built with Python, LLMs, LangGraph, and RAG.
