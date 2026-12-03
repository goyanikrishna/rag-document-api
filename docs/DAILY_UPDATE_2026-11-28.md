Demo: DocIntelligence
=====================

Date: 2026-11-27
----------------

1. Backend

- Unique Encrypted Key per Admin:
  - Every registered user automatically gets a unique, encrypted widget key linked only to their account.
  - User can rotate (regenerate) their key anytime to immediately block old keys.
- Easy Embed Script (widget.js):
  - Generated a ready-to-use script tag that works on any website (HTML, React, Next.js, WordPress, etc.) without extra setup.
  - Opens a clean floating chat icon and scrollable Q&A popup that does not clash with the host website’s design.
- Real-Time Streaming Answers:
  - Visitor questions stream word-by-word in real time for a fast, smooth chat experience.
- Strong Security & Prompt-Injection Protection:
  - Blocks unauthorized websites using an optional Allowed Domains list and rate limits public requests to prevent abuse.
  - Filters out prompt-injection / jailbreak attempts and strictly keeps AI answers grounded only in the admin’s uploaded documents.
- Faster Performance:
  - Added database vector indexing and smart caching so repeated questions and widget loads respond much faster.
  - Fixed CORS settings so the dashboard and external websites connect smoothly.

2. Frontend

- New Embed Widget Page:
  - Added an Embed Widget section in the dashboard sidebar.
- 1-Click Script & Key Copy:
  - User can copy the script tag or their encrypted key in one click and rotate the key safely with a confirmation popup.
- Widget Customization & Domain Control:
  - Easy form to turn the widget on/off, edit the chat title, welcome message, brand color, and allowed website domains.
- Live Widget Preview:
  - Added a Preview Live Widget button so user can test the chat icon and streaming Q&A directly on the page before adding it to another site.

Date: 2026-11-30
----------------

BE
--

Phase 1: Bring Your Own Key (BYOK)

- Per-User Encrypted Keys:
  - Each admin saves, replaces, or deletes their own AI API key instead of sharing one server key.
  - Keys are verified live before saving and encrypted with AES-256-GCM using a dedicated AI_KEY_ENCRYPTION_SECRET.
  - Keys are never returned in API responses or written to logs.
- Audit Trail:
  - Added AuditLog tracking for key additions, replacements, deletions, OAuth connections, and document re-indexing.

Phase 2: Admin vs. External Script Separation, Security & Code Optimization

- Separate APIs & Middleware:
  - Admin endpoints require a valid Admin JWT; external visitors never log in and only access read-only widget endpoints (config and query) via authenticatePublicWidget.
- Prompt-Injection & Data Isolation:
  - Blocks SQL/command/jailbreak prompts, isolates context inside XML tags, and aborts streaming if internal rule text appears (with zero DB/file-write tools for AI).
- Stream Cancellation:
  - Cancels upstream AI HTTP streams immediately when a user clears or closes chat mid-response.
- Code Optimization & Standards:
  - Extracted duplicated SSE streaming logic into a shared streamSSEResponse utility and Gemini error handling into handleGeminiProviderError.
  - Removed all any types, centralized enums (AIProvider, AIKeyStatus, QuerySource, AuditAction), centralized messages in app-messages.ts, minimized response payloads, and fixed DocumentStatus.READY filtering in vector search.

Phase 3: Multi-Provider, OpenRouter OAuth & Dynamic Models

- Multi-Provider Factory & Adapters:
  - Built unified provider factory supporting Google Gemini, OpenAI, Anthropic, Groq, and OpenRouter, automatically adapting models.
- OpenRouter OAuth 2.0 PKCE:
  - Implemented 1-click OAuth 2.0 PKCE (authorize + callback with one-time state validation) redirecting back to FRONTEND_APP_URL, while keeping direct key entry for non-OAuth providers.
- Dynamic Models & Fallback:
  - Added live model discovery (GET /api/ai-config/models) with 6-hour TTL caching, custom model ID support, and automatic fallback_llm_model retry on model errors.
- Embeddings, Re-Index & Usage Tracking:
  - Standardized 768-dim embeddings across Gemini & OpenAI, tracked embedding models per document, added 1-click re-indexing (POST /api/ai-config/reindex), and added usage metrics (GET /api/ai-config/usage).

FE
--

Phase 1: BYOK Controls

- AI Settings Page (/ai-settings):
  - Displays masked key status (••••last4), key health badge (ACTIVE / INVALID / QUOTA_EXCEEDED), Show/Hide eye toggle on key inputs, and Remove Keys confirmation modal.

