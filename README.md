# Journal AI

A desktop journaling app with a chat assistant that has actually read your journal.

Ask it something like *"I keep dreaming about work, what does that mean?"* and it pulls up the
relevant entries, answers with them in mind, and shows which entries it used. Everything runs on
your machine. Entries are plain markdown files, embeddings live in a local LanceDB table, and
both models run through Ollama. Nothing leaves your computer.

**Stack:** Electron · React · TipTap · LanceDB · Ollama (Qwen3 8B + Qwen3-Embedding 4B)

## Features

- **Rich-text journal editor** (TipTap) with journal/dream entry types, tags, search and filtering.
  Ctrl+S saves, and the editor warns you about unsaved changes.
- **Chat grounded in your entries.** Each reply lists the journal entries it drew from.
- **Streaming replies** token by token, with a Stop button that cancels generation.
- **Background indexing.** On launch the app re-embeds only new or edited entries and drops
  deleted ones. Saving an entry re-indexes just that file without blocking the editor.
- **Fully local.** No accounts, no API keys, no network calls beyond `127.0.0.1`.

## Getting started

Requirements: Node 20+ and [Ollama](https://ollama.com).

```
ollama pull qwen3:8b
ollama pull qwen3-embedding:4b

npm install
npm start
```

Ollama needs to be running (it usually starts on its own after install; otherwise `ollama serve`).
If it isn't, the chat tells you so instead of failing silently.

| Command | What it does |
| --- | --- |
| `npm start` | Run in development with hot reload |
| `npm test` | Run the unit tests |
| `npm run package` | Build a standalone app into `out/` |
| `npm run make` | Build platform installers |

### Configuration

Optional environment variables:

| Variable | Default |
| --- | --- |
| `OLLAMA_HOST` | `http://127.0.0.1:11434` |
| `JOURNAL_CHAT_MODEL` | `qwen3:8b` |
| `JOURNAL_EMBED_MODEL` | `qwen3-embedding:4b` |

If you change the embedding model, delete the `database` folder (below) so the index is rebuilt
with the new vectors.

### Where data lives

Everything is in Electron's `userData` folder (`%APPDATA%\journal-ai` on Windows,
`~/Library/Application Support/journal-ai` on macOS, `~/.config/journal-ai` on Linux):

```
journals/        one markdown file per entry, YAML frontmatter for title/type/date/tags
database/        LanceDB vector index (safe to delete; it's rebuilt from journals/)
```

Since entries are just markdown, you can back them up, edit them in another editor, or drop
existing `.md` files into `journals/`. They're picked up on the next launch.

## How it works

```
 Renderer (React)                    Main process (Node)                     Ollama
 ────────────────                    ───────────────────                     ──────
 ChatWidget ─── chat:start ────────▶ embed query ──────────────────────────▶ qwen3-embedding
                                     LanceDB vector search (journal_chunks)
            ◀── chat:sources ─────── build prompt with matching excerpts
            ◀── chat:token ───────── stream reply ◀──────────────────────── qwen3:8b
            ◀── chat:end ──────────
            ─── chat:cancel ──────▶ abort stream
```

The renderer has no Node access. It talks to the main process only through the small API that
`preload.js` exposes with `contextBridge`.

### Indexing

1. The editor's HTML is converted to plain text, keeping paragraph breaks.
2. Text is split into chunks of up to ~1200 characters on paragraph boundaries, falling back to
   sentence boundaries for very long paragraphs. Consecutive chunks overlap by ~200 characters,
   so a thought that spans two paragraphs isn't cut in half.
3. Each chunk is embedded with the entry's title prepended, so a search for a title's topic can
   still match.
4. Rows are stored with the file's modified time. On the next launch, unchanged files are
   skipped (a 4-entry journal syncs in ~35 ms when nothing changed).

All index writes go through a single queue, so the startup sync and a save from the editor can't
race each other. New embeddings are computed *before* old rows are deleted, so if Ollama is down
an entry stays searchable rather than disappearing from the index.

### Retrieval

- Queries use Qwen3-Embedding's instruction prefix; documents are embedded as-is, which is how
  the model is meant to be used.
- Short follow-ups ("why?", "what about last month?") are searched together with the previous
  user message, since on their own they carry almost no meaning.
- Results are filtered by cosine distance. In testing, related passages scored 0.39–0.58 and
  off-topic questions 0.70+, so the cutoff is 0.65. That keeps unrelated entries out of the
  prompt.
- No single entry can contribute more than two chunks, so one long entry can't crowd out
  everything else.

### Chat and streaming

- Only the last 12 messages are sent, with an 8k context window. Older turns are dropped before
  the retrieved excerpts are, because the excerpts are what make answers personal.
- Qwen3's thinking mode is turned off. It adds seconds before the first visible token, which
  isn't worth it for conversation.
- Every request has an id, and every token sent over IPC carries it. If you cancel a reply and
  ask something else, late tokens from the old reply are ignored instead of leaking into the new
  one.
- The renderer buffers tokens and flushes them once per animation frame instead of re-rendering
  markdown on every token.

### Safety

- File names coming from the renderer are validated, so the renderer can't read or write outside
  the journals folder (`../../anything` is rejected).
- Values in LanceDB filter strings are escaped, so titles and file names with apostrophes are
  fine.
- New entries are created with an exclusive write flag, so they never overwrite an existing file.

## Project layout

```
src/
  main.js              window setup, IPC handlers, background index sync
  preload.js           contextBridge API (journals, chat, index progress)
  renderer.jsx         app shell and routing between list and editor
  api/
    config.js          Ollama client, model names, friendly error messages
    journals.js        read/write/delete markdown journals
    chunker.js         paragraph- and sentence-aware chunking
    chunker.test.js
    embed.js           LanceDB indexing, sync and vector search
    ollama.js          prompt building and streamed chat
  components/          ChatWidget, editor toolbar, sidebar, new-entry modal
  pages/               journal list, editor
```

## Tests

```
npm test
```

Uses Node's built-in test runner. It currently covers the chunker: paragraph splitting, overlap,
sentence fallback for long paragraphs, and Windows line endings.

## Roadmap

- The Personal, Goals and Documents sidebar sections are placeholders for now.
- Hybrid search (vector + keyword) for exact names and places.
- Date-aware retrieval for questions like "what was I worried about last spring?"
- Tests for indexing and retrieval against a temporary LanceDB table.
