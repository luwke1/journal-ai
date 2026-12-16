# Journal AI

A desktop journaling app with a chat assistant that has read your journal. Everything runs on
your machine: entries are markdown files, embeddings live in a local LanceDB table, and the
models run through Ollama. Nothing is sent anywhere.

Built with Electron, React, TipTap, LanceDB and Ollama (Qwen3).

## Running it

You need [Ollama](https://ollama.com) running locally with these two models:

```
ollama pull qwen3:8b
ollama pull qwen3-embedding:4b
```

Then:

```
npm install
npm start
```

Journals and the vector index are stored in Electron's `userData` folder
(`%APPDATA%/journal-ai` on Windows, `~/Library/Application Support/journal-ai` on macOS).

Models and host can be overridden with `JOURNAL_CHAT_MODEL`, `JOURNAL_EMBED_MODEL` and `OLLAMA_HOST`.

## How the chat works

```
renderer (React)                main process (Node)
────────────────                ──────────────────────────────────────────
ChatWidget ── chat:start ──▶    embed latest message (qwen3-embedding)
                                LanceDB vector search over journal chunks
          ◀── chat:sources ──   build system prompt with matching excerpts
          ◀── chat:token ────   stream qwen3:8b reply from Ollama
          ◀── chat:end ──────
          ── chat:cancel ──▶    abort the Ollama stream
```

**Indexing.** Entries are split into ~1200-character chunks on paragraph boundaries, with some
overlap so a thought spanning two paragraphs isn't lost. Each chunk is embedded with the entry's
title prepended and stored with the file's mtime. On launch the index is synced in the
background: unchanged files are skipped, edited ones re-embedded, deleted ones pruned. Saving
an entry re-indexes just that file.

**Retrieval.** The query is the latest user message, plus the one before it when the latest is
a short follow-up like "why?". Search uses cosine distance with a cutoff so unrelated entries
don't get stuffed into the prompt, and caps how many chunks one entry can contribute. The
entries used are shown under each reply.

**Streaming.** Every request has an id, and every token sent over IPC is tagged with it, so a
cancelled reply can't bleed into the next one. The renderer batches tokens per animation frame
instead of re-rendering markdown on every token.

## Layout

```
src/
  main.js            window, IPC handlers, background index sync
  preload.js         contextBridge API exposed to the renderer
  api/
    config.js        Ollama client + model names
    journals.js      read/write markdown journals
    chunker.js       paragraph-aware chunking
    embed.js         LanceDB indexing and search
    ollama.js        prompt building + streamed chat
  components/        ChatWidget, editor menu bar, sidebar, modal
  pages/             journal list, editor
```

## Tests

```
npm test
```

Covers the chunker for now.
