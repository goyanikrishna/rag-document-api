# 03 — Future Architecture: Multi-Provider, OAuth & Dynamic AI Management

> **Scope & Status**: Future Architecture Blueprint (Planning & Documentation Only).
> **Phase**: Phase 3 of 3 (Builds on Phase 1 BYOK Factory Foundation & Phase 2 Tenant RBAC).

---

## 1. Current Architecture Analysis

After Phase 1 & Phase 2:
- `UserAIConfig` stores `provider`, `authType`, `llmModel`, `embeddingModel`, and `encryptedApiKey` per Admin.
- `ILLMProvider` (`src/providers/llm/llm-provider.interface.ts`) and `IEmbeddingProvider` (`src/providers/embedding/embedding-provider.interface.ts`) define clean, provider-agnostic contracts.
- `document_chunks.embedding` uses PostgreSQL `pgvector` `vector(768)` with an HNSW index.

To scale to **any AI provider**, **OAuth connections**, **zero-downtime model updates**, and **usage/cost governance**, the single-provider Gemini factory needs to evolve into a full **Multi-Provider AI Orchestration Layer**.

---

## 2. Proposed Architecture

```
Admin (AI Settings)
  ├─ BYOK Flow: Paste API Key ──► Live Verify ──► AES-256-GCM Encrypt ──► ProviderCredential
  └─ OAuth Flow (where supported): OAuth2 + PKCE ──► Token Exchange ──► AES-256-GCM Encrypt

AI Orchestration Layer (Runtime)
  ├─ 1. Model Discovery Service: Live Provider /models API + 6h TTLCache + DB Fallback Catalog
  ├─ 2. Credential Resolver: Decrypt active BYOK key or refresh OAuth access token
  ├─ 3. Provider Factory:
  │      ├─ GeminiAdapter
  │      ├─ OpenAICompatibleAdapter (OpenAI, Groq, OpenRouter, Together, etc.)
  │      └─ AnthropicAdapter
  ├─ 4. Resilience Wrapper: Timeout + Circuit/Error Classifier + Fallback Model Retry
  └─ 5. Usage Meter: Log prompt_tokens, completion_tokens, embedding_tokens per tenant
```

### Supported Providers & Auth Matrix
| Provider | LLM Support | Embedding Support | Auth Mode |
| :--- | :--- | :--- | :--- |
| **Google Gemini** | Yes | Yes (`768d`) | Direct API Key (BYOK — no provider OAuth key-issuance) |
| **OpenAI** | Yes | Yes (`768d` via `dimensions: 768`) | Direct API Key (BYOK — no provider OAuth key-issuance) |
| **Anthropic (Claude)** | Yes | No (pair with Gemini/OpenAI) | Direct API Key (BYOK — no provider OAuth key-issuance) |
| **Groq** | Yes (OpenAI-compatible) | No (pair with Gemini/OpenAI) | Direct API Key (BYOK — no provider OAuth key-issuance) |
| **OpenRouter** | Yes (100+ models, OpenAI-compatible) | No (pair with Gemini/OpenAI) | **OAuth 2.0 PKCE** (`Connect with OpenRouter`) + Direct API Key (BYOK) |

---

## 3. Database / Schema Changes (`prisma/schema.prisma`)

1. **Extend `UserAIConfig` / Add `ProviderCredential` (`provider_credentials`)**:
   - `id`, `userId` (FK), `provider` (`GEMINI` | `OPENAI` | `ANTHROPIC` | `GROQ` | `OPENROUTER`)
   - `authType` (`BYOK` | `OAUTH`)
   - `encryptedAccessToken` / `encryptedApiKey`, `encryptedRefreshToken` (for OAuth), `tokenExpiresAt`, `scopes`
   - `keyLast4`, `status` (`ACTIVE` | `INVALID` | `QUOTA_EXCEEDED` | `REVOKED`), `lastVerifiedAt`
2. **Add `AIModelCatalog` (`ai_model_catalog`)**:
   - `id`, `provider`, `modelId`, `displayName`, `capability` (`CHAT` | `EMBEDDING`), `dimensions` (`Int?`), `isActive` (`Boolean`), `isDeprecated` (`Boolean`), `updatedAt`