Phase 2: Proxy

- Next.js Proxy:
  - Configured same-origin Next.js proxy.

Phase 3: Multi-Provider, OAuth & Searchable Model UI

- Interactive Provider Cards:
  - Replaced plain dropdowns with visual provider cards showing OAuth + API Key vs API Key and Chat + Embeddings vs Chat Only badges.
- OpenRouter OAuth New-Tab Flow:
  - Added Connect with OpenRouter (OAuth) button opening strictly in a new tab (preventing form submit/same-tab redirect) with automatic BroadcastChannel sync back to the main tab.
- Custom Searchable Model Dropdowns:
  - Built SearchableSelect component for search model.

Date: 2026-12-02
----------------

BE
--

- Strict BYOK & OAuth Enforcement:

  - Disabled platform fallback (ALLOW_PLATFORM_FALLBACK=false) and removed all server GEMINI_API_KEY fallbacks so every registered user must provide their own API key or OAuth access.
  - Updated keyStatus tracking so RAG query errors also update INVALID and QUOTA_EXCEEDED statuses, and fixed OpenAI to chat-only provider switching to reset embeddingProvider to GEMINI cleanly.

- Security, OAuth & Widget Fixes:

  - Fixed widget rate-limit bypass by keying rate limiters by client IP and validating widgetKey before rate limiting.
  - Added rate limiting to OpenRouter OAuth authorize and callback routes, and preserved custom OpenRouter models when reconnecting OAuth.
  - Removed internal source citations from public widget responses (sources remain admin-only) and added hex-color CSS-injection protection in widget.js.

- Validation, Env & Code Optimization:

  - Standardized email validation (trim, lowercase, max 254, regex) and race-safe duplicate email 409 handling, plus strong password policy (8-128 chars with upper, lower, number, and special character) and trimming on all inputs.
  - Enforced fixed 6-digit hex color (#RRGGBB) and valid http/https Allowed Origins validation in widget settings.
  - Moved external AI provider URLs, OAuth URLs, and WIDGET_KEY_ENCRYPTION_SECRET into strict required env validation and updated .env.example with CORS_ORIGINS.
  - Unified AES-256-GCM crypto into aes-gcm.ts, extracted shared resolveBaseUrl helper, deduplicated RAG fallback and 429 history logic, removed dead getPublicConfig code, and replaced static strings with enums and ErrMessages/SuccessMessages.

- Documents & Streaming:

  - Added GET /api/documents/:id/content to extract clean text for .docx and .doc inline viewing, and cleaned up failed upload files from disk.
  - Propagated AbortSignal from SSE res.on('close') down to Gemini, Anthropic, and OpenAI-compatible fetch streams for immediate cancellation.

FE
--

- Summary & AI Settings:

  - Added usage summary cards. [Need to check in detail]
  - Replaced native browser validation with custom inline validation and required (*) indicators across Login, Register, AI Settings, and Embed Widget forms.

- Auth, Input & Validation Consistency:

  - Matched backend email and strong password validation (including excludeEmptyString for required checks), blocked leading/space-only input across all text fields, and stripped all spaces in email, tel, and password fields.
  - Enforced fixed #RRGGBB hex color input and Allowed Origins URL validation on Embed Widget settings.

- Chat, Documents & Viewer Consistency:

  - Added AbortController with a Stop button in ChatWindow, handled 401 expiry redirect and CRLF/buffer flushing in useSSEStream, and preserved current session messages when loading older history.
  - Removed file source preview cards from chat messages for refresh consistency.
  - Added inline Word (.docx/.doc) text viewing, moved Copy / Download / New Tab into the top Document Detail header (removing duplicate filename, MIME, and download/copy bars so the viewer uses full space), and hid View and Download options for FAILED documents.
  - Respected ?tab=chat query parameter on document detail pages and reset Dropzone file input after validation errors.

- Mobile Responsiveness, Drawer & UI Polish:

  - Added mobile-responsive slide-over navigation drawer in Sidebar and hamburger toggle in Navbar, plus ngrok allowedDevOrigins support in next.config.ts.
  - Improved modal scrolling (max-h-[90vh]), chat bubble overflow, and mobile layouts across all pages.
  - Added outside-click and route-leave cleanup for the Admin live widget preview modal, removed partial hover highlights on empty/loading table rows, and standardized pointer/not-allowed cursors across all actions.
