# 01 — Single Provider BYOK Implementation Plan (Gemini)

> **Scope & Status**: Planning & Documentation Only. No existing code is modified until this plan is reviewed and approved.
> **Phase**: Phase 1 of 3 (Foundation for Phase 2 Instance Separation and Phase 3 Multi-Provider/OAuth).

---

## 1. Current Architecture Analysis

Based on inspection of `E:\KG\BE\LEARNING\rag-document-api` and `E:\KG\FE\LEARNING\rag-document-api`:

- **LLM & Embedding Singletons**:
  - `src/providers/llm/gemini-provider.ts` initializes `const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY)` once at module load.
  - `src/providers/embedding/langchain-gemini-embeddings-provider.ts` also initializes `const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY)` once at module load.
  - Both `document.service.ts` (ingestion) and `rag.service.ts` (queries) call these singletons directly, so **every user shares the single platform `.env` `GEMINI_API_KEY`**.
- **Existing Security & Crypto Patterns**:
  - `src/common/utils/widget-key.ts` uses AES-256-GCM, currently deriving its key from `env.JWT_SECRET`.
  - `src/common/middlewares/auth-middleware.ts` enforces JWT Bearer tokens (`req.user = { id, email }`).
  - `src/config/logger.ts` uses Winston, and `src/common/middlewares/error-handler.ts` sanitizes 500 errors while returning `isPublic=true` messages for 4xx errors.
- **Frontend**:
  - Next.js 16 App Router with `apiClient` (`src/lib/api-client.ts`), React Query (`src/lib/query-keys.ts`), and `sidebar.tsx` navigation.

---

## 2. Proposed Architecture

Introduce per-user **Gemini BYOK (Bring Your Own Key)** while keeping the provider layer factory-ready for Phase 3 (additional providers & OAuth).

```
User (FE AI Settings)
   │  PUT /api/ai-config { api_key, model? }
   ▼
Backend (ai-config module)
   ├─ 1. Joi validation + rate limit
   ├─ 2. Live Gemini verification (tiny embed/generate check)
   ├─ 3. AES-256-GCM encrypt with AI_KEY_ENCRYPTION_SECRET
   ├─ 4. Persist UserAIConfig (provider='GEMINI', encryptedKey, keyLast4, status='ACTIVE')
   └─ 5. Write AuditLog (action='AI_KEY_UPDATED', no secrets)

Runtime (Document Upload / RAG Query / Public Widget)
   ├─ 1. Resolve UserAIConfig (TTLCache -> DB)
   ├─ 2. Decrypt key in memory for request scope only
   ├─ 3. Instantiate Gemini client via Provider Factory
   └─ 4. Execute LLM / Embedding call (fallback to env only if ALLOW_PLATFORM_FALLBACK=true)
```

### Future Compatibility Design
- Store `provider` (`'GEMINI'`), `authType` (`'BYOK'` — future `'OAUTH'`), and `model` on `UserAIConfig` so adding OpenAI/Anthropic/OAuth in Phase 3 requires **zero breaking schema changes**.
- Refactor `gemini-provider.ts` and `langchain-gemini-embeddings-provider.ts` into **factory functions** (`createGeminiLLMProvider(apiKey, model)` and `createGeminiEmbeddingProvider(apiKey, model)`) implementing `ILLMProvider` and `IEmbeddingProvider`.

---

## 3. Database / Schema Changes (`prisma/schema.prisma`)

1. **New `UserAIConfig` model** (`user_ai_configs`):
   - `id` (`UUID`, PK)
   - `userId` (`UUID`, `@unique`, FK → `User.id`, `onDelete: Cascade`)
   - `provider` (`String`, `@default("GEMINI")`)
   - `authType` (`String`, `@default("BYOK")`, `@map("auth_type")`) — future-ready for `OAUTH`
   - `llmModel` (`String`, `@default("gemini-2.5-flash")`, `@map("llm_model")`)
   - `embeddingModel` (`String`, `@default("gemini-embedding-001")`, `@map("embedding_model")`)
   - `encryptedApiKey` (`String?`, `@map("encrypted_api_key")`)
   - `keyLast4` (`String?`, `@map("key_last4")`)
   - `keyStatus` (`String`, `@default("ACTIVE")`, `@map("key_status")`) — `ACTIVE` | `INVALID` | `QUOTA_EXCEEDED`
   - `lastVerifiedAt` (`DateTime?`, `@map("last_verified_at")`)
   - `createdAt`, `updatedAt`