3. **Update `UserAIConfig` Model Selection**:
   - `llmProvider`, `llmModel`, `fallbackLlmProvider`, `fallbackLlmModel`
   - `embeddingProvider`, `embeddingModel`, `embeddingDimensions` (`@default(768)`)
4. **Update `Document` & Add `ReindexJob` (`reindex_jobs`)**:
   - Track `embeddingProvider`, `embeddingModel`, `embeddingDimensions` on `Document`.
   - `ReindexJob` tracks batch re-embedding progress (`PENDING` | `RUNNING` | `COMPLETED` | `FAILED`, `totalDocs`, `processedDocs`).
5. **Add `AIUsageLog` (`ai_usage_logs`)**:
   - `id`, `adminUserId`, `actorUserId`, `source` (`DASHBOARD` | `USER_APP` | `WIDGET`), `provider`, `model`, `operation` (`CHAT` | `EMBEDDING`), `promptTokens`, `completionTokens`, `totalTokens`, `latencyMs`, `createdAt`.

---

## 4. Backend API and Service Changes

1. **Provider Factory & Adapters (`src/providers/`)**:
   - `OpenAICompatibleLLMProvider`: Single adapter parameterized by `{ baseURL, apiKey, model }` covering **OpenAI**, **Groq** (`https://api.groq.com/openai/v1`), and **OpenRouter** (`https://openrouter.ai/api/v1`).
   - `AnthropicLLMProvider`: Implements `ILLMProvider` using `@anthropic-ai/sdk` with SSE streaming.
   - `OpenAIEmbeddingProvider`: Implements `IEmbeddingProvider` with `dimensions: 768` (Matryoshka truncation) to match `vector(768)`.
2. **Dynamic Model Discovery (`ai-model-discovery.service.ts`)**:
   - `GET /api/ai-config/models?provider=OPENAI` fetches live models from the provider's `/models` endpoint, merges with `AIModelCatalog`, caches in `TTLCache` (6h TTL), and supports manual cache invalidation.
   - Accepts **Custom Model ID** overrides validated against safe alphanumeric/hyphen/dot/colon regex (`^[a-zA-Z0-9._:/-]{2,100}$`).
3. **OAuth Credential Lifecycle (`src/modules/ai-oauth/`)**:
   - `GET /api/ai-oauth/:provider/authorize` → Generates PKCE `code_verifier` + signed `state` (stored in short-lived `TTLCache`), redirects to provider OAuth consent.
   - `GET /api/ai-oauth/:provider/callback` → Exchanges code for tokens, encrypts `access_token` + `refresh_token` with AES-256-GCM, stores in `ProviderCredential`.
   - `POST /api/ai-oauth/:provider/revoke` → Calls provider revocation endpoint (if available) and deletes local encrypted tokens.
   - **Auto-Refresh**: Transparently refreshes expired OAuth `access_token` using `refresh_token` before LLM calls.
4. **Re-Indexing Pipeline (`POST /api/ai-config/reindex`)**:
   - Re-chunks/re-embeds existing `Document`s whenever an Admin switches `embeddingProvider` or `embeddingModel`, processing in batches and updating `Document.embeddingModel` atomically per document.
5. **Resilience & Fallback Strategy**:
   - Unified error normalizer maps `401/403` → `INVALID_KEY`, `402/insufficient_quota` → `QUOTA_EXCEEDED`, `404 model_not_found` → `MODEL_UNAVAILABLE`, `502/503` → `PROVIDER_OUTAGE`.
   - If `fallbackLlmProvider` / `fallbackLlmModel` is configured and primary fails with `MODEL_UNAVAILABLE` or `PROVIDER_OUTAGE`, automatically retries once with the fallback provider/model.
6. **Usage Tracking (`GET /api/ai-usage/summary`)**:
   - Aggregates token consumption by provider, model, and source (`DASHBOARD` vs `USER_APP` vs `WIDGET`).

---

## 5. Frontend Changes (Admin Instance)

