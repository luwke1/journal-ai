import { Ollama } from 'ollama';

// Everything runs against a local Ollama instance. The env overrides are mostly
// for trying other models without touching code.
export const OLLAMA_HOST = process.env.OLLAMA_HOST || 'http://127.0.0.1:11434';
export const CHAT_MODEL = process.env.JOURNAL_CHAT_MODEL || 'qwen3:8b';
export const EMBEDDING_MODEL = process.env.JOURNAL_EMBED_MODEL || 'qwen3-embedding:4b';

export const ollama = new Ollama({ host: OLLAMA_HOST });

// Turns the fetch error you get when Ollama isn't running into something a
// user can act on.
export function describeOllamaError(err) {
    const msg = err?.cause?.code || err?.message || String(err);
    if (/ECONNREFUSED|fetch failed/i.test(msg)) {
        return `Couldn't reach Ollama at ${OLLAMA_HOST}. Is it running? (\`ollama serve\`)`;
    }
    if (/not found/i.test(err?.message ?? '')) {
        return `${err.message}. Try \`ollama pull ${CHAT_MODEL}\` and \`ollama pull ${EMBEDDING_MODEL}\`.`;
    }
    return err?.message ?? msg;
}
