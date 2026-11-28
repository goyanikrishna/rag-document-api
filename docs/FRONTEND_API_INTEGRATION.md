# Frontend API Integration Guide

This guide is designed for frontend developers integrating with the **Document Intelligence RAG API**.

---

## Quick Reference

- **Base URL**: `http://localhost:8001/api`
- **Interactive Swagger Docs**: `http://localhost:8001/api-docs`
- **OpenAPI JSON Spec**: `http://localhost:8001/api-docs.json`

---

## Key Rules & Naming Conventions

1. **JSON Key Naming**: All API JSON payload and response keys are strictly formatted in **`snake_case`**.
2. **Validation**: All endpoints strictly enforce request validation via Joi. Invalid payloads return HTTP `400 Bad Request` with `error.code: "VALIDATION_ERROR"`.
3. **Enum Values**: Enum fields (such as `sort` query parameter) only accept valid values defined in the contract (`uploaded_at`, `original_name`, `size`).

---

## Authentication Flow

1. Register user via `POST /api/auth/register` or login via `POST /api/auth/login`.
2. Store the returned `token` in secure storage (e.g. `localStorage` or `sessionStorage`).
3. Include the token in all subsequent requests via HTTP Header:
   ```
   Authorization: Bearer <your_token_here>
   ```
4. Fetch current user profile at any time via `GET /api/auth/me` with the Authorization header. Response format:
   ```json
   {
     "success": true,
     "status": 200,
     "message": "User profile retrieved successfully.",
     "data": {
       "id": "c39a82e1-4567-4e32-a1b2-123456789abc",
       "name": "Krishna Goyani",
       "email": "krishna@example.com",
       "created_at": "2026-10-01T05:00:00.000Z"
     }
   }
   ```

---

## Response Formats

### Standard Success Response

All endpoints return a uniform envelope:

```json
{
  "success": true,
  "status": 200,
  "message": "Documents retrieved successfully.",
  "data": { ... }
}
```

### Standard Error Response

All non-streaming error responses return a uniform error envelope:

```json
{
  "success": false,
  "status": 400,
  "message": "Invalid file type.",
  "error": {
    "code": "INVALID_FILE_TYPE"
  }
}
```

---

## Pagination & Search Guide (`GET /api/documents`)

When listing documents, frontend developers can pass pagination, search, and sorting query parameters:

```http
GET /api/documents?page=1&limit=20&search=report&sort=uploaded_at&order=desc
```

### Parameters:

- `page` (number, default: `1`): Current page number.
- `limit` (number, default: `20`, max: `100`): Documents per page.
- `search` (string, optional): Search string matched against original filename.
- `sort` (string enum: `uploaded_at`, `original_name`, `size`, default: `uploaded_at`): Field to sort by.
- `order` (string enum: `asc`, `desc`, default: `desc`): Sort direction.

### Response Data Structure:

```json
{
  "success": true,
  "status": 200,
  "message": "Documents retrieved successfully.",
  "data": {
    "documents": [
      {
        "id": "c39a82e1-4567-4e32-a1b2-123456789abc",
        "user_id": "a1b2c3d4-5678-90ab-cdef-1234567890ab",
        "original_name": "q3_report.pdf",
        "filename": "1712345678-q3_report.pdf",
        "mime_type": "application/pdf",
        "size": 1048576,
        "status": "READY",
        "processed_at": "2026-10-01T05:01:00.000Z",
        "error_message": null,
        "uploaded_at": "2026-10-01T05:00:00.000Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 45,
      "total_pages": 3
    }
  }
}
```

---

## Fetching & Previewing Document Files (`GET /api/documents/:id/file`)

To view or download the raw physical document file binary (PDF, DOCX, TXT):

```javascript
async function fetchDocumentFileBlob(documentId) {
  const response = await fetch(`http://localhost:8001/api/documents/${documentId}/file`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${localStorage.getItem('token')}`,
    },
  });

  if (!response.ok) {
    throw new Error('Failed to fetch document file');
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  return objectUrl; // Use as src for <iframe> or text reader
}
```

---

## Fetching Q&A Chat History (`GET /api/rag/history`)

To fetch past questions and AI responses for the user (or filtered by document):

```javascript
async function fetchQueryHistory(documentId = null, page = 1, limit = 20) {
  const params = new URLSearchParams({ page, limit });
  if (documentId) params.append('document_id', documentId);

  const response = await fetch(`http://localhost:8001/api/rag/history?${params}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${localStorage.getItem('token')}`,
    },
  });

  const data = await response.json();
  return data.data; // { history: [...], pagination: {...} }
}
```

---

## SSE Streaming Integration Example (EventSource / fetch)

To stream LLM responses in real-time (`stream: true`):

```javascript
async function queryWithStreaming(question, documentId = null) {
  const url = documentId
    ? `http://localhost:8001/api/rag/${documentId}/query`
    : `http://localhost:8001/api/rag/query`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${localStorage.getItem('token')}`,
    },
    body: JSON.stringify({ question, stream: true }),
  });

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value);
    const lines = chunk.split('\n\n');

    for (const line of lines) {
      if (line.startsWith('event: metadata')) {
        const metadata = JSON.parse(line.replace('event: metadata\ndata: ', ''));
        console.log('Sources:', metadata.sources);
      } else if (line.startsWith('event: content')) {
        const content = JSON.parse(line.replace('event: content\ndata: ', ''));
        process.stdout.write(content.text);
      } else if (line.startsWith('event: error')) {
        const error = JSON.parse(line.replace('event: error\ndata: ', ''));
        console.error('Stream Error:', error.message);
      } else if (line.includes('[DONE]')) {
        console.log('\n--- Stream Complete ---');
      }
    }
  }
}
```


---

## Embeddable Chat Widget Integration

Registered users can manage their embeddable chat widget via:
- `GET /api/widget/settings` — Retrieve `widget_key`, settings, and ready-to-copy `<script>` tag
- `PATCH /api/widget/settings` — Update `widget_enabled`, `widget_title`, `welcome_message`, `primary_color`, and `allowed_origins`
- `POST /api/widget/rotate-key` — Rotate the encrypted `widget_key`

Any external website can embed the floating Q&A chat modal by pasting the generated `<script>` tag:

```html
<script src="https://your-api-domain/widget.js" data-widget-key="wk_..." defer></script>
```


---

## AI Settings (BYOK — Gemini API Key)

Admins can manage their own encrypted Gemini API key via:
- `GET /api/ai-config` — Retrieve masked key status (`has_api_key`, `key_last4`, `key_status`, `last_verified_at`)
- `PUT /api/ai-config` — Verify a Gemini API key live and store it encrypted (`AES-256-GCM`)
- `DELETE /api/ai-config/key` — Remove the stored API key


---

## Admin Platform vs. External Script User Instance

- **Admin Platform (JWT Required)**: Registered admins upload/delete documents, configure their BYOK Gemini key (`/api/ai-config`), and manage their embeddable widget (`/api/widget/settings`).
- **External Script User Instance (No Login / No JWT)**: Visitors on external websites interact only with `GET /widget.js`, `GET /api/widget/:widgetKey/config`, and `POST /api/widget/:widgetKey/query` (strictly read-only Q&A scoped to the Admin's `READY` documents).