- **Multi-Provider AI Settings**:
  - Provider selector cards (Gemini, OpenAI, Anthropic, Groq, OpenRouter) with **Connect via OAuth** (where supported) or **Add API Key (BYOK)**.
  - Dynamic **Primary Model** + **Fallback Model** dropdowns populated from live discovery + **Custom Model ID** input.
  - Separate **Embedding Provider/Model** section when a chat-only provider (Anthropic/Groq) is selected.
  - **Re-index Documents** banner & progress indicator when `document.embeddingModel !== config.embeddingModel`.
- **Usage & Health Dashboard**:
  - Token usage chart/summary and provider health status badges.

---

## 6. Security Considerations

- **Encrypted OAuth & BYOK Tokens**: All API keys, OAuth access tokens, and refresh tokens encrypted at rest via AES-256-GCM using `AI_KEY_ENCRYPTION_SECRET`.
- **OAuth CSRF & PKCE**: Strict `state` verification + PKCE (`S256`) on all OAuth flows; never pass tokens in frontend URL fragments.
- **No Secret Leakage**: Adapter errors and `AIUsageLog` redact all headers, keys, and raw provider responses.
- **Strict Model ID Validation**: Regex allowlist prevents path traversal or SSRF when interpolating model IDs into provider URLs.
- **Tenant Isolation**: `ProviderCredential`, `ReindexJob`, and `AIUsageLog` are strictly scoped by `adminUserId`.

---

## 7. Implementation Flow & Dependencies

1. **Schema & Migrations**: Add `ProviderCredential`, `AIModelCatalog`, `ReindexJob`, `AIUsageLog`.
2. **Adapters & Factories**: Implement OpenAI-compatible, Anthropic, and OpenAI-embedding adapters.
3. **Model Discovery & Cache**: Build live `/models` fetcher + `TTLCache` + fallback catalog.
4. **OAuth Module**: Implement PKCE authorize/callback/refresh/revoke for supported providers (e.g., OpenRouter, Google).
5. **Resilience & Usage**: Add fallback routing, error classification, and token usage logging.
6. **Re-indexing & FE**: Build batch re-index job + Admin UI updates.

---

## 8. Edge Cases & Failure Scenarios

- **OAuth Refresh Token Revoked by User Externally**: Refresh fails → mark credential `REVOKED`, alert Admin in dashboard, return generic unavailable message on User/Widget instances.
- **Embedding Dimension Mismatch**: Querying documents embedded with `1536d` using a `768d` query fails in `pgvector` → prevent mismatch by standardizing on `768d` AND filtering vector search by `d.embedding_model = activeEmbeddingModel` (or prompting re-index).
- **Provider Deprecates a Model Overnight**: Live discovery removes it; runtime `404` triggers `MODEL_UNAVAILABLE` status + automatic retry via `fallbackLlmModel`.
- **Re-indexing Partial Failure**: Process per document inside a transaction for chunk replacement; failed docs retain error status for retry without corrupting already-indexed docs.

---

## 9. Testing & Acceptance Criteria

- [ ] Switching LLM provider between Gemini, OpenAI, Anthropic, Groq, and OpenRouter works without restarting the server.
- [ ] New models returned by provider `/models` API appear in the dropdown within cache TTL without code changes.
- [ ] Primary model `404`/`503` automatically falls back to `fallbackLlmModel` when configured.
- [ ] OAuth PKCE flow encrypts and refreshes tokens without exposing them to the frontend.
- [ ] Re-indexing updates all documents to the new embedding model and vector search succeeds cleanly.
- [ ] `AIUsageLog` accurately records token counts without logging prompts or secrets.

---

## 10. Potential Risks & Recommendations

- **Risk**: Different providers format SSE streaming chunks and token usage metadata differently.
  - **Recommendation**: Normalize all adapters behind `ILLMProvider.generateResponseStream` yielding plain text deltas and returning `{ promptTokens, completionTokens }` via an optional callback.
- **Risk**: Re-indexing large document libraries can hit provider rate limits.
  - **Recommendation**: Run `ReindexJob` asynchronously with concurrency throttling (e.g., 2–3 docs at a time, batch size 20 chunks) and exponential backoff on `429`.
