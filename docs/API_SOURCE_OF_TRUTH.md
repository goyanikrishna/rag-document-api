# API SOURCE OF TRUTH

This document is the **single authoritative contract** for all endpoints in the Document Intelligence RAG API.

---

## Key Conventions & Rules

1. **JSON Property Naming**: All API JSON request and response field names are strictly `snake_case`.
2. **Validation**: All endpoints strictly enforce request payload, URL parameter, and query parameter validation using Joi schemas.
3. **Enum Enforcement**: Any field supporting an enum (e.g. `sort`, `order`, `status`, `mime_type`) is strictly validated against permitted enum values.

---

## Standard Response Format

### Success Response Structure

```json
{
  "success": true,
  "status": 200,
  "message": "Human readable success message.",
  "data": { ... }
}
```

### Error Response Structure

```json
{
  "success": false,
  "status": 400,
  "message": "Human readable error message.",
  "error": {
    "code": "ERROR_CODE_STRING"
  }
}
```

---

## Authentication & Authorization

All endpoints except `/api/auth/register` and `/api/auth/login` require HTTP Bearer Authentication header:

```http
Authorization: Bearer <your_jwt_token>
```

---

## Error Codes Catalog

| Error Code                | HTTP Status | Description                                                   |
| ------------------------- | ----------- | ------------------------------------------------------------- |
| `VALIDATION_ERROR`        | 400         | Request body, parameter, or query parameter validation failed |
| `INVALID_CREDENTIALS`     | 401         | Invalid email or password                                     |
| `EMAIL_ALREADY_EXISTS`    | 409         | User with this email already registered                       |
| `AUTHENTICATION_REQUIRED` | 401         | Missing or invalid Authorization header                       |
| `INVALID_TOKEN`           | 401         | Expired or unparseable JWT token                              |
| `FORBIDDEN`               | 403         | Attempted to access a resource owned by another user          |
| `NO_FILE_PROVIDED`        | 400         | Upload request missing `file` multipart field                 |
| `INVALID_FILE_TYPE`       | 400         | Extension or MIME type not supported                          |
| `NO_INDEXABLE_TEXT`       | 400         | Uploaded file contains no parseable text                      |
| `DOCUMENT_NOT_FOUND`      | 404         | Document ID does not exist                                    |
| `NO_RELEVANT_CONTENT`     | 200 / 404   | Vector similarity search returned no results                  |

---

## Complete Endpoints Catalog

### 1. Authentication

#### `POST /api/auth/register`

- **Auth**: Public
- **Validation Rules**: `name` (required, string, 2-100 chars), `email` (required, valid email), `password` (required, string, 6-128 chars)
- **Request Body**:
  ```json
  {
    "name": "Krishna Goyani",
    "email": "krishna@example.com",
    "password": "Password123!"
  }
  ```
- **Success Response (201)**:
  ```json
  {
    "success": true,
    "status": 201,
    "message": "User registered successfully.",
    "data": {
      "user": {
        "id": "uuid",
        "name": "Krishna Goyani",
        "email": "krishna@example.com",
        "created_at": "2026-10-01T05:00:00.000Z"
      },
      "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
    }
  }
  ```

#### `POST /api/auth/login`

- **Auth**: Public
- **Validation Rules**: `email` (required, valid email), `password` (required, string)
- **Request Body**:
  ```json
  {
    "email": "krishna@example.com",
    "password": "Password123!"
  }
  ```
- **Success Response (200)**:
  ```json
  {
    "success": true,
    "status": 200,
    "message": "Login successful.",
    "data": {
      "user": {
        "id": "uuid",
        "name": "Krishna Goyani",
        "email": "krishna@example.com",
        "created_at": "2026-10-01T05:00:00.000Z"
      },
      "token": "JWT_STRING"
    }
  }
  ```

#### `GET /api/auth/me`

- **Auth**: Bearer Token (Required)
- **Success Response (200)**:
  ```json
  {
    "success": true,
    "status": 200,
    "message": "User profile retrieved successfully.",
    "data": {
      "id": "uuid",
      "name": "Krishna Goyani",
      "email": "krishna@example.com",
      "created_at": "2026-10-01T05:00:00.000Z"
    }
  }
  ```
- **Error Responses**:
  - `401 Unauthorized`: Token missing or invalid (`AUTHENTICATION_REQUIRED`, `INVALID_TOKEN`)
  - `404 Not Found`: User does not exist (`USER_NOT_FOUND`)