2. **New `AuditLog` model** (`audit_logs`) for tracking sensitive credential & admin actions without storing secrets:
   - `id` (`UUID`, PK), `userId` (`UUID?`, `@index`), `action` (`String`), `resourceType` (`String`), `resourceId` (`String?`), `metadata` (`Json?` — strictly redacted), `ipAddress` (`String?`), `createdAt` (`DateTime`).

---

## 4. Backend API and Service Changes (`E:\KG\BE\LEARNING\rag-document-api`)

1. **Environment Config (`src/config/env.ts`)**:
   - Add `AI_KEY_ENCRYPTION_SECRET` (Joi `string().min(32).required()` — strictly separate from `JWT_SECRET`).
   - Add `ALLOW_PLATFORM_FALLBACK` (`boolean().default(false)` — controls whether users without a BYOK key can use `env.GEMINI_API_KEY`).
   - Make `GEMINI_API_KEY` optional when `ALLOW_PLATFORM_FALLBACK=false`, or required when `true`.
2. **Encryption Utility (`src/common/utils/ai-key-crypto.ts`)**:
   - `encryptApiKey(plaintext: string): { encrypted: string; last4: string }` using AES-256-GCM (`12-byte` random IV + `16-byte` authTag).
   - `decryptApiKey(encrypted: string): string` (used only in memory at execution time).
   - `redactSecret(text: string): string` helper to strip `AIza...` / `Bearer ...` patterns before logging.
3. **New `ai-config` Module (`src/modules/ai-config/`)**:
   - `GET /api/ai-config` (JWT required): Returns `{ provider, auth_type, llm_model, embedding_model, has_api_key, key_last4, key_status, last_verified_at }`. **Never** returns `encryptedApiKey` or decrypted key.
   - `PUT /api/ai-config` (JWT required, rate-limited 10 req/min): Validates key format (`Joi`), verifies key live with Gemini (`models.get` or tiny `embedContent`), encrypts with AES-256-GCM, saves to `UserAIConfig`, invalidates `TTLCache`, writes `AuditLog`.
   - `DELETE /api/ai-config/key` (JWT required): Clears `encryptedApiKey` and `keyLast4`, invalidates cache, writes `AuditLog`.
4. **Provider Factories (`src/providers/`)**:
   - `createGeminiLLMProvider(apiKey: string, model?: string): ILLMProvider`
   - `createGeminiEmbeddingProvider(apiKey: string, model?: string): IEmbeddingProvider`
   - `aiConfigResolver.resolveForUser(userId)` used by `document.service.ts` and `rag.service.ts`.
5. **Audit & Logging**:
   - Add `auditLogRepository.create(...)` and ensure `logger.ts` / `error-handler.ts` never log request bodies containing `api_key` or Gemini raw error payloads that echo keys.

---

## 5. Frontend Changes (`E:\KG\FE\LEARNING\rag-document-api`)

1. **Navigation**: Add **AI Settings** (`/ai-settings`) to `src/enums/routes.enum.ts` and `src/components/layout/sidebar.tsx`.
2. **New `ai-config` Feature (`src/features/ai-config/`)**:
   - Displays current key status (`Configured ••••6lAw` or `Not Configured`), `key_status` badge (`ACTIVE` / `INVALID` / `QUOTA_EXCEEDED`), and `last_verified_at`.
   - Form to enter/replace Gemini API key (password-masked input, never pre-filled with the secret) with **Verify & Save** button.
   - **Delete Key** button with confirmation modal.
   - Global warning banner on `/documents` and `/query` if `has_api_key === false` (when `ALLOW_PLATFORM_FALLBACK=false`) or `key_status !== 'ACTIVE'`.

---

