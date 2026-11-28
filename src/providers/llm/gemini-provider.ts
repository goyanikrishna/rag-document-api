import { Content, GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '@/config/env';
import { ErrMessages } from '@/common/constants/app-messages';
import { handleGeminiProviderError } from '@/common/utils/gemini-error';
import { IChatMessage, ILLMProvider, ILLMResponse } from './llm-provider.interface';

function buildSystemInstruction(systemInstruction?: string): Content | undefined {
  if (!systemInstruction) return undefined;
  return { role: 'system', parts: [{ text: systemInstruction }] };
}

/**
 * Factory creating a request-scoped Gemini LLM provider using the user's API key.
 */
export function createGeminiLLMProvider(
  apiKey: string,
  modelName: string = env.GEMINI_MODEL,
): ILLMProvider {
  const genAI = new GoogleGenerativeAI(apiKey);

  async function generateResponse(
    prompt: string,
    systemInstruction?: string,
  ): Promise<ILLMResponse> {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: buildSystemInstruction(systemInstruction),
      });

      const result = await model.generateContent(prompt);
      const text = result.response.text();

      if (!text) {
        throw new Error('Received empty response from Gemini API.');
      }

      return { text };
    } catch (error: unknown) {
      handleGeminiProviderError(
        error,
        'Generation',
        ErrMessages.aiRateLimitExceeded,
        ErrMessages.aiGenerationFailed,
        'Gemini LLM API',
      );
    }
  }

  async function generateChatResponse(
    messages: IChatMessage[],
    systemInstruction?: string,
  ): Promise<ILLMResponse> {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: buildSystemInstruction(systemInstruction),
      });

      const history = messages.slice(0, -1).map((msg) => ({
        role: msg.role === 'model' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      }));

      const chat = model.startChat({ history });
      const lastMessage = messages[messages.length - 1].content;
      const result = await chat.sendMessage(lastMessage);
      const text = result.response.text();

      if (!text) {
        throw new Error('Received empty chat response from Gemini API.');
      }

      return { text };
    } catch (error: unknown) {
      handleGeminiProviderError(
        error,
        'Chat',
        ErrMessages.aiRateLimitExceeded,
        ErrMessages.aiGenerationFailed,
        'Gemini LLM API',
      );
    }
  }

  async function generateResponseStream(
    prompt: string,
    systemInstruction?: string,
  ): Promise<AsyncGenerator<string, void, unknown>> {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: buildSystemInstruction(systemInstruction),
      });

      const resultStream = await model.generateContentStream(prompt);

      async function* makeGenerator() {
        try {
          for await (const chunk of resultStream.stream) {
            const text = chunk.text();
            if (text) {
              yield text;
            }
          }
        } catch (streamIterError: unknown) {
          handleGeminiProviderError(
            streamIterError,
            'Streaming Chunk',
            ErrMessages.aiRateLimitExceeded,
            ErrMessages.aiGenerationFailed,
            'Gemini LLM API',
          );
        }
      }

      return makeGenerator();
    } catch (error: unknown) {
      handleGeminiProviderError(
        error,
        'Streaming',
        ErrMessages.aiRateLimitExceeded,
        ErrMessages.aiGenerationFailed,
        'Gemini LLM API',
      );
    }
  }

  return {
    generateResponse,
    generateChatResponse,
    generateResponseStream,
  };
}

export default createGeminiLLMProvider(env.GEMINI_API_KEY || '', env.GEMINI_MODEL);