---

### 2. Document Management

#### `POST /api/documents/upload`

- **Auth**: Bearer Token (Required)
- **Content-Type**: `multipart/form-data`
- **Form Data Field**: `file` (Required, PDF/DOCX/DOC/TXT, max 20MB)
- **Success Response (201)**:
  ```json
  {
    "success": true,
    "status": 201,
    "message": "Document uploaded and processed successfully.",
    "data": {
      "id": "uuid",
      "user_id": "uuid",
      "original_name": "sample.pdf",
      "filename": "1712345678-sample.pdf",
      "mime_type": "application/pdf",
      "size": 1048576,
      "status": "READY",
      "processed_at": "2026-10-01T05:00:05.000Z",
      "error_message": null,
      "uploaded_at": "2026-10-01T05:00:00.000Z"
    }
  }
  ```

#### `GET /api/documents`

- **Auth**: Bearer Token (Required)
- **Validation / Query Parameters**:
  - `page`: integer (min 1, default 1)
  - `limit`: integer (min 1, max 100, default 20)
  - `search`: string (optional)
  - `sort`: enum (`uploaded_at`, `original_name`, `size`, default `uploaded_at`)
  - `order`: enum (`asc`, `desc`, default `desc`)
- **Success Response (200)**:
  ```json
  {
    "success": true,
    "status": 200,
    "message": "Documents retrieved successfully.",
    "data": {
      "documents": [
        {
          "id": "uuid",
          "user_id": "uuid",
          "original_name": "sample.pdf",
          "filename": "1712345678-sample.pdf",
          "mime_type": "application/pdf",
          "size": 1048576,
          "status": "READY",
          "processed_at": "2026-10-01T05:00:05.000Z",
          "error_message": null,
          "uploaded_at": "2026-10-01T05:00:00.000Z"
        }
      ],
      "pagination": {
        "page": 1,
        "limit": 20,
        "total": 1,
        "total_pages": 1
      }
    }
  }
  ```

#### `GET /api/documents/:id`

- **Auth**: Bearer Token (Required — ownership checked)
- **Validation Rules**: `id` (required, valid UUID)
- **Success Response (200)**:
  ```json
  {
    "success": true,
    "status": 200,
    "message": "Document retrieved successfully.",
    "data": {
      "id": "uuid",
      "user_id": "uuid",
      "original_name": "sample.pdf",
      "filename": "1712345678-sample.pdf",
      "mime_type": "application/pdf",
      "size": 1048576,
      "status": "READY",
      "processed_at": "2026-10-01T05:00:05.000Z",
      "error_message": null,
      "uploaded_at": "2026-10-01T05:00:00.000Z"
    }
  }
  ```

#### `GET /api/documents/:id/file`

