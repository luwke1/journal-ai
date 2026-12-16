// Splits journal text into overlapping chunks for embedding.
//
// Embedding a whole entry as one vector washes out the specifics: a long entry
// about work, a breakup and a trip ends up "about" none of them. Chunking on
// paragraph boundaries keeps each vector focused, and the overlap means a
// thought that straddles two paragraphs still lands intact in one chunk.

const DEFAULT_MAX_CHARS = 1200;
const DEFAULT_OVERLAP_CHARS = 200;

export function chunkText(text, { maxChars = DEFAULT_MAX_CHARS, overlap = DEFAULT_OVERLAP_CHARS } = {}) {
    const clean = text.replace(/\r\n/g, '\n').trim();
    if (!clean) return [];
    if (clean.length <= maxChars) return [clean];

    const paragraphs = clean.split(/\n\s*\n/).flatMap(p => splitLong(p.trim(), maxChars));
    const chunks = [];
    let current = '';

    for (const para of paragraphs) {
        if (!para) continue;
        if (current && current.length + para.length + 2 > maxChars) {
            chunks.push(current);
            // only carry the overlap if it still leaves room for the paragraph
            const carry = tail(current, overlap);
            current = carry.length + para.length + 2 <= maxChars ? carry : '';
        }
        current = current ? `${current}\n\n${para}` : para;
    }
    if (current) chunks.push(current);

    return chunks;
}

// A single paragraph longer than maxChars (people do write walls of text in
// journals) gets broken on sentence boundaries, falling back to a hard cut.
function splitLong(paragraph, maxChars) {
    if (paragraph.length <= maxChars) return [paragraph];

    const sentences = paragraph.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [paragraph];
    const out = [];
    let buf = '';

    for (const s of sentences) {
        if (s.length > maxChars) {
            if (buf) out.push(buf.trim());
            buf = '';
            for (let i = 0; i < s.length; i += maxChars) out.push(s.slice(i, i + maxChars).trim());
            continue;
        }
        if (buf.length + s.length > maxChars) {
            out.push(buf.trim());
            buf = '';
        }
        buf += s;
    }
    if (buf.trim()) out.push(buf.trim());
    return out;
}

// Last `n` chars of a chunk, trimmed forward to a word boundary so the next
// chunk doesn't start mid-word.
function tail(text, n) {
    if (n <= 0) return '';
    if (text.length <= n) return text;
    const slice = text.slice(-n);
    const space = slice.indexOf(' ');
    return space === -1 ? slice : slice.slice(space + 1);
}
