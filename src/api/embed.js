// Vector index over the journal folder, stored in LanceDB under userData.
//
// Each journal is split into chunks and each chunk is a row. Rows carry the
// file's mtime so startup can skip anything that hasn't changed, and all chunks
// for a journal are replaced together when it's re-saved.

import fs from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import striptags from 'striptags';
import * as lancedb from '@lancedb/lancedb';
import { app } from 'electron';
import { ollama, EMBEDDING_MODEL } from './config.js';
import { chunkText } from './chunker.js';

const DB_PATH = path.join(app.getPath('userData'), 'database', 'lancedb');
const TABLE_NAME = 'journal_chunks';

// Cosine distance, so 0 = identical and 1 = unrelated. On a handful of test
// entries with qwen3-embedding, genuinely related passages landed around
// 0.39-0.58 and off-topic queries ("capital of france") at 0.70+, so 0.65
// keeps the noise out. Worth re-checking if the embedding model changes.
const MAX_DISTANCE = 0.65;

// qwen3-embedding is instruction-aware: queries get a task prefix, documents
// are embedded as-is. Skipping this noticeably hurts retrieval.
const QUERY_INSTRUCTION =
    'Instruct: Given something the user said in a conversation, retrieve passages from their personal journal that are relevant to it\nQuery: ';

let dbPromise = null;
let tablePromise = null;

function getDb() {
    dbPromise ??= lancedb.connect(DB_PATH);
    return dbPromise;
}

async function openTable() {
    const db = await getDb();
    if (!(await db.tableNames()).includes(TABLE_NAME)) return null;
    tablePromise ??= db.openTable(TABLE_NAME);
    return tablePromise;
}

// LanceDB filters are SQL strings, so quote values properly. Filenames come
// from the user and can easily contain an apostrophe.
const sqlString = (value) => `'${String(value).replace(/'/g, "''")}'`;

// Writes go through one queue. Startup sync and a save from the editor can
// otherwise race on the same journal and leave duplicate chunks behind.
let writeQueue = Promise.resolve();
function enqueue(task) {
    const run = writeQueue.then(task, task);
    writeQueue = run.catch(() => {});
    return run;
}

async function embed(inputs) {
    const res = await ollama.embed({ model: EMBEDDING_MODEL, input: inputs });
    return res.embeddings;
}

function journalIdFor(filePath) {
    return path.basename(filePath, path.extname(filePath));
}

// The editor saves HTML. Turn block-level tags into blank lines before
// stripping, otherwise every paragraph runs together and the chunker can't
// find any boundaries.
function htmlToText(html) {
    const withBreaks = html
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|h[1-6]|li|blockquote|pre)>/gi, '\n\n');
    return striptags(withBreaks)
        .replace(/&nbsp;/g, ' ')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function toIsoDate(value) {
    const d = value ? new Date(value) : null;
    return d && !Number.isNaN(d.getTime()) ? d.toISOString() : '';
}

async function isUpToDate(table, journalId, mtime) {
    if (!table) return false;
    const rows = await table
        .query()
        .where(`journal_id = ${sqlString(journalId)}`)
        .select(['last_modified'])
        .limit(1)
        .toArray();
    return rows.length > 0 && Number(rows[0].last_modified) === mtime;
}

async function indexFile(filePath, { force = false } = {}) {
    const journalId = journalIdFor(filePath);
    const mtime = Math.floor((await fs.stat(filePath)).mtimeMs);
    let table = await openTable();

    if (!force && (await isUpToDate(table, journalId, mtime))) {
        return { journalId, skipped: true };
    }

    const { data: meta, content } = matter(await fs.readFile(filePath, 'utf8'));
    const title = meta.title || journalId;
    const chunks = chunkText(htmlToText(content));

    // Embed before touching the table, so if Ollama is down the old chunks
    // stay searchable instead of the entry vanishing from the index.
    // The title is part of the embedded text (not the stored text) so a search
    // for "my trip to Lisbon" can still match an entry titled that.
    const vectors = chunks.length ? await embed(chunks.map(c => `${title}\n\n${c}`)) : [];

    const rows = chunks.map((text, i) => ({
        id: `${journalId}#${i}`,
        journal_id: journalId,
        chunk_index: i,
        vector: vectors[i],
        text,
        title,
        type: meta.type || 'journal',
        date: toIsoDate(meta.date),
        last_modified: mtime,
    }));

    if (table) {
        await table.delete(`journal_id = ${sqlString(journalId)}`);
        if (rows.length) await table.add(rows);
    } else if (rows.length) {
        const db = await getDb();
        tablePromise = db.createTable(TABLE_NAME, rows).catch((err) => {
            tablePromise = null;
            throw err;
        });
        await tablePromise;
    }

    return { journalId, chunks: rows.length };
}

export function indexJournal(filePath, opts) {
    return enqueue(() => indexFile(filePath, opts));
}

export function removeJournal(fileName) {
    return enqueue(async () => {
        const table = await openTable();
        if (table) await table.delete(`journal_id = ${sqlString(journalIdFor(fileName))}`);
    });
}

/**
 * Bring the index in line with the journals folder: embed new or edited files
 * and drop rows for files that no longer exist. Safe to run on every launch,
 * since unchanged files are skipped.
 */
export async function syncJournals(dir, { onProgress } = {}) {
    await dropLegacyTable();

    const files = (await fs.readdir(dir)).filter(f => f.endsWith('.md'));
    const stats = { indexed: 0, skipped: 0, removed: 0, failed: [] };

    for (const [i, file] of files.entries()) {
        try {
            const result = await indexJournal(path.join(dir, file));
            result.skipped ? stats.skipped++ : stats.indexed++;
        } catch (err) {
            stats.failed.push({ file, error: err.message });
        }
        onProgress?.({ done: i + 1, total: files.length });
    }

    await enqueue(async () => {
        const table = await openTable();
        if (!table) return;
        const known = new Set(files.map(journalIdFor));
        const rows = await table.query().select(['journal_id']).toArray();
        const stale = [...new Set(rows.map(r => r.journal_id))].filter(id => !known.has(id));
        if (stale.length) {
            await table.delete(`journal_id IN (${stale.map(sqlString).join(', ')})`);
            stats.removed = stale.length;
        }
    });

    return stats;
}

// Older builds stored one row per journal in a table called `journals`.
// The chunked table replaces it, so just clear it out.
async function dropLegacyTable() {
    const db = await getDb();
    if ((await db.tableNames()).includes('journals')) {
        await db.dropTable('journals');
    }
}

/**
 * Semantic search over journal chunks. Pulls a wider candidate set than we
 * need, drops anything past the distance cutoff, then caps how many chunks a
 * single journal can contribute so one long entry can't crowd out the rest.
 */
export async function searchJournals(query, { limit = 5, perJournal = 2 } = {}) {
    const table = await openTable();
    if (!table || !query.trim()) return [];

    const [vector] = await embed([QUERY_INSTRUCTION + query]);

    const candidates = await table
        .vectorSearch(vector)
        .distanceType('cosine')
        .select(['journal_id', 'chunk_index', 'text', 'title', 'type', 'date'])
        .limit(limit * 4)
        .toArray();

    const perJournalCount = new Map();
    const results = [];

    for (const row of candidates) {
        if (row._distance > MAX_DISTANCE) break; // sorted, so nothing after this is closer
        const count = perJournalCount.get(row.journal_id) ?? 0;
        if (count >= perJournal) continue;
        perJournalCount.set(row.journal_id, count + 1);
        results.push({ ...row, score: 1 - row._distance });
        if (results.length === limit) break;
    }

    return results;
}