- **Auth**: Bearer Token (Required — ownership checked)
- **Validation Rules**: `id` (required, valid UUID)
- **Success Response (200)**: Raw Binary File Stream (`application/pdf`, `text/plain`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`)
- **Headers Returned**:
  - `Content-Type`: MIME type of document
  - `Content-Disposition`: `inline; filename="original_name.pdf"`
- **Error Responses**:
  - `401 Unauthorized`: Token missing or invalid (`AUTHENTICATION_REQUIRED`, `INVALID_TOKEN`)
  - `403 Forbidden`: Document owned by another user (`FORBIDDEN`)
  - `404 Not Found`: Document ID or physical file on disk missing (`DOCUMENT_NOT_FOUND`)

#### `DELETE /api/documents/:id`

- **Auth**: Bearer Token (Required — ownership checked)
- **Validation Rules**: `id` (required, valid UUID)
- **Success Response (200)**:
  ```json
  {
    "success": true,
    "status": 200,
    "message": "Document and its vector segments deleted successfully.",
    "data": null
  }
  ```

### 3. RAG Q&A Querying

#### `GET /api/rag/history` (Retrieve Q&A Query History)

- **Auth**: Bearer Token (Required)
- **Validation / Query Parameters**:
  - `document_id`: string UUID (optional. If passed, returns history for that document only. If omitted, returns global Q&A history where document_id is null)
  - `page`: integer (min 1, default 1)
  - `limit`: integer (min 1, max 100, default 20)

- **Success Response (200)**:
  ```json
  {
    "success": true,
    "status": 200,
    "message": "Query history retrieved successfully.",
    "data": {
      "history": [
        {
          "id": "uuid",
          "user_id": "uuid",
          "question": "What was our Q3 revenue?",
          "answer": "According to sales_report.pdf, Q3 revenue was $1.2M.",
          "created_at": "2026-10-01T06:00:00.000Z"
        }
      ],
      "pagination": {
        "page": 1,
        "limit": 20,
        "total": 1,
        "total_pages": 1
      }
    }
  }
  ```

#### `POST /api/rag/query` (Global Search Across All User Files)

- **Auth**: Bearer Token (Required)
- **Validation Rules**: `question` (required, string, 1-1000 chars), `stream` (optional boolean, default `false`)
- **Request Body**:
  ```json
  {
    "question": "What is our Q3 financial performance?",
    "stream": false
  }
  ```
- **Success Response (200 - Non-streaming)**:
  ```json
  {
    "success": true,
    "status": 200,
    "message": "Query processed successfully.",
    "data": {
      "answer": "According to financial_q3.pdf, revenue grew by 18%...",
      "sources": [
        {
          "document_id": "uuid",
          "document_name": "financial_q3.pdf",
          "page_number": 2,
          "content": "Q3 revenue grew by 18% compared to Q2...",
          "similarity": 0.88
        }
      ]
    }
  }
  ```

#### `POST /api/rag/:id/query` (Single Document Query)

- **Auth**: Bearer Token (Required — ownership checked)
- **Validation Rules**: `id` (required, valid UUID), `question` (required, string, 1-1000 chars), `stream` (optional boolean, default `false`)
- **Request Body**:
  ```json
  {
    "question": "What are the key terms in this agreement?",
    "stream": false
  }
  ```
- **Success Response (200 - Non-streaming)**:
  ```json
  {
    "success": true,
    "status": 200,
    "message": "Query processed successfully.",
    "data": {
      "answer": "The key terms include...",
      "sources": []
    }
  }
  ```

---

## Server-Sent Events (SSE) Streaming Protocol

When `stream: true` is sent in `POST /api/rag/query` or `POST /api/rag/:id/query`:

Response header: `Content-Type: text/event-stream`

### SSE Event Stream Sequence:

```
event: metadata
data: {"sources":[{"document_id":"uuid","document_name":"doc.pdf","page_number":1,"content":"...","similarity":0.85}]}

event: content
data: {"text":"According to "}

event: content
data: {"text":"doc.pdf..."}

event: done
data: [DONE]
```

If an error occurs mid-stream:

```
event: error
data: {"message":"Human-readable error description"}
```


---

## 5. Embeddable Widget Module

### 5.1 Get Widget Settings & Embed Script
- **Endpoint**: `GET /api/widget/settings`
- **Auth**: Bearer JWT required
- **Success (`200`)**:
```json
{
  "success": true,
  "status": 200,
  "message": "Widget settings retrieved successfully.",
  "data": {
    "widget_key": "wk_...",
    "widget_enabled": true,
    "widget_title": "Ask AI Assistant",
    "welcome_message": "Hi! Ask me anything about our documents.",
    "primary_color": "#2563eb",
    "allowed_origins": [],
    "embed_script": "<script src=\"https://your-api-domain/widget.js\" data-widget-key=\"wk_...\" defer></script>"
  }
}
```

### 5.2 Update Widget Settings
- **Endpoint**: `PATCH /api/widget/settings`
- **Auth**: Bearer JWT required
- **Request Body** (at least one field required):
  - `widget_enabled` (boolean, optional)
  - `widget_title` (string, 1–80 chars, optional)
  - `welcome_message` (string, 1–300 chars, optional)
  - `primary_color` (hex string `#RGB` or `#RRGGBB`, optional)
  - `allowed_origins` (string[], max 20 items, optional; empty allows all origins)
- **Success (`200`)**: Same shape as `GET /api/widget/settings`.

### 5.3 Rotate Widget Key
- **Endpoint**: `POST /api/widget/rotate-key`
- **Auth**: Bearer JWT required
- **Purpose**: Generates a new AES-256-GCM encrypted `widget_key` and immediately invalidates the previous key.
- **Success (`200`)**: Same shape as `GET /api/widget/settings`.

### 5.4 Serve Embeddable JavaScript Widget (Public)
- **Endpoint**: `GET /widget.js`
- **Auth**: Public (no JWT)
- **Response**: `application/javascript` self-contained Shadow DOM chat widget.

### 5.5 Get Public Widget Config (Public)
- **Endpoint**: `GET /api/widget/:widgetKey/config`
- **Auth**: Public (enforces `widget_enabled` and `allowed_origins` if configured)
- **Success (`200`)**:
```json
{
  "success": true,
  "status": 200,
  "message": "Widget configuration retrieved successfully.",
  "data": {
    "widget_enabled": true,
    "widget_title": "Ask AI Assistant",
    "welcome_message": "Hi! Ask me anything about our documents.",
    "primary_color": "#2563eb"
  }
}
```
- **Errors**: `404 WIDGET_NOT_FOUND`, `403 WIDGET_DISABLED`, `403 ORIGIN_NOT_ALLOWED`.

### 5.6 Public Widget Query (Public)
- **Endpoint**: `POST /api/widget/:widgetKey/query`
- **Auth**: Public (rate-limited: 20 req/min per IP; enforces `widget_enabled` and `allowed_origins`)
- **Request Body**: `{ "question": "string (1..1000)", "stream": true | false }`
- **Success (`200`)**: Standard RAG JSON response or SSE stream (`metadata`, `content`, `done`, `error`).


---

## 6. AI Configuration / Multi-Provider BYOK Module

### 6.1 Get Current User AI Config
- **Endpoint**: `GET /api/ai-config`
- **Auth**: Bearer JWT required
- **Success (`200`)**:
```json
{
  "success": true,
  "status": 200,
  "message": "AI configuration retrieved successfully.",
  "data": {
    "provider": "GEMINI",
    "auth_type": "BYOK",
    "llm_model": "gemini-2.5-flash",
    "fallback_llm_model": null,
    "embedding_provider": "GEMINI",
    "embedding_model": "gemini-embedding-001",
    "has_api_key": true,
    "key_last4": "6lAw",
    "has_embedding_key": false,
    "embedding_key_last4": null,
    "key_status": "ACTIVE",
    "needs_reindex": false,
    "platform_fallback_enabled": false
  }
}
```

### 6.2 Discover Available Models
- **Endpoint**: `GET /api/ai-config/models?provider=GEMINI`
- **Auth**: Bearer JWT required
- **Supported Providers**: `GEMINI`, `OPENAI`, `ANTHROPIC`, `GROQ`, `OPENROUTER`

### 6.3 Update / Verify AI Config & Keys
- **Endpoint**: `PUT /api/ai-config`
- **Auth**: Bearer JWT required (rate-limited: 10 req/min per IP)
- **Request Body**: `provider`, `api_key`, `llm_model`, `fallback_llm_model`, `embedding_provider`, `embedding_model`, `embedding_api_key`
- **Errors**: `400 INVALID_AI_KEY`, `400 EMBEDDING_KEY_REQUIRED`, `400 VALIDATION_ERROR`, `429 TOO_MANY_REQUESTS`

### 6.4 Re-index Documents (After Embedding Model Change)
- **Endpoint**: `POST /api/ai-config/reindex`
- **Auth**: Bearer JWT required (rate-limited: 10 req/min per IP)
- **Success (`200`)**: `{ "reindexed_count": 5, "failed_count": 0 }`

### 6.5 AI Usage Summary
- **Endpoint**: `GET /api/ai-config/usage`
- **Auth**: Bearer JWT required
- **Success (`200`)**: `{ "total_requests": 42, "chat_requests": 30, "embedding_requests": 12, "avg_latency_ms": 620 }`

### 6.6 Delete Stored AI API Keys
- **Endpoint**: `DELETE /api/ai-config/key`
- **Auth**: Bearer JWT required (rate-limited: 10 req/min per IP)

### 6.7 OpenRouter OAuth 2.0 PKCE
- **Authorize**: `GET /api/ai-config/oauth/openrouter/authorize` (JWT required) → returns `{ "authorize_url": "https://openrouter.ai/auth?..." }`
- **Callback**: `GET /api/ai-config/oauth/openrouter/callback?code=...&state=...` (validated via one-time PKCE `state`, encrypts returned key with AES-256-GCM, sets `auth_type = "OAUTH"`, and redirects to `/ai-settings?oauth=success`)
