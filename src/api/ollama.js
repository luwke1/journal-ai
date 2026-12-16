// Chat with the local model, grounded in whatever journal excerpts the
// retriever finds for the latest message.

import { ollama, CHAT_MODEL, describeOllamaError } from './config.js';
import { searchJournals } from './embed.js';

// qwen3:8b runs comfortably with an 8k window on consumer GPUs. Older turns
// get dropped before the retrieved context does, since the context is the
// part that makes answers personal.
const CONTEXT_WINDOW = 8192;
const MAX_HISTORY_MESSAGES = 12;

const PERSONA = `You are a thoughtful, warm conversation partner inside the user's private journaling app.
Give honest, grounded insight first; ask a question only when it would genuinely move things forward.
A little dry humour is fine when the moment allows it. Never diagnose or give medical advice, and if
the user seems to be in crisis, gently point them toward real-world support.`;

function formatDate(iso) {
    if (!iso) return 'undated';
    return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function buildSystemPrompt(excerpts) {
    if (!excerpts.length) return PERSONA;

    const context = excerpts
        .map((e, i) => `[${i + 1}] "${e.title}" (${formatDate(e.date)})\n${e.text}`)
        .join('\n\n');

    return `${PERSONA}

Below are excerpts from the user's own journal that look relevant to what they just said.
Use them to notice patterns and connect the present to the past, and mention when something
was written if it helps. Only bring them up when they're actually relevant, and don't invent
details that aren't there.

${context}`;
}

// Short follow-ups ("why?", "what about last month") don't carry enough
// meaning to search on alone, so fold in the user's previous message too.
function retrievalQuery(history) {
    const userTurns = history.filter(m => m.role === 'user').map(m => m.content);
    const last = userTurns.at(-1) ?? '';
    if (last.length >= 40 || userTurns.length < 2) return last;
    return `${userTurns.at(-2)}\n${last}`;
}

/**
 * Start a streamed reply. Returns immediately with an `abort` handle; progress
 * is reported through the callbacks. `done` resolves once the stream finishes,
 * is aborted, or fails (errors go to onError rather than rejecting).
 */
export function startChat(history, { onSources, onToken, onError }) {
    let stream = null;
    let aborted = false;
    let resolveAbort;
    const abortSignal = new Promise(r => { resolveAbort = r; });

    const work = (async () => {
        try {
            const messages = history
                .filter(m => m.role === 'user' || m.role === 'assistant')
                .slice(-MAX_HISTORY_MESSAGES);

            let excerpts = [];
            try {
                excerpts = await searchJournals(retrievalQuery(messages));
            } catch (err) {
                // Retrieval failing shouldn't take chat down with it.
                console.warn('[chat] retrieval failed, answering without context:', err.message);
            }
            if (aborted) return;

            onSources?.(excerpts.map(e => ({ journalId: e.journal_id, title: e.title, date: e.date, score: e.score })));

            stream = await ollama.chat({
                model: CHAT_MODEL,
                messages: [{ role: 'system', content: buildSystemPrompt(excerpts) }, ...messages],
                stream: true,
                // Qwen3 thinks out loud by default, which adds seconds before the
                // first visible token. Not worth it for conversation.
                think: false,
                options: { temperature: 0.7, num_ctx: CONTEXT_WINDOW },
            });
            if (aborted) return stream.abort();

            for await (const part of stream) {
                if (part.message?.content) onToken(part.message.content);
            }
        } catch (err) {
            if (aborted || err.name === 'AbortError') return;
            onError?.(describeOllamaError(err));
        }
    })();

    return {
        // Cancelling mid-retrieval would otherwise wait on the embedding call,
        // so let an abort settle `done` right away.
        done: Promise.race([work, abortSignal]),
        abort() {
            aborted = true;
            stream?.abort();
            resolveAbort();
        },
    };
}
