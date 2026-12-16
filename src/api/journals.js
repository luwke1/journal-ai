// Journals are plain markdown files with YAML frontmatter, so they stay
// readable (and portable) outside the app.

import fs from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';

// YAML turns an unquoted 2025-12-01 into a Date, but anything else (quoted,
// or hand-typed like 2025-2-18) stays a string. Normalise to YYYY-MM-DD so
// sorting by date actually works.
function formatDate(value) {
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    if (!value) return '';
    const m = String(value).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!m) return String(value);
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

export function createJournalStore(dir) {
    // fileName comes from the renderer, so make sure it can't point outside
    // the journals folder (e.g. "../../something").
    function resolve(fileName) {
        if (typeof fileName !== 'string' || path.basename(fileName) !== fileName || !fileName.endsWith('.md')) {
            throw new Error(`Invalid journal file name: ${fileName}`);
        }
        return path.join(dir, fileName);
    }

    return {
        dir,
        resolve,

        async list() {
            const files = (await fs.readdir(dir)).filter(f => f.endsWith('.md'));
            const entries = await Promise.all(files.map(async (fileName) => {
                const { data } = matter(await fs.readFile(path.join(dir, fileName), 'utf8'));
                return {
                    fileName,
                    title: data.title || fileName.replace(/\.md$/, ''),
                    type: data.type || 'journal',
                    date: formatDate(data.date),
                    tags: Array.isArray(data.tags) ? data.tags : [],
                };
            }));
            return entries.sort((a, b) => b.date.localeCompare(a.date));
        },

        async read(fileName) {
            const { data, content } = matter(await fs.readFile(resolve(fileName), 'utf8'));
            return { metadata: data, content };
        },

        async create(fileName, metadata) {
            // 'wx' fails if the file already exists rather than clobbering it
            await fs.writeFile(resolve(fileName), matter.stringify('', metadata), { flag: 'wx' });
        },

        async update(fileName, metadata, content) {
            await fs.writeFile(resolve(fileName), matter.stringify(content, metadata));
        },

        async remove(fileName) {
            await fs.unlink(resolve(fileName));
        },
    };
}
