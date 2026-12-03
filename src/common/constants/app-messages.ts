export const ErrMessages = {
  // ─── Authentication ───────────────────────────────────────────────────────
  invalidCredentials: 'Invalid email or password.',
  invalidEmail: 'Please provide a valid email address.',
  weakPassword:
    'Password must be 8–128 characters and include uppercase, lowercase, number, and special character.',
  emailAlreadyExists: 'An account with this email address already exists.',
  userNotFound: 'User not found.',

  // ─── Authorization ────────────────────────────────────────────────────────
  documentAccessForbidden: 'You do not have permission to access this document.',
  documentQueryForbidden: 'You do not have permission to query this document.',

  // ─── File Upload ─────────────────────────────────────────────────────────
  noFileProvided: 'No document file was provided in the upload request.',
  invalidFileType:
    'Invalid file type. Only PDF (.pdf), DOCX (.docx), and TXT (.txt) files are allowed.',
  unsupportedFileType: 'Unsupported file type. Only PDF, DOCX, and TXT documents are supported.',

  // ─── Document ────────────────────────────────────────────────────────────
  documentNotFound: 'Document not found.',
  pdfParseFailed: 'Failed to parse PDF document.',
  docxParseFailed: 'Failed to parse DOCX document.',
  noIndexableText: 'The uploaded document does not contain any indexable text.',

  // ─── RAG ─────────────────────────────────────────────────────────────────
  noRelevantContent:
    'No relevant content sections were found in the document to answer the question.',
  notFoundInDocument: "I couldn't find that information in the uploaded document.",
  notFoundInUserDocuments: "I couldn't find that information in your uploaded documents.",

  // ─── Widget ──────────────────────────────────────────────────────────────
  widgetNotFound: 'Invalid or unknown widget key.',
  widgetDisabled: 'This chat widget is currently disabled by its administrator.',
  widgetOriginForbidden: 'This domain is not authorized to use this chat widget.',

  // ─── AI Config / BYOK ────────────────────────────────────────────────────
  aiKeyRequired: 'Please configure your AI API key in AI Settings before using this feature.',
  embeddingKeyRequired:
    'Selected chat provider does not support embeddings. Please configure a Gemini or OpenAI embedding key.',
  invalidAiKey: 'The provided AI API key is invalid, expired, or lacks required permissions.',
  invalidAiKeyFormat: 'API key contains invalid characters.',
  aiModelUnavailable:
    'The configured AI model is unavailable or deprecated. Please select another model in AI Settings.',
  aiQuotaExceeded: 'Your AI API key quota or billing limit has been exceeded.',
  aiRateLimitExceeded: 'AI quota or rate limit exceeded. Please wait a few moments and try again.',
  aiGenerationFailed: 'AI generation failed. Please try again later.',
  invalidOAuthState: 'Invalid or expired OAuth state.',
  embeddingRateLimitExceeded:
    'AI rate limit or free quota exceeded for embeddings. Please wait a few moments and try again.',
  embeddingGenerationFailed: 'Embedding generation failed. Please try again later.',
  tooManyAiConfigRequests: 'Too many AI configuration requests. Please try again in a minute.',

  // ─── Widget (Validation & Rate Limits) ───────────────────────────────────
  invalidWidgetKeyFormat: 'Invalid widget key format.',
  invalidPrimaryColor: 'primary_color must be a valid hex color (e.g. #2563eb).',
  invalidAllowedOrigin:
    'Each allowed origin must be "*" or a valid http(s) origin (e.g. https://myapp.com).',
  tooManyWidgetRequests: 'Too many chat requests. Please try again in a minute.',
  tooManyWidgetConfigRequests: 'Too many configuration requests. Please try again in a minute.',
  streamProcessingError: 'An error occurred while processing your query.',
};

export const SuccessMessages = {
  // ─── Auth ─────────────────────────────────────────────────────────────────
  userRegistered: 'User registered successfully.',
  loginSuccessful: 'Login successful.',
  profileRetrieved: 'User profile retrieved successfully.',

  // ─── Document ────────────────────────────────────────────────────────────
  documentUploaded: 'Document uploaded and processed successfully.',
  documentsRetrieved: 'Documents retrieved successfully.',
  documentRetrieved: 'Document retrieved successfully.',
  documentDeleted: 'Document and its vector segments deleted successfully.',

  // ─── RAG ─────────────────────────────────────────────────────────────────
  queryProcessed: 'Query processed successfully.',
  historyRetrieved: 'Query history retrieved successfully.',

  // ─── Widget ──────────────────────────────────────────────────────────────
  widgetSettingsRetrieved: 'Widget settings retrieved successfully.',
  widgetSettingsUpdated: 'Widget settings updated successfully.',
  widgetKeyRotated: 'Widget key rotated successfully.',
  widgetConfigRetrieved: 'Widget configuration retrieved successfully.',

  // ─── AI Config / BYOK ────────────────────────────────────────────────────
  aiConfigRetrieved: 'AI configuration retrieved successfully.',
  aiConfigUpdated: 'AI configuration verified and saved successfully.',
  aiConfigDeleted: 'AI API key removed successfully.',
  aiModelsRetrieved: 'Available AI models retrieved successfully.',
  documentsReindexed: 'Documents re-indexed successfully.',
  aiUsageRetrieved: 'AI usage summary retrieved successfully.',
  oauthAuthorizeUrlGenerated: 'OAuth authorization URL generated successfully.',
};
