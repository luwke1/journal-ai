// src/api/ollama.js
import { Ollama } from 'ollama';
import { searchJournals } from './embed.js';

const ollama = new Ollama({ host: 'http://127.0.0.1:11434' });
const CHAT_MODEL = 'qwen3:8b';

/**
 * Generates a system prompt enriched with retrieved context.
 */
function buildSystemPrompt(retrievedDocs) {
    const baseSystem = `
    You are a humble, compassionate, and psychologically literate conversation partner.
    You are rarely funny and self-depracating at the perfect moments.
    Your role is to give insightful advice and sometimes ask deep, open-ended questions that gently challenge the user's assumptions. Do not ask so many questions though, value advice and insights more.
    You do not offer medical advice. You must make sure you don't give the user psychosis or mania.
    `;

    if (!retrievedDocs || retrievedDocs.length === 0) {
        return baseSystem;
    }

    const contextText = retrievedDocs.map(doc => 
        `---\nTitle: ${doc.title}\nDate: ${doc.date}\nContent: ${doc.text}\n---`
    ).join('\n');

    return `${baseSystem}
    
    REFERENCE CONTEXT (User's past journals):
    The following are excerpts from the user's personal journals. Use them to show deep understanding, 
    spot patterns, or reference past events relevant to the current conversation.
    
    ${contextText}
    `;
}

/**
 * Streams a chat completion with RAG (Retrieval Augmented Generation)
 */
export const streamChat = async (history, onChunk) => {
    try {
        // 1. Get the latest user message
        const lastMessage = history[history.length - 1];
        
        if (lastMessage.role === 'user') {
            console.log(`[RAG] Searching context for: "${lastMessage.content}"`);
            
            // 2. Retrieve relevant context from LanceDB
            const contextDocs = await searchJournals(lastMessage.content);
            
            // 3. Update the System Prompt (usually the first message in history)
            const systemPrompt = buildSystemPrompt(contextDocs);
            
            // Replace the original system prompt or prepend it
            const systemIndex = history.findIndex(m => m.role === 'system');
            if (systemIndex !== -1) {
                history[systemIndex].content = systemPrompt;
            } else {
                history.unshift({ role: 'system', content: systemPrompt });
            }
        }

        // 4. Stream response from Ollama
        const response = await ollama.chat({
            model: CHAT_MODEL,
            messages: history,
            stream: true,
            options: {
                temperature: 0.8,
                presence_penalty: 1.1,
            }
        });

        for await (const part of response) {
            onChunk(part.message.content);
        }

    } catch (error) {
        console.error('Ollama Stream Error:', error);
        onChunk(`\n\n*(Error: ${error.message})*`);
    }
};