## 6. Security Considerations

- **No Credential Exposure**: `encryptedApiKey` and decrypted keys are never serialized in API responses, Swagger examples, Winston logs, or `errorHandler` outputs.
- **Dedicated Encryption Key**: `AI_KEY_ENCRYPTION_SECRET` is independent of `JWT_SECRET`.
- **Tenant Isolation**: `UserAIConfig` is queried strictly by `req.user.id` (from verified JWT) or `widgetService` resolved `user.id`. No user ID parameter is accepted from the client.
- **Rate Limiting & Validation**: Joi validation on `PUT /api/ai-config` + `express-rate-limit` (10 req/min) prevents brute-force key verification abuse.
- **Safe Error Handling**: Provider errors (`401`/`403`/`429`) are mapped to generic `APIError` messages without forwarding raw provider headers or URLs containing keys.

---

## 7. Implementation Flow & Dependencies

1. **Env & Crypto**: Add `AI_KEY_ENCRYPTION_SECRET` and `ai-key-crypto.ts`.
2. **Database**: Add `UserAIConfig` + `AuditLog` to `prisma/schema.prisma` and migrate.
3. **Providers**: Refactor Gemini LLM & Embedding providers into factories.
4. **Module**: Build `ai-config` repository, service (with `TTLCache`), validator, controller, and routes.
5. **Integration**: Update `document.service.ts` and `rag.service.ts` to resolve user credentials via `aiConfigResolver`.
6. **Frontend & Docs**: Build `/ai-settings` UI and update `docs/API_SOURCE_OF_TRUTH.md` & `docs/FRONTEND_API_INTEGRATION.md`.

*Dependency*: Phase 2 (Admin/User separation) depends on `UserAIConfig` remaining strictly owned by the Admin/Tenant so User-instance queries use the Admin's configured key without ever viewing or modifying it.

---

## 8. Edge Cases & Failure Scenarios

- **Invalid/Revoked Key on Save**: Live verification fails → return `400 INVALID_AI_KEY` without overwriting an existing valid key.
- **Key Revoked After Saving**: Live query/upload fails with Gemini `401`/`403` → update `keyStatus = 'INVALID'`, invalidate cache, return safe `402/400` to admin or generic unavailable message to widget visitor.
- **Quota Exhausted (`429`)**: Distinguish rate-limit vs. exhausted billing; mark `keyStatus = 'QUOTA_EXCEEDED'` on persistent quota failure.
- **User Has No Key (`ALLOW_PLATFORM_FALLBACK=false`)**: Document upload and RAG query immediately return `400 AI_KEY_REQUIRED` with a clear prompt to configure their key.
- **Key Replacement**: Atomically overwrites `encryptedApiKey`, `keyLast4`, resets `keyStatus = 'ACTIVE'`, and purges `TTLCache`.

---

## 9. Testing & Acceptance Criteria

- [ ] Saving an invalid Gemini key is rejected before DB write; valid key is encrypted with AES-256-GCM and stored with `last4` only.
- [ ] `GET /api/ai-config` never returns the plaintext or encrypted key.
- [ ] Logs and error responses contain zero occurrences of `AIza...` or `encryptedApiKey`.
- [ ] User A's documents and queries use User A's key; User B cannot read, use, or delete User A's key.
- [ ] Deleting a key immediately blocks subsequent queries (when fallback is disabled) and logs an `AuditLog` entry.
- [ ] `npx tsc --noEmit` and `npm run build` pass on both BE and FE.

---

## 10. Potential Risks & Recommendations

- **Risk**: Losing `AI_KEY_ENCRYPTION_SECRET` renders all stored keys unreadable.
  - **Recommendation**: Store `AI_KEY_ENCRYPTION_SECRET` in a secret manager with documented backup and support a `KEY_VERSION` prefix (`v1:...`) on ciphertext for future secret rotation.
- **Risk**: In-flight document processing if a user deletes their key mid-upload.
  - **Recommendation**: Resolve and decrypt the key once at job start (`uploadAndProcess`) and mark the document `FAILED` cleanly if Gemini rejects it mid-batch.
