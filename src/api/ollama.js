import { Ollama } from 'ollama';

const ollama = new Ollama({ host: 'http://127.0.0.1:11434' });

/**
 * Streams a chat completion from Ollama.
 * @param {Array} messages - The full history of {role, content}
 * @param {Function} onChunk - Callback for each text fragment
 */
export const streamChat = async (messages, onChunk) => {
  try {
    const response = await ollama.chat({
      model: 'qwen3:8b',
      messages: messages,
      stream: true,
    });

    for await (const part of response) {
      onChunk(part.message.content);
    }
  } catch (error) {
    console.error('Ollama Error:', error);
    onChunk(" (Error connecting to Ollama. Is it running?) ");
  }
};