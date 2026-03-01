// src/api/embed.js
import fs from 'fs';
import matter from 'gray-matter';
import * as lancedb from "@lancedb/lancedb";
import { app } from 'electron';
import path from 'path';
import { Ollama } from 'ollama';

const ollama = new Ollama({ host: 'http://127.0.0.1:11434' });

const EMBEDDING_MODEL = "qwen3-embedding:4b";
const TABLE_NAME = 'journals';
const DB_PATH = path.join(app.getPath('userData'), 'database', 'lancedb');

async function getEmbedding(text) {
    const response = await ollama.embeddings({
        model: EMBEDDING_MODEL,
        prompt: text,
    });
    return response.embedding;
}

async function connectDB() {
    return await lancedb.connect(DB_PATH);
}

/**
 * Ingest a single journal file with Change Detection
 */
async function ingestJournals(filePath) {
    try {
        const lastModified = Math.floor(fs.statSync(filePath).mtimeMs);
        const filename = path.basename(filePath).split('.')[0];

        const db = await connectDB();
        const tableNames = await db.tableNames();
        let table;

        // 1. Check if we can skip processing entirely
        if (tableNames.includes(TABLE_NAME)) {
            table = await db.openTable(TABLE_NAME);
            
            // Query to see if this exact version already exists
            const existing = await table
                .query()
                .where(`id = '${filename}'`)
                .select(["lastModified"])
                .limit(1)
                .toArray();
            
            if (existing.length > 0 && existing[0].lastModified === lastModified) {
                console.log(`[LanceDB] Skipping ${filename}: No changes detected.`);
                return true;
            }
        }

        // 2. If we reach here, file is new or changed. Process it.
        const fileContent = fs.readFileSync(filePath, 'utf-8');
        const { data: metadata, content } = matter(fileContent);
        const embedding = await getEmbedding(content);

        const record = {
            id: filename, // Using filename as primary key
            vector: embedding,
            text: content,
            title: metadata.title || 'Untitled',
            type: metadata.type || 'journal',
            date: metadata.date ? new Date(metadata.date).toISOString() : new Date().toISOString(),
            filePath: filePath,
            lastModified: lastModified // Store this for future checks
        };

        if (!table) {
            // First time creation
            await db.createTable(TABLE_NAME, [record]);
            console.log(`[LanceDB] Created table and ingested: ${filename}`);
        } else {
            // 3. Use Merge (Upsert) logic
            // This updates the row if the ID exists, or inserts if it doesn't
            await table.mergeInsert("id")
                .whenMatchedUpdateAll()
                .whenNotMatchedInsertAll()
                .execute([record]);

            console.log(`[LanceDB] Updated/Inserted: ${filename}`);
        }

        return true;
    } catch (error) {
        console.error('Error ingesting journal:', error);
        return false;
    }
}

/**
 * Search the database for relevant context
 */
async function searchJournals(queryText, limit = 3) {
    try {
        const db = await connectDB();
        const tableNames = await db.tableNames();

        if (!tableNames.includes(TABLE_NAME)) {
            console.warn('Journals table does not exist. Skipping search.');
            return [];
        }

        const table = await db.openTable(TABLE_NAME);
        const queryVector = await getEmbedding(queryText);

        const results = await table.vectorSearch(queryVector)
            .limit(limit)
            .toArray();

        return results;
    } catch (error) {
        console.error('Error searching journals:', error);
        return [];
    }
}

export { ingestJournals, searchJournals };