# Document Intelligence RAG Platform — Product Overview

## 1. System Overview
- Full-stack, multi-tenant Document Intelligence & RAG (Retrieval-Augmented Generation) platform.
- Lets administrators upload documents, connect their own AI providers, chat with their knowledge base in real time, and embed a public Q&A widget on external websites.
- Built with a strict separation between authenticated Admin management and unauthenticated Public Widget visitors.

---

## 2. User Roles
- **Admin (Registered User)**: Full workspace access—manages AI keys/providers, uploads and views documents, runs AI Q&A with source citations, views query history, and configures the embeddable widget.
- **Public Widget Visitor**: No login required—chats via the embedded website widget and receives AI answers from the admin's ready documents without seeing internal document names or page citations.

---

## 3. Core Features (Module-Wise)

### Module 1: Authentication & Session Management
- Email and password registration and login with encrypted password storage.
- Token-based session authentication protecting all admin workspace features.
- Automatic session expiry handling that clears credentials and redirects to login on unauthorized access.
- Rate-limited authentication to prevent brute-force attempts.

---

### Module 2: AI Settings, BYOK & Multi-Provider Engine
- **Bring Your Own Key (BYOK)**: Admins save, replace, or delete their own AI API keys instead of sharing a single server key.
- **Live Key Verification & Encryption**: Keys are verified live before saving, stored with AES-256-GCM encryption, masked (`••••last4`) in the UI, and never exposed in responses or logs.
- **Key Health Status**: Tracks and displays `ACTIVE`, `INVALID`, `QUOTA_EXCEEDED`, and `MODEL_UNAVAILABLE` states automatically when uploads or queries fail.
- **Multi-Provider Support**:
  - **Chat + Embeddings**: Google Gemini, OpenAI (standardized to 768-dimension vectors).
  - **Chat Only**: Anthropic, Groq, OpenRouter (paired with Gemini or OpenAI embeddings).
- **OpenRouter OAuth 2.0 PKCE**: 1-click new-tab OAuth connection with one-time state validation, automatic cross-tab sync, and preservation of custom model selections on reconnect.
- **Dynamic Model Discovery & Fallback**: Live model catalog discovery with 6-hour caching, searchable model dropdowns, custom model ID support, and automatic retry using an optional fallback model.
- **One-Click Document Re-Indexing**: Detects embedding model mismatches and re-indexes ready documents in batches.
- **Usage & Audit Tracking**: Tracks request counts and average latency, and logs key/model/OAuth/re-index events in an audit trail.

---

### Module 3: Document Management & Ingestion Pipeline
- **Supported Formats**: Upload PDF, Word (`.docx`, `.doc`), and plain text (`.txt`) files up to 20 MB.
- **Automated Processing Lifecycle**: Tracks each document through `PENDING` → `PROCESSING` → `READY` (or `FAILED`).
- **Text Extraction & Vector Indexing**: Extracts text, splits content into overlapping chunks, generates 768-dimension vector embeddings, and records the embedding model used.
- **Library Controls**: Paginated document list with search, sorting, inline PDF/text preview, file download, and cascade deletion (removes database records, vectors, and stored files).
- **Failure Cleanup**: Automatically removes temporary uploaded files from disk if processing fails.

---

### Module 4: RAG Intelligence, Streaming Chat & History
- **Single & Multi-Document Q&A**: Ask questions scoped to one specific document or across all ready documents in the user's library.
- **Real-Time Streaming & Stop Control**: Streams answers token-by-token via Server-Sent Events (SSE) with a **Stop** button that immediately cancels the upstream AI request.
- **Admin-Only Source Citations**: Displays matched document names, page numbers, snippets, and similarity scores in the admin chat UI.
- **Paginated Query History**: Loads past conversations per document or workspace while keeping new session messages intact during pagination.
- **Prompt-Injection & Leak Protection**: Blocks jailbreak/SQL/command-injection prompts, isolates context inside XML boundaries, and aborts streaming if internal system rules appear.

---

### Module 5: Embeddable Public Chat Widget
- **Zero-Dependency Shadow DOM Widget**: Single `<script>` snippet embeds a customizable chat launcher and modal on any external website without CSS conflicts.
- **Appearance & Domain Controls**: Customize widget title, welcome message, primary color, enable/disable toggle, and domain allowlist (`Allowed Origins`).
- **Encrypted Key & Rotation**: Uses a dedicated encrypted widget key (`wk_...`) with 1-click key rotation that immediately invalidates old keys.
- **Public Access & Rate Limiting**: Enforces origin allowlists and per-IP rate limits without requiring visitor login, and hides internal source citations from public visitors.

---

## 4. Security & Infrastructure Highlights
- Strict per-user data isolation across documents, vectors, chat history, AI configs, and audit logs.
- Dedicated AES-256-GCM encryption secrets for AI keys and widget keys.
- Secret redaction in logs and generic error responses in production (no stack traces or SQL exposed).
- Environment-configurable platform fallback mode (`ALLOW_PLATFORM_FALLBACK`) and wildcard tunnel/proxy support for local/ngrok testing.